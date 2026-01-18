// JPYC PAY Constants

// JPYC Token Address (same on both chains)
export const JPYC_ADDRESS = "0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29" as const;

// JPYCPaymentRouter Contract Addresses
export const ROUTER_ADDRESSES = {
    SEPOLIA: "0xA2a4Ff0d1a1855929f74f582c0148d0Dcc4F9c0b",
    ETHEREUM: "", // TBD - Production deployment
    POLYGON: "", // TBD - Production deployment
} as const;

// Supported Chain IDs
export const CHAIN_IDS = {
    ETHEREUM: 1,
    POLYGON: 137,
    SEPOLIA: 11155111,
} as const;

// Chain Names for display
export const CHAIN_NAMES: Record<number, string> = {
    [CHAIN_IDS.ETHEREUM]: "Ethereum",
    [CHAIN_IDS.POLYGON]: "Polygon",
    [CHAIN_IDS.SEPOLIA]: "Sepolia",
};

// RPC URLs
export const RPC_URLS: Record<number, string> = {
    [CHAIN_IDS.ETHEREUM]: "https://eth.llamarpc.com",
    [CHAIN_IDS.POLYGON]: "https://polygon.llamarpc.com",
    [CHAIN_IDS.SEPOLIA]: "https://1rpc.io/sepolia",
};

// Fee Configuration
export const FEE_CONFIG = {
    RATE_BPS: 20, // 0.2% = 20 basis points
    MAX_FEE: BigInt("1000000000000000000000"), // 1000 JPYC (18 decimals)
} as const;

// Refund period (72 hours)
export const REFUND_PERIOD_MS = 72 * 60 * 60 * 1000;

// QR Code Expiry (5 minutes)
export const QR_EXPIRY_MS = 5 * 60 * 1000;

// Payment Request Status
export type PaymentStatus = "pending" | "processing" | "completed" | "expired" | "refunded" | "mismatch";
