// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/GhstPaymentRouter.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// Mock GHST Token
contract MockGHST is ERC20 {
    constructor() ERC20("GHST", "GHST") {
        _mint(msg.sender, 1_000_000 * 1e18);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract GhstPaymentRouterTest is Test {
    GhstPaymentRouter public router;
    MockGHST public ghst;

    address public owner = address(this);
    address public merchant = address(0x1);
    address public payer = address(0x2);

    function setUp() public {
        router = new GhstPaymentRouter();
        ghst = new MockGHST();

        // Add GHST as allowed token
        router.addToken(address(ghst));

        // Register merchant
        vm.prank(merchant);
        router.registerMerchant();

        // Give payer some GHST
        ghst.mint(payer, 100_000 * 1e18);

        // Approve router
        vm.prank(payer);
        ghst.approve(address(router), type(uint256).max);
    }

    function testPayment() public {
        bytes32 paymentId = keccak256("test_payment_1");
        uint256 amount = 1000 * 1e18;

        uint256 payerBalanceBefore = ghst.balanceOf(payer);
        uint256 merchantBalanceBefore = ghst.balanceOf(merchant);

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        // Check payment recorded
        assertTrue(router.paymentExists(paymentId));

        // Check balances (0.2% fee = 2 GHST)
        uint256 fee = 2 * 1e18;
        assertEq(ghst.balanceOf(payer), payerBalanceBefore - amount);
        assertEq(ghst.balanceOf(merchant), merchantBalanceBefore + amount - fee);
        assertEq(ghst.balanceOf(address(router)), fee);
    }

    function testDoublePaymentPrevention() public {
        bytes32 paymentId = keccak256("test_payment_2");
        uint256 amount = 500 * 1e18;

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        vm.prank(payer);
        vm.expectRevert("Already paid");
        router.pay(paymentId, address(ghst), merchant, amount);
    }

    function testRefund() public {
        bytes32 paymentId = keccak256("test_payment_3");
        uint256 amount = 1000 * 1e18;
        uint256 fee = 2 * 1e18;

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        uint256 payerBalanceAfterPay = ghst.balanceOf(payer);

        // Merchant approves router for refund
        vm.prank(merchant);
        ghst.approve(address(router), type(uint256).max);

        // Merchant refunds
        vm.prank(merchant);
        router.refund(paymentId);

        // Payer should get full amount back
        assertEq(ghst.balanceOf(payer), payerBalanceAfterPay + amount);

        // Payment should be marked as refunded
        GhstPaymentRouter.Payment memory p = router.getPayment(paymentId);
        assertTrue(p.refunded);
    }

    function testRefundOnlyByMerchant() public {
        bytes32 paymentId = keccak256("test_payment_4");
        uint256 amount = 500 * 1e18;

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        // Non-merchant tries to refund
        vm.prank(payer);
        vm.expectRevert("Only merchant can refund");
        router.refund(paymentId);
    }

    function testRefundPeriod() public {
        bytes32 paymentId = keccak256("test_payment_5");
        uint256 amount = 500 * 1e18;

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        // Warp 73 hours (past 72 hour limit)
        vm.warp(block.timestamp + 73 hours);

        vm.prank(merchant);
        ghst.approve(address(router), type(uint256).max);

        vm.prank(merchant);
        vm.expectRevert("Refund period expired");
        router.refund(paymentId);
    }

    function testOnlyOwnerCanAddToken() public {
        MockGHST newToken = new MockGHST();

        vm.prank(payer);
        vm.expectRevert("Not owner");
        router.addToken(address(newToken));

        // Owner can add
        router.addToken(address(newToken));
        assertTrue(router.allowedTokens(address(newToken)));
    }

    function testOnlyOwnerCanSetFeeRate() public {
        vm.prank(payer);
        vm.expectRevert("Not owner");
        router.setFeeRate(50);

        // Owner can change
        router.setFeeRate(50); // 0.5%
        assertEq(router.feeRate(), 50);
    }

    function testAnyoneCanRegisterMerchant() public {
        address newMerchant = address(0x99);

        assertFalse(router.merchants(newMerchant));

        vm.prank(newMerchant);
        router.registerMerchant();

        assertTrue(router.merchants(newMerchant));
    }

    function testMaxFee() public {
        bytes32 paymentId = keccak256("test_big_payment");
        uint256 amount = 1_000_000 * 1e18; // 1M GHST

        ghst.mint(payer, amount);

        vm.prank(payer);
        router.pay(paymentId, address(ghst), merchant, amount);

        // Fee should be capped at 1000 GHST
        GhstPaymentRouter.Payment memory p = router.getPayment(paymentId);
        assertEq(p.fee, 1000 * 1e18);
    }
}
