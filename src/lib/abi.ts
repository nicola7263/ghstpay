// Contract ABIs for JPYC PAY

export const ROUTER_ABI = [
    {
        type: "constructor",
        inputs: [],
        stateMutability: "nonpayable",
    },
    {
        type: "function",
        name: "pay",
        inputs: [
            { name: "paymentId", type: "bytes32", internalType: "bytes32" },
            { name: "token", type: "address", internalType: "address" },
            { name: "merchant", type: "address", internalType: "address" },
            { name: "amount", type: "uint256", internalType: "uint256" },
        ],
        outputs: [],
        stateMutability: "nonpayable",
    },
    {
        type: "function",
        name: "refund",
        inputs: [{ name: "paymentId", type: "bytes32", internalType: "bytes32" }],
        outputs: [],
        stateMutability: "nonpayable",
    },
    {
        type: "function",
        name: "registerMerchant",
        inputs: [],
        outputs: [],
        stateMutability: "nonpayable",
    },
    {
        type: "function",
        name: "getPayment",
        inputs: [{ name: "paymentId", type: "bytes32", internalType: "bytes32" }],
        outputs: [
            {
                name: "",
                type: "tuple",
                internalType: "struct JPYCPaymentRouter.Payment",
                components: [
                    { name: "payer", type: "address", internalType: "address" },
                    { name: "merchant", type: "address", internalType: "address" },
                    { name: "token", type: "address", internalType: "address" },
                    { name: "amount", type: "uint256", internalType: "uint256" },
                    { name: "fee", type: "uint256", internalType: "uint256" },
                    { name: "timestamp", type: "uint256", internalType: "uint256" },
                    { name: "refunded", type: "bool", internalType: "bool" },
                ],
            },
        ],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "paymentExists",
        inputs: [{ name: "paymentId", type: "bytes32", internalType: "bytes32" }],
        outputs: [{ name: "", type: "bool", internalType: "bool" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "canRefund",
        inputs: [{ name: "paymentId", type: "bytes32", internalType: "bytes32" }],
        outputs: [{ name: "", type: "bool", internalType: "bool" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "merchants",
        inputs: [{ name: "", type: "address", internalType: "address" }],
        outputs: [{ name: "", type: "bool", internalType: "bool" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "allowedTokens",
        inputs: [{ name: "", type: "address", internalType: "address" }],
        outputs: [{ name: "", type: "bool", internalType: "bool" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "feeRate",
        inputs: [],
        outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
        stateMutability: "view",
    },
    {
        type: "event",
        name: "PaymentMade",
        inputs: [
            { name: "paymentId", type: "bytes32", indexed: true, internalType: "bytes32" },
            { name: "payer", type: "address", indexed: true, internalType: "address" },
            { name: "merchant", type: "address", indexed: true, internalType: "address" },
            { name: "token", type: "address", indexed: false, internalType: "address" },
            { name: "amount", type: "uint256", indexed: false, internalType: "uint256" },
            { name: "fee", type: "uint256", indexed: false, internalType: "uint256" },
        ],
        anonymous: false,
    },
    {
        type: "event",
        name: "RefundMade",
        inputs: [
            { name: "paymentId", type: "bytes32", indexed: true, internalType: "bytes32" },
            { name: "merchant", type: "address", indexed: true, internalType: "address" },
            { name: "payer", type: "address", indexed: true, internalType: "address" },
            { name: "amount", type: "uint256", indexed: false, internalType: "uint256" },
            { name: "fee", type: "uint256", indexed: false, internalType: "uint256" },
        ],
        anonymous: false,
    },
    {
        type: "event",
        name: "MerchantRegistered",
        inputs: [
            { name: "merchant", type: "address", indexed: true, internalType: "address" },
        ],
        anonymous: false,
    },
] as const;

export const ERC20_ABI = [
    {
        type: "function",
        name: "balanceOf",
        inputs: [{ name: "account", type: "address", internalType: "address" }],
        outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "approve",
        inputs: [
            { name: "spender", type: "address", internalType: "address" },
            { name: "amount", type: "uint256", internalType: "uint256" },
        ],
        outputs: [{ name: "", type: "bool", internalType: "bool" }],
        stateMutability: "nonpayable",
    },
    {
        type: "function",
        name: "allowance",
        inputs: [
            { name: "owner", type: "address", internalType: "address" },
            { name: "spender", type: "address", internalType: "address" },
        ],
        outputs: [{ name: "", type: "uint256", internalType: "uint256" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "decimals",
        inputs: [],
        outputs: [{ name: "", type: "uint8", internalType: "uint8" }],
        stateMutability: "view",
    },
    {
        type: "function",
        name: "symbol",
        inputs: [],
        outputs: [{ name: "", type: "string", internalType: "string" }],
        stateMutability: "view",
    },
] as const;
