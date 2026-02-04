// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title GhstPaymentRouter
 * @notice Payment router for GhstPay - handles payments and refunds
 * @dev Uses ReentrancyGuard to prevent reentrancy attacks
 */
contract GhstPaymentRouter is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public owner;
    
    // Fee configuration (changeable by owner)
    uint256 public feeRate = 20; // 0.2% = 20 basis points
    uint256 public constant MAX_FEE = 1000 * 1e18; // 1000 KAS
    
    // Refund time limit (72 hours)
    uint256 public constant REFUND_PERIOD = 72 hours;

    // Allowed tokens (owner can add)
    mapping(address => bool) public allowedTokens;
    
    // Registered merchants (anyone can register)
    mapping(address => bool) public merchants;

    struct Payment {
        address payer;
        address merchant;
        address token;
        uint256 amount;
        uint256 fee;
        uint256 timestamp;
        bool refunded;
    }

    struct PaymentRequest {
        address merchant;
        address token;
        uint256 amount;
        uint256 fee;
        uint256 expiresAt;
        bool fulfilled;
        bool canceled;
    }

    mapping(bytes32 => Payment) public payments;
    mapping(bytes32 => PaymentRequest) public paymentRequests;
    
    // Accumulated fees per token (for refunds from contract)
    mapping(address => uint256) public accumulatedFees;

    event PaymentMade(
        bytes32 indexed paymentId,
        address indexed payer,
        address indexed merchant,
        address token,
        uint256 amount,
        uint256 fee
    );

    event PaymentRequestCreated(
        bytes32 indexed paymentId,
        address indexed merchant,
        address token,
        uint256 amount,
        uint256 fee,
        uint256 expiresAt
    );

    event PaymentRequestCancelled(bytes32 indexed paymentId, address indexed merchant);

    event RefundMade(
        bytes32 indexed paymentId,
        address indexed merchant,
        address indexed payer,
        uint256 amount,
        uint256 fee
    );

    event MerchantRegistered(address indexed merchant);
    event TokenAdded(address indexed token);
    event TokenRemoved(address indexed token);
    event FeeRateUpdated(uint256 oldRate, uint256 newRate);
    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function _calculateFee(uint256 amount) internal view returns (uint256) {
        uint256 fee = (amount * feeRate) / 10000;
        return fee > MAX_FEE ? MAX_FEE : fee;
    }

    /**
     * @notice Register as a merchant (anyone can call)
     */
    function registerMerchant() external {
        require(!merchants[msg.sender], "Already registered");
        merchants[msg.sender] = true;
        emit MerchantRegistered(msg.sender);
    }

    /**
     * @notice Create a payment request on-chain
     * @param paymentId Unique payment identifier (keccak256 of requestId)
     * @param token Token to pay with (address(0) for native)
     * @param amount Total payment amount (18 decimals)
     * @param expiresAt UNIX timestamp when the request expires
     */
    function createPaymentRequest(
        bytes32 paymentId,
        address token,
        uint256 amount,
        uint256 expiresAt
    ) external {
        require(merchants[msg.sender], "Merchant not registered");
        require(amount > 0, "Amount must be > 0");
        require(expiresAt > block.timestamp, "Expiry must be in future");
        require(paymentRequests[paymentId].merchant == address(0), "Request exists");

        if (token != address(0)) {
            require(allowedTokens[token], "Token not allowed");
        }

        uint256 fee = _calculateFee(amount);

        paymentRequests[paymentId] = PaymentRequest({
            merchant: msg.sender,
            token: token,
            amount: amount,
            fee: fee,
            expiresAt: expiresAt,
            fulfilled: false,
            canceled: false
        });

        emit PaymentRequestCreated(paymentId, msg.sender, token, amount, fee, expiresAt);
    }

    /**
     * @notice Cancel a payment request
     * @param paymentId Payment request to cancel
     */
    function cancelPaymentRequest(bytes32 paymentId) external {
        PaymentRequest storage request = paymentRequests[paymentId];

        require(request.merchant != address(0), "Request not found");
        require(request.merchant == msg.sender, "Only merchant can cancel");
        require(!request.fulfilled, "Already fulfilled");
        require(!request.canceled, "Already canceled");

        request.canceled = true;
        emit PaymentRequestCancelled(paymentId, msg.sender);
    }

    /**
     * @notice Add allowed token (owner only)
     */
    function addToken(address token) external onlyOwner {
        require(token != address(0), "Invalid token");
        require(!allowedTokens[token], "Already added");
        allowedTokens[token] = true;
        emit TokenAdded(token);
    }

    /**
     * @notice Remove allowed token (owner only)
     */
    function removeToken(address token) external onlyOwner {
        require(allowedTokens[token], "Not allowed");
        allowedTokens[token] = false;
        emit TokenRemoved(token);
    }

    /**
     * @notice Update fee rate (owner only)
     * @param newFeeRate New fee rate in basis points (e.g., 20 = 0.2%)
     */
    function setFeeRate(uint256 newFeeRate) external onlyOwner {
        require(newFeeRate <= 1000, "Fee too high"); // Max 10%
        uint256 oldRate = feeRate;
        feeRate = newFeeRate;
        emit FeeRateUpdated(oldRate, newFeeRate);
    }

    /**
     * @notice Transfer ownership (owner only)
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    /**
     * @notice Execute a payment
     * @param paymentId Unique payment identifier (keccak256 of requestId)
     * @param token Token to pay with (must be allowed)
     * @param merchant Merchant wallet address (must be registered)
     * @param amount Total payment amount (18 decimals)
     * @dev Protected against reentrancy attacks
     */
    function pay(
        bytes32 paymentId,
        address token,
        address merchant,
        uint256 amount
    ) external nonReentrant {
        // Input validation
        require(amount > 0, "Amount must be > 0");
        require(token != address(0), "Use payNative for KAS");
        require(allowedTokens[token], "Token not allowed");
        require(merchants[merchant], "Merchant not registered");
        require(merchant != msg.sender, "Cannot pay self");

        // Double payment prevention
        require(payments[paymentId].payer == address(0), "Already paid");

        // Validate on-chain request
        PaymentRequest storage request = paymentRequests[paymentId];
        require(request.merchant != address(0), "Request not found");
        require(!request.fulfilled, "Already fulfilled");
        require(!request.canceled, "Request canceled");
        require(block.timestamp <= request.expiresAt, "Request expired");
        require(request.merchant == merchant, "Merchant mismatch");
        require(request.token == token, "Token mismatch");
        require(request.amount == amount, "Amount mismatch");

        request.fulfilled = true;

        // Calculate fee
        uint256 fee = request.fee;
        uint256 netAmount = amount - fee;

        // Record payment BEFORE transfers (checks-effects-interactions pattern)
        payments[paymentId] = Payment({
            payer: msg.sender,
            merchant: merchant,
            token: token,
            amount: amount,
            fee: fee,
            timestamp: block.timestamp,
            refunded: false
        });

        // Update accumulated fees BEFORE transfers
        accumulatedFees[token] += fee;

        // Transfer tokens (interactions last)
        IERC20(token).safeTransferFrom(msg.sender, merchant, netAmount);
        // Fee goes to contract (for potential refunds)
        IERC20(token).safeTransferFrom(msg.sender, address(this), fee);

        emit PaymentMade(paymentId, msg.sender, merchant, token, amount, fee);
    }

    /**
     * @notice Execute a native KAS payment
     * @param paymentId Unique payment identifier (keccak256 of requestId)
     * @param merchant Merchant wallet address (must be registered)
     * @param amount Total payment amount (18 decimals)
     */
    function payNative(
        bytes32 paymentId,
        address merchant,
        uint256 amount
    ) external payable nonReentrant {
        require(amount > 0, "Amount must be > 0");
        require(msg.value == amount, "Invalid msg.value");
        require(merchants[merchant], "Merchant not registered");
        require(merchant != msg.sender, "Cannot pay self");

        require(payments[paymentId].payer == address(0), "Already paid");

        PaymentRequest storage request = paymentRequests[paymentId];
        require(request.merchant != address(0), "Request not found");
        require(!request.fulfilled, "Already fulfilled");
        require(!request.canceled, "Request canceled");
        require(block.timestamp <= request.expiresAt, "Request expired");
        require(request.merchant == merchant, "Merchant mismatch");
        require(request.token == address(0), "Token mismatch");
        require(request.amount == amount, "Amount mismatch");

        request.fulfilled = true;

        uint256 fee = request.fee;
        uint256 netAmount = amount - fee;

        payments[paymentId] = Payment({
            payer: msg.sender,
            merchant: merchant,
            token: address(0),
            amount: amount,
            fee: fee,
            timestamp: block.timestamp,
            refunded: false
        });

        accumulatedFees[address(0)] += fee;

        (bool success, ) = merchant.call{value: netAmount}("");
        require(success, "Native transfer failed");

        emit PaymentMade(paymentId, msg.sender, merchant, address(0), amount, fee);
    }

    /**
     * @notice Execute a refund (merchant -> payer)
     * @dev Merchant refunds net amount, contract refunds fee
     * @dev Protected against reentrancy attacks
     * @param paymentId Payment to refund
     */
    function refund(bytes32 paymentId) external nonReentrant {
        Payment storage p = payments[paymentId];

        require(p.payer != address(0), "Payment not found");
        require(p.token != address(0), "Use refundNative for KAS");
        require(!p.refunded, "Already refunded");
        require(msg.sender == p.merchant, "Only merchant can refund");
        require(block.timestamp <= p.timestamp + REFUND_PERIOD, "Refund period expired");

        // Update state BEFORE transfers (checks-effects-interactions pattern)
        p.refunded = true;

        uint256 netAmount = p.amount - p.fee;

        // Verify and update fee balance BEFORE transfers
        require(accumulatedFees[p.token] >= p.fee, "Insufficient fee balance");
        accumulatedFees[p.token] -= p.fee;

        // Transfers (interactions last)
        // Merchant refunds net amount
        IERC20(p.token).safeTransferFrom(msg.sender, p.payer, netAmount);
        // Contract refunds fee from accumulated fees
        IERC20(p.token).safeTransfer(p.payer, p.fee);

        emit RefundMade(paymentId, msg.sender, p.payer, p.amount, p.fee);
    }

    /**
     * @notice Execute a native KAS refund (merchant -> payer)
     * @dev Merchant sends net amount as msg.value, contract refunds fee
     * @param paymentId Payment to refund
     */
    function refundNative(bytes32 paymentId) external payable nonReentrant {
        Payment storage p = payments[paymentId];

        require(p.payer != address(0), "Payment not found");
        require(p.token == address(0), "Not native payment");
        require(!p.refunded, "Already refunded");
        require(msg.sender == p.merchant, "Only merchant can refund");
        require(block.timestamp <= p.timestamp + REFUND_PERIOD, "Refund period expired");

        uint256 netAmount = p.amount - p.fee;
        require(msg.value == netAmount, "Invalid refund value");

        // Update state BEFORE transfers
        p.refunded = true;

        require(accumulatedFees[address(0)] >= p.fee, "Insufficient fee balance");
        accumulatedFees[address(0)] -= p.fee;

        (bool netSuccess, ) = p.payer.call{value: netAmount}("");
        require(netSuccess, "Refund transfer failed");

        (bool feeSuccess, ) = p.payer.call{value: p.fee}("");
        require(feeSuccess, "Fee refund failed");

        emit RefundMade(paymentId, msg.sender, p.payer, p.amount, p.fee);
    }

    /**
     * @notice Withdraw accumulated fees (owner only)
     * @dev Protected against reentrancy attacks
     * @param token Token to withdraw
     * @param to Recipient address
     */
    function withdrawFees(address token, address to) external onlyOwner nonReentrant {
        require(to != address(0), "Invalid address");
        uint256 balance = accumulatedFees[token];
        require(balance > 0, "No fees to withdraw");
        
        // Update state BEFORE transfer
        accumulatedFees[token] = 0;
        
        if (token == address(0)) {
            (bool success, ) = to.call{value: balance}("");
            require(success, "Native transfer failed");
        } else {
            IERC20(token).safeTransfer(to, balance);
        }
    }

    /**
     * @notice Get payment details
     */
    function getPayment(bytes32 paymentId) external view returns (Payment memory) {
        return payments[paymentId];
    }

    /**
     * @notice Get payment request details
     */
    function getPaymentRequest(bytes32 paymentId) external view returns (PaymentRequest memory) {
        return paymentRequests[paymentId];
    }

    /**
     * @notice Check if a payment exists
     */
    function paymentExists(bytes32 paymentId) external view returns (bool) {
        return payments[paymentId].payer != address(0);
    }

    /**
     * @notice Check if refund is still possible
     */
    function canRefund(bytes32 paymentId) external view returns (bool) {
        Payment storage p = payments[paymentId];
        if (p.payer == address(0)) return false;
        if (p.refunded) return false;
        if (block.timestamp > p.timestamp + REFUND_PERIOD) return false;
        return true;
    }
}
