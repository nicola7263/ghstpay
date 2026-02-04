import { createPublicClient, http, formatUnits, parseUnits, Chain, defineChain } from "viem";
import {
    CHAIN_IDS,
    RPC_URLS,
    ROUTER_ADDRESSES,
    ACTIVE_CHAINS,
    CHAIN_NAMES,
    NATIVE_TOKEN_DECIMALS,
} from "./constants";
import { ROUTER_ABI } from "./abi";

const kasplex = defineChain({
    id: CHAIN_IDS.KASPLEX,
    name: "Kasplex zkEVM Testnet",
    nativeCurrency: { name: "Kaspa", symbol: "KAS", decimals: NATIVE_TOKEN_DECIMALS },
    rpcUrls: {
        default: { http: [RPC_URLS[CHAIN_IDS.KASPLEX]] },
    },
    blockExplorers: {
        default: { name: "Kasplex Explorer", url: "https://explorer.testnet.kasplextest.xyz" },
    },
    testnet: true,
});

const igra = defineChain({
    id: CHAIN_IDS.IGRA,
    name: "Igra Caravel",
    nativeCurrency: { name: "Kaspa", symbol: "KAS", decimals: NATIVE_TOKEN_DECIMALS },
    rpcUrls: {
        default: { http: [RPC_URLS[CHAIN_IDS.IGRA]] },
    },
    blockExplorers: {
        default: { name: "Igra Explorer", url: "https://explorer.caravel.igralabs.com" },
    },
    testnet: true,
});

// Chain configurations
const CHAIN_CONFIGS: Record<number, { chain: Chain; rpcUrl: string }> = {
    [CHAIN_IDS.KASPLEX]: {
        chain: kasplex,
        rpcUrl: RPC_URLS[CHAIN_IDS.KASPLEX],
    },
    [CHAIN_IDS.IGRA]: {
        chain: igra,
        rpcUrl: RPC_URLS[CHAIN_IDS.IGRA],
    },
};

// Create client for specific chain
export function getPublicClient(chainId: number) {
    const config = CHAIN_CONFIGS[chainId];
    if (!config) throw new Error(`Unsupported chain: ${chainId}`);

    return createPublicClient({
        chain: config.chain,
        transport: http(config.rpcUrl),
    });
}

// Get router address for a specific chain
function getRouterAddress(chainId: number): `0x${string}` | null {
    const address = ROUTER_ADDRESSES[chainId];
    return address ? (address as `0x${string}`) : null;
}

// Balance info per chain
export interface ChainBalance {
    chainId: number;
    chainName: string;
    balance: bigint;
    formatted: string;
}

// Total balance across all chains
export interface TotalBalance {
    total: bigint;
    formatted: string;
    perChain: ChainBalance[];
}

// Get KAS balance for an address on a specific chain
export async function getKASBalance(address: string, chainId: number): Promise<bigint> {
    const client = getPublicClient(chainId);

    try {
        return await client.getBalance({ address: address as `0x${string}` });
    } catch (error) {
        console.error(`Error fetching KAS balance on chain ${chainId}:`, error);
        return BigInt(0);
    }
}

// Get KAS balances on all ACTIVE chains with total
export async function getAllKASBalances(address: string): Promise<TotalBalance> {
    const results = await Promise.all(
        ACTIVE_CHAINS.map(async (chainId) => {
            const balance = await getKASBalance(address, chainId);
            return {
                chainId,
                chainName: CHAIN_NAMES[chainId] || "Unknown",
                balance,
                formatted: formatUnits(balance, NATIVE_TOKEN_DECIMALS),
            };
        })
    );

    const total = results.reduce((sum, r) => sum + r.balance, BigInt(0));

    return {
        total,
        formatted: formatUnits(total, NATIVE_TOKEN_DECIMALS),
        perChain: results,
    };
}

// Check which chains have sufficient balance for a payment
export async function getChainsWithSufficientBalance(
    address: string,
    requiredAmount: bigint
): Promise<ChainBalance[]> {
    const { perChain } = await getAllKASBalances(address);

    return perChain.filter((b) => b.balance >= requiredAmount);
}


