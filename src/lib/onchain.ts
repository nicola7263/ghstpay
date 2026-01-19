import { createPublicClient, http, formatUnits, parseUnits, Chain, defineChain } from "viem";
import { mainnet, polygon, sepolia } from "viem/chains";
import {
    JPYC_ADDRESSES,
    CHAIN_IDS,
    RPC_URLS,
    ROUTER_ADDRESSES,
    ACTIVE_CHAINS,
    CHAIN_NAMES,
} from "./constants";
import { ERC20_ABI, ROUTER_ABI } from "./abi";

// Define Polygon Amoy chain (not in viem by default)
const polygonAmoy = defineChain({
    id: 80002,
    name: "Polygon Amoy",
    nativeCurrency: { name: "MATIC", symbol: "MATIC", decimals: 18 },
    rpcUrls: {
        default: { http: ["https://rpc-amoy.polygon.technology"] },
    },
    blockExplorers: {
        default: { name: "OKLink", url: "https://www.oklink.com/amoy" },
    },
    testnet: true,
});

// Chain configurations
const CHAIN_CONFIGS: Record<number, { chain: Chain; rpcUrl: string }> = {
    [CHAIN_IDS.ETHEREUM]: {
        chain: mainnet,
        rpcUrl: RPC_URLS[CHAIN_IDS.ETHEREUM],
    },
    [CHAIN_IDS.POLYGON]: {
        chain: polygon,
        rpcUrl: RPC_URLS[CHAIN_IDS.POLYGON],
    },
    [CHAIN_IDS.SEPOLIA]: {
        chain: sepolia,
        rpcUrl: RPC_URLS[CHAIN_IDS.SEPOLIA],
    },
    [CHAIN_IDS.AMOY]: {
        chain: polygonAmoy,
        rpcUrl: RPC_URLS[CHAIN_IDS.AMOY],
    },
};

// Create client for specific chain
function getClient(chainId: number) {
    const config = CHAIN_CONFIGS[chainId];
    if (!config) throw new Error(`Unsupported chain: ${chainId}`);

    return createPublicClient({
        chain: config.chain,
        transport: http(config.rpcUrl),
    });
}

// Get JPYC address for a specific chain
function getJPYCAddress(chainId: number): `0x${string}` | null {
    const address = JPYC_ADDRESSES[chainId];
    return address ? (address as `0x${string}`) : null;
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

// Get JPYC balance for an address on a specific chain
export async function getJPYCBalance(address: string, chainId: number): Promise<bigint> {
    const client = getClient(chainId);
    const jpycAddress = getJPYCAddress(chainId);

    if (!jpycAddress) {
        console.warn(`JPYC not deployed on chain ${chainId}`);
        return BigInt(0);
    }

    try {
        const balance = await client.readContract({
            address: jpycAddress,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [address as `0x${string}`],
        });

        return balance as bigint;
    } catch (error) {
        console.error(`Error fetching JPYC balance on chain ${chainId}:`, error);
        return BigInt(0);
    }
}

// Get JPYC balances on all ACTIVE chains with total
export async function getAllJPYCBalances(address: string): Promise<TotalBalance> {
    const results = await Promise.all(
        ACTIVE_CHAINS.map(async (chainId) => {
            const balance = await getJPYCBalance(address, chainId);
            return {
                chainId,
                chainName: CHAIN_NAMES[chainId] || "Unknown",
                balance,
                formatted: formatUnits(balance, 18),
            };
        })
    );

    const total = results.reduce((sum, r) => sum + r.balance, BigInt(0));

    return {
        total,
        formatted: formatUnits(total, 18),
        perChain: results,
    };
}

// Check which chains have sufficient balance for a payment
export async function getChainsWithSufficientBalance(
    address: string,
    requiredAmount: bigint
): Promise<ChainBalance[]> {
    const { perChain } = await getAllJPYCBalances(address);

    return perChain.filter((b) => b.balance >= requiredAmount);
}

// Check JPYC allowance for the router contract
export async function getJPYCAllowance(
    ownerAddress: string,
    chainId: number
): Promise<bigint> {
    const client = getClient(chainId);
    const jpycAddress = getJPYCAddress(chainId);
    const routerAddress = getRouterAddress(chainId);

    if (!jpycAddress || !routerAddress) {
        return BigInt(0);
    }

    try {
        const allowance = await client.readContract({
            address: jpycAddress,
            abi: ERC20_ABI,
            functionName: "allowance",
            args: [ownerAddress as `0x${string}`, routerAddress],
        });

        return allowance as bigint;
    } catch (error) {
        console.error(`Error fetching allowance on chain ${chainId}:`, error);
        return BigInt(0);
    }
}

// Get payment details from on-chain
export async function getPaymentOnChain(
    paymentId: string,
    chainId: number
): Promise<{
    exists: boolean;
    payer?: string;
    merchant?: string;
    amount?: bigint;
    fee?: bigint;
    timestamp?: bigint;
    refunded?: boolean;
} | null> {
    const client = getClient(chainId);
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

// Merchant registration status per chain
export interface MerchantRegistrationStatus {
    [CHAIN_IDS.SEPOLIA]: boolean;
    [CHAIN_IDS.AMOY]: boolean;
    isFullyRegistered: boolean;
}

// Check if merchant is registered on-chain (single chain)
export async function isMerchantRegisteredOnChain(
    address: string,
    chainId: number
): Promise<boolean> {
    const client = getClient(chainId);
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
    const [sepolia, amoy] = await Promise.all([
        isMerchantRegisteredOnChain(address, CHAIN_IDS.SEPOLIA),
        isMerchantRegisteredOnChain(address, CHAIN_IDS.AMOY),
    ]);

    return {
        [CHAIN_IDS.SEPOLIA]: sepolia,
        [CHAIN_IDS.AMOY]: amoy,
        isFullyRegistered: sepolia && amoy,
    };
}

// Check if payment can be refunded
export async function canRefundPayment(
    paymentId: string,
    chainId: number
): Promise<boolean> {
    const client = getClient(chainId);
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

// Format JPYC amount for display (18 decimals)
export function formatJPYC(amount: bigint): string {
    const formatted = formatUnits(amount, 18);
    const num = parseFloat(formatted);
    return num.toLocaleString("ja-JP", { maximumFractionDigits: 0 });
}

// Parse JPYC amount from string to bigint
export function parseJPYC(amount: string): bigint {
    return parseUnits(amount, 18);
}
