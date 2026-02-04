// GhstPay Constants

export const APP_NAME = "GhstPay";
export const APP_TAGLINE = "Kaspa L2ネイティブ決済";

export const NATIVE_TOKEN_SYMBOL = "KAS";
export const NATIVE_TOKEN_DECIMALS = 18;
export const NATIVE_TOKEN_ADDRESS = "0x0000000000000000000000000000000000000000";

// Supported Chain IDs
export const CHAIN_IDS = {
    KASPLEX: 167012,
    IGRA: 19416,
} as const;

// GhstPay Router Contract Addresses
export const ROUTER_ADDRESSES: Record<number, string> = {
    [CHAIN_IDS.KASPLEX]: process.env.NEXT_PUBLIC_ROUTER_ADDRESS_KASPLEX || "",
    [CHAIN_IDS.IGRA]: process.env.NEXT_PUBLIC_ROUTER_ADDRESS_IGRA || "",
} as const;

// Active chains
export const ACTIVE_CHAINS = [CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA] as const;

// Chain Names for display
export const CHAIN_NAMES: Record<number, string> = {
    [CHAIN_IDS.KASPLEX]: "Kasplex zkEVM",
    [CHAIN_IDS.IGRA]: "Igra Caravel",
};

// Chain short names for UI
export const CHAIN_SHORT_NAMES: Record<number, string> = {
    [CHAIN_IDS.KASPLEX]: "KASPLEX",
    [CHAIN_IDS.IGRA]: "IGRA",
};

// RPC URLs
export const RPC_URLS: Record<number, string> = {
    [CHAIN_IDS.KASPLEX]: "https://rpc.kasplextest.xyz",
    [CHAIN_IDS.IGRA]: "https://caravel.igralabs.com:8545",
};

// Fee Configuration
export const FEE_CONFIG = {
    RATE_BPS: 20, // 0.2% = 20 basis points
    MAX_FEE: BigInt("1000000000000000000000"), // 1000 KAS (18 decimals)
} as const;

// Refund period (72 hours)
export const REFUND_PERIOD_MS = 72 * 60 * 60 * 1000;

// QR Code Expiry (5 minutes)
export const QR_EXPIRY_MS = 5 * 60 * 1000;

// Payment Request Status
export type PaymentStatus = "pending" | "processing" | "completed" | "expired" | "refunded" | "mismatch";

// Merchant Registration Status
export interface MerchantRegistrationStatus {
    [CHAIN_IDS.KASPLEX]: boolean;
    [CHAIN_IDS.IGRA]: boolean;
    isFullyRegistered: boolean; // Both chains registered
}
