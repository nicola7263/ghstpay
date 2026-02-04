import { createPublicClient, http, Chain, formatUnits, defineChain } from "viem";
import { CHAIN_IDS, RPC_URLS, ROUTER_ADDRESSES, CHAIN_NAMES, NATIVE_TOKEN_DECIMALS } from "./constants";
import { ROUTER_ABI } from "./abi";

// Transaction types
export interface TransactionRecord {
    type: "payment" | "refund" | "received";
    paymentId: string;
    txHash: string;
    blockNumber: bigint;
    timestamp?: Date;
    amount: bigint;
    fee: bigint;
    counterparty: string; // merchant for payments, payer for refunds
    chainId: number;
    chainName: string;
}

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
const CHAIN_CONFIGS: Record<number, { chain: Chain; rpcUrl: string; routerAddress: string }> = {
    [CHAIN_IDS.KASPLEX]: {
        chain: kasplex,
        rpcUrl: RPC_URLS[CHAIN_IDS.KASPLEX],
        routerAddress: ROUTER_ADDRESSES[CHAIN_IDS.KASPLEX],
    },
    [CHAIN_IDS.IGRA]: {
        chain: igra,
        rpcUrl: RPC_URLS[CHAIN_IDS.IGRA],
        routerAddress: ROUTER_ADDRESSES[CHAIN_IDS.IGRA],
    },
};

function getClient(chainId: number) {
    const config = CHAIN_CONFIGS[chainId];
    if (!config || !config.routerAddress) return null;

    return createPublicClient({
        chain: config.chain,
        transport: http(config.rpcUrl),
    });
}

// Fetch payment events where user is the payer
async function getPaymentsSent(
    address: string,
    chainId: number,
    fromBlock: bigint = BigInt(0)
): Promise<TransactionRecord[]> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];
    if (!client || !config.routerAddress) return [];

    try {
        const logs = await client.getContractEvents({
            address: config.routerAddress as `0x${string}`,
            abi: ROUTER_ABI,
            eventName: "PaymentMade",
            args: {
                payer: address as `0x${string}`,
            },
            fromBlock,
        });

        return logs.map((log) => ({
            type: "payment" as const,
            paymentId: log.args.paymentId as string,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            counterparty: log.args.merchant as string,
            chainId,
            chainName: CHAIN_NAMES[chainId] || "Unknown",
        }));
    } catch (error) {
        console.error(`Error fetching payments sent on chain ${chainId}:`, error);
        return [];
    }
}

// Fetch payment events where user is the merchant (received payments)
async function getPaymentsReceived(
    address: string,
    chainId: number,
    fromBlock: bigint = BigInt(0)
): Promise<TransactionRecord[]> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];
    if (!client || !config.routerAddress) return [];

    try {
        const logs = await client.getContractEvents({
            address: config.routerAddress as `0x${string}`,
            abi: ROUTER_ABI,
            eventName: "PaymentMade",
            args: {
                merchant: address as `0x${string}`,
            },
            fromBlock,
        });

        return logs.map((log) => ({
            type: "received" as const,
            paymentId: log.args.paymentId as string,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            counterparty: log.args.payer as string,
            chainId,
            chainName: CHAIN_NAMES[chainId] || "Unknown",
        }));
    } catch (error) {
        console.error(`Error fetching payments received on chain ${chainId}:`, error);
        return [];
    }
}

// Fetch refund events where user is the merchant (refunds issued)
async function getRefundsIssued(
    address: string,
    chainId: number,
    fromBlock: bigint = BigInt(0)
): Promise<TransactionRecord[]> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];
    if (!client || !config.routerAddress) return [];

    try {
        const logs = await client.getContractEvents({
            address: config.routerAddress as `0x${string}`,
            abi: ROUTER_ABI,
            eventName: "RefundMade",
            args: {
                merchant: address as `0x${string}`,
            },
            fromBlock,
        });

        return logs.map((log) => ({
            type: "refund" as const,
            paymentId: log.args.paymentId as string,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            counterparty: log.args.payer as string,
            chainId,
            chainName: CHAIN_NAMES[chainId] || "Unknown",
        }));
    } catch (error) {
        console.error(`Error fetching refunds issued on chain ${chainId}:`, error);
        return [];
    }
}