// Get payment details from on-chain
export async function getPaymentOnChain(
    paymentId: string,
    chainId: number
): Promise<{
    exists: boolean;
    payer?: string;
    merchant?: string;
    token?: string;
    amount?: bigint;
    fee?: bigint;
    timestamp?: bigint;
    refunded?: boolean;
} | null> {
    const client = getPublicClient(chainId);
    const routerAddress = getRouterAddress(chainId);

    if (!routerAddress) return null;

    try {
        const payment = await client.readContract({
            address: routerAddress,
            abi: ROUTER_ABI,
            functionName: "getPayment",
            args: [paymentId as `0x${string}`],
        }) as {
            payer: string;
            merchant: string;
            token: string;
            amount: bigint;
            fee: bigint;
            timestamp: bigint;
            refunded: boolean;
        };

        if (payment.payer === "0x0000000000000000000000000000000000000000") {
            return { exists: false };
        }

        return {
            exists: true,
            payer: payment.payer,
            merchant: payment.merchant,
            token: payment.token,
            amount: payment.amount,
            fee: payment.fee,
            timestamp: payment.timestamp,
            refunded: payment.refunded,
        };
    } catch (error) {
        console.error(`Error fetching payment on chain ${chainId}:`, error);
        return null;
    }
}

// Get payment request details from on-chain
export async function getPaymentRequestOnChain(
    paymentId: string,
    chainId: number
): Promise<{
    exists: boolean;
    merchant?: string;
    token?: string;
    amount?: bigint;
    fee?: bigint;
    expiresAt?: bigint;
    fulfilled?: boolean;
    canceled?: boolean;
} | null> {
    const client = getPublicClient(chainId);
    const routerAddress = getRouterAddress(chainId);

    if (!routerAddress) return null;

    try {
        const request = await client.readContract({
            address: routerAddress,
            abi: ROUTER_ABI,
            functionName: "getPaymentRequest",
            args: [paymentId as `0x${string}`],
        }) as {
            merchant: string;
            token: string;
            amount: bigint;
            fee: bigint;
            expiresAt: bigint;
            fulfilled: boolean;
            canceled: boolean;
        };

        if (request.merchant === "0x0000000000000000000000000000000000000000") {
            return { exists: false };
        }

        return {
            exists: true,
            merchant: request.merchant,
            token: request.token,
            amount: request.amount,
            fee: request.fee,
            expiresAt: request.expiresAt,
            fulfilled: request.fulfilled,
            canceled: request.canceled,
        };
    } catch (error) {
        console.error(`Error fetching payment request on chain ${chainId}:`, error);
        return null;
    }
}

// Merchant registration status per chain
export interface MerchantRegistrationStatus {
    [CHAIN_IDS.KASPLEX]: boolean;
    [CHAIN_IDS.IGRA]: boolean;
    isFullyRegistered: boolean;
}

// Check if merchant is registered on-chain (single chain)
export async function isMerchantRegisteredOnChain(
    address: string,
    chainId: number
): Promise<boolean> {
    const client = getPublicClient(chainId);
    const routerAddress = getRouterAddress(chainId);

    if (!routerAddress) return false;

    try {
        const isRegistered = await client.readContract({
            address: routerAddress,
            abi: ROUTER_ABI,
            functionName: "merchants",
            args: [address as `0x${string}`],
        });

        return isRegistered as boolean;
    } catch (error) {
        console.error(`Error checking merchant registration on chain ${chainId}:`, error);
        return false;
    }
}

// Check merchant registration on all active chains
export async function getMerchantRegistrationStatus(
    address: string
): Promise<MerchantRegistrationStatus> {
    const [kasplexStatus, igraStatus] = await Promise.all([
        isMerchantRegisteredOnChain(address, CHAIN_IDS.KASPLEX),
        isMerchantRegisteredOnChain(address, CHAIN_IDS.IGRA),
    ]);

    return {
        [CHAIN_IDS.KASPLEX]: kasplexStatus,
        [CHAIN_IDS.IGRA]: igraStatus,
        isFullyRegistered: kasplexStatus && igraStatus,
    };
}

// Check if payment can be refunded
export async function canRefundPayment(
    paymentId: string,
    chainId: number
): Promise<boolean> {
    const client = getPublicClient(chainId);
    const routerAddress = getRouterAddress(chainId);

    if (!routerAddress) return false;

    try {
        const canRefund = await client.readContract({
            address: routerAddress,
            abi: ROUTER_ABI,
            functionName: "canRefund",
            args: [paymentId as `0x${string}`],
        });

        return canRefund as boolean;
    } catch (error) {
        console.error(`Error checking refund eligibility on chain ${chainId}:`, error);
        return false;
    }
}

// Format KAS amount for display (18 decimals)
export function formatKAS(amount: bigint): string {
    const formatted = formatUnits(amount, NATIVE_TOKEN_DECIMALS);
    const num = parseFloat(formatted);
    return num.toLocaleString("ja-JP", { maximumFractionDigits: 6 });
}

// Parse KAS amount from string to bigint
export function parseKAS(amount: string): bigint {
    return parseUnits(amount, NATIVE_TOKEN_DECIMALS);
}
