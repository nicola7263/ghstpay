import { createPublicClient, http, formatUnits, parseUnits, Chain } from "viem";
import { mainnet, polygon, sepolia } from "viem/chains";
import { JPYC_ADDRESS, CHAIN_IDS, RPC_URLS, ROUTER_ADDRESSES } from "./constants";
import { ERC20_ABI, ROUTER_ABI } from "./abi";

// Chain configurations
const CHAIN_CONFIGS: Record<number, { chain: Chain; rpcUrl: string; routerAddress: string }> = {
    [CHAIN_IDS.ETHEREUM]: {
        chain: mainnet,
        rpcUrl: RPC_URLS[CHAIN_IDS.ETHEREUM] || "https://eth.llamarpc.com",
        routerAddress: ROUTER_ADDRESSES.ETHEREUM,
    },
    [CHAIN_IDS.POLYGON]: {
        chain: polygon,
        rpcUrl: RPC_URLS[CHAIN_IDS.POLYGON] || "https://polygon.llamarpc.com",
        routerAddress: ROUTER_ADDRESSES.POLYGON,
    },
    [CHAIN_IDS.SEPOLIA]: {
        chain: sepolia,
        rpcUrl: RPC_URLS[CHAIN_IDS.SEPOLIA],
        routerAddress: ROUTER_ADDRESSES.SEPOLIA,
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

// Get JPYC balance for an address on a specific chain
export async function getJPYCBalance(address: string, chainId: number): Promise<bigint> {
    const client = getClient(chainId);

    try {
        const balance = await client.readContract({
            address: JPYC_ADDRESS as `0x${string}`,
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

// Get JPYC balances on all supported chains
export async function getAllJPYCBalances(address: string): Promise<{
    chainId: number;
    balance: bigint;
    formatted: string;
}[]> {
    const chainIds = [CHAIN_IDS.ETHEREUM, CHAIN_IDS.POLYGON];

    const results = await Promise.all(
        chainIds.map(async (chainId) => {
            const balance = await getJPYCBalance(address, chainId);
            return {
                chainId,
                balance,
                formatted: formatUnits(balance, 18),
            };
        })
    );

    return results;
}

// Check which chains have sufficient balance for a payment
export async function getChainsWithSufficientBalance(
    address: string,
    requiredAmount: bigint
): Promise<{ chainId: number; balance: bigint; chainName: string }[]> {
    const balances = await getAllJPYCBalances(address);

    const chainNames: Record<number, string> = {
        [CHAIN_IDS.ETHEREUM]: "Ethereum",
        [CHAIN_IDS.POLYGON]: "Polygon",
        [CHAIN_IDS.SEPOLIA]: "Sepolia",
    };

    return balances
        .filter((b) => b.balance >= requiredAmount)
        .map((b) => ({
            chainId: b.chainId,
            balance: b.balance,
            chainName: chainNames[b.chainId] || "Unknown",
        }));
}

// Check JPYC allowance for the router contract
export async function getJPYCAllowance(
    ownerAddress: string,
    chainId: number
): Promise<bigint> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];

    if (!config.routerAddress) {
        throw new Error(`Router not deployed on chain ${chainId}`);
    }

    try {
        const allowance = await client.readContract({
            address: JPYC_ADDRESS as `0x${string}`,
            abi: ERC20_ABI,
            functionName: "allowance",
            args: [ownerAddress as `0x${string}`, config.routerAddress as `0x${string}`],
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
    const config = CHAIN_CONFIGS[chainId];

    if (!config.routerAddress) return null;

    try {
        const payment = await client.readContract({
            address: config.routerAddress as `0x${string}`,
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

// Check if merchant is registered on-chain
export async function isMerchantRegistered(
    address: string,
    chainId: number
): Promise<boolean> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];

    if (!config.routerAddress) return false;

    try {
        const isRegistered = await client.readContract({
            address: config.routerAddress as `0x${string}`,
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

// Check if payment can be refunded
export async function canRefundPayment(
    paymentId: string,
    chainId: number
): Promise<boolean> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];

    if (!config.routerAddress) return false;

    try {
        const canRefund = await client.readContract({
            address: config.routerAddress as `0x${string}`,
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