// Fetch refund events where user is the payer (refunds received)
async function getRefundsReceived(
    address: string,
    chainId: number,
    fromBlock: bigint = BigInt(0)
): Promise<TransactionRecord[]> {
    const client = getClient(chainId);
    const config = CHAIN_CONFIGS[chainId];
    if (!client || !config.routerAddress) return [];

    try {
        const logs = await client.getContractEvents({
            address: config.routerAddress as `0x${string}`,
            abi: ROUTER_ABI,
            eventName: "RefundMade",
            args: {
                payer: address as `0x${string}`,
            },
            fromBlock,
        });

        return logs.map((log) => ({
            type: "refund" as const,
            paymentId: log.args.paymentId as string,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            counterparty: log.args.merchant as string,
            chainId,
            chainName: CHAIN_NAMES[chainId] || "Unknown",
        }));
    } catch (error) {
        console.error(`Error fetching refunds received on chain ${chainId}:`, error);
        return [];
    }
}

// Get all transaction history for an address across all chains
export async function getTransactionHistory(
    address: string,
    options?: {
        chainIds?: number[];
        fromBlock?: bigint;
        limit?: number;
    }
): Promise<TransactionRecord[]> {
    const chainIds = options?.chainIds || [CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA];
    const fromBlock = options?.fromBlock || BigInt(0);
    const limit = options?.limit || 50;

    // Fetch all types of transactions from all chains in parallel
    const results = await Promise.all(
        chainIds.flatMap((chainId) => [
            getPaymentsSent(address, chainId, fromBlock),
            getPaymentsReceived(address, chainId, fromBlock),
            getRefundsIssued(address, chainId, fromBlock),
            getRefundsReceived(address, chainId, fromBlock),
        ])
    );

    // Flatten and deduplicate by txHash
    const allTxs = results.flat();
    const uniqueTxs = Array.from(
        new Map(allTxs.map((tx) => [`${tx.txHash}-${tx.type}`, tx])).values()
    );

    // Sort by block number (descending - newest first)
    uniqueTxs.sort((a, b) => Number(b.blockNumber - a.blockNumber));

    // Apply limit
    return uniqueTxs.slice(0, limit);
}

// Get block timestamp (for displaying dates)
export async function getBlockTimestamp(
    chainId: number,
    blockNumber: bigint
): Promise<Date | null> {
    const client = getClient(chainId);
    if (!client) return null;

    try {
        const block = await client.getBlock({ blockNumber });
        return new Date(Number(block.timestamp) * 1000);
    } catch {
        return null;
    }
}

// Format transaction for display
export function formatTransaction(tx: TransactionRecord): {
    type: string;
    typeLabel: string;
    amount: string;
    amountDisplay: string;
    counterpartyShort: string;
    chainName: string;
    isPositive: boolean;
} {
    const amount = formatUnits(tx.amount, NATIVE_TOKEN_DECIMALS);
    const amountNum = parseFloat(amount);

    const typeLabels: Record<string, string> = {
        payment: "支払い",
        received: "受取り",
        refund: "返金",
    };

    const isPositive = tx.type === "received" || tx.type === "refund";

    return {
        type: tx.type,
        typeLabel: typeLabels[tx.type] || tx.type,
        amount,
        amountDisplay: `${isPositive ? "+" : "-"}${amountNum.toLocaleString("ja-JP", { maximumFractionDigits: 6 })} KAS`,
        counterpartyShort: `${tx.counterparty.slice(0, 6)}...${tx.counterparty.slice(-4)}`,
        chainName: tx.chainName,
        isPositive,
    };
}
