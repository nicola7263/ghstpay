// JPYC PAY Constants

// JPYC Token Addresses per chain
export const JPYC_ADDRESSES: Record<number, string> = {
    11155111: "0x431D5dfF03120AFA4bDf332c61A6e1766eF37BDB", // Sepolia
    80002: "0x44d5769783657Fec6B1D7c36B72E67f68aAf1B4D",    // Polygon Amoy
    1: "0x431D5dfF03120AFA4bDf332c61A6e1766eF37BDB",        // Ethereum Mainnet (TBD)
    137: "0x431D5dfF03120AFA4bDf332c61A6e1766eF37BDB",      // Polygon Mainnet (TBD)
} as const;

// For backwards compatibility
export const JPYC_ADDRESS = JPYC_ADDRESSES[11155111];

// JPYCPaymentRouter Contract Addresses
export const ROUTER_ADDRESSES: Record<number, string> = {
    11155111: "0xA2a4Ff0d1a1855929f74f582c0148d0Dcc4F9c0b", // Sepolia
    80002: "",    // Polygon Amoy - TBD (needs deployment)
    1: "",        // Ethereum Mainnet - TBD
    137: "",      // Polygon Mainnet - TBD
} as const;

// Supported Chain IDs
export const CHAIN_IDS = {
    ETHEREUM: 1,
    POLYGON: 137,
    SEPOLIA: 11155111,
    AMOY: 80002,
} as const;

// Test networks mapping to mainnet
export const TESTNET_TO_MAINNET: Record<number, number> = {
    [CHAIN_IDS.SEPOLIA]: CHAIN_IDS.ETHEREUM,
    [CHAIN_IDS.AMOY]: CHAIN_IDS.POLYGON,
};

// Active test chains
export const TEST_CHAINS = [CHAIN_IDS.SEPOLIA, CHAIN_IDS.AMOY] as const;
export const MAINNET_CHAINS = [CHAIN_IDS.ETHEREUM, CHAIN_IDS.POLYGON] as const;

// Current active chains (switch between test/mainnet)
export const ACTIVE_CHAINS = TEST_CHAINS; // Change to MAINNET_CHAINS for production

// Chain Names for display
export const CHAIN_NAMES: Record<number, string> = {
    [CHAIN_IDS.ETHEREUM]: "Ethereum",
    [CHAIN_IDS.POLYGON]: "Polygon",
    [CHAIN_IDS.SEPOLIA]: "Sepolia",
    [CHAIN_IDS.AMOY]: "Amoy",
};

// Chain short names for UI
export const CHAIN_SHORT_NAMES: Record<number, string> = {
    [CHAIN_IDS.ETHEREUM]: "ETH",
    [CHAIN_IDS.POLYGON]: "MATIC",
    [CHAIN_IDS.SEPOLIA]: "SEP",
    [CHAIN_IDS.AMOY]: "AMOY",
};

// RPC URLs
export const RPC_URLS: Record<number, string> = {
    [CHAIN_IDS.ETHEREUM]: "https://eth.llamarpc.com",
    [CHAIN_IDS.POLYGON]: "https://polygon.llamarpc.com",
    [CHAIN_IDS.SEPOLIA]: "https://1rpc.io/sepolia",
    [CHAIN_IDS.AMOY]: "https://rpc-amoy.polygon.technology",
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

// Merchant Registration Status
export interface MerchantRegistrationStatus {
    isRegisteredSepolia: boolean;
    isRegisteredAmoy: boolean;
    isFullyRegistered: boolean; // Both chains registered
}
