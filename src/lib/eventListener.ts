import { createPublicClient, http, Chain, defineChain } from "viem";
import { ROUTER_ADDRESSES, RPC_URLS, CHAIN_IDS, NATIVE_TOKEN_DECIMALS } from "./constants";
import { ROUTER_ABI } from "./abi";

// Event types
export interface PaymentEvent {
    paymentId: string;
    payer: string;
    merchant: string;
    token: string;
    amount: bigint;
    fee: bigint;
    txHash: string;
    blockNumber: bigint;
}

export interface RefundEvent {
    paymentId: string;
    merchant: string;
    payer: string;
    amount: bigint;
    fee: bigint;
    txHash: string;
    blockNumber: bigint;
}

// Event callback types
type PaymentCallback = (event: PaymentEvent) => void;
type RefundCallback = (event: RefundEvent) => void;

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

// Get chain config by chainId
function getChainConfig(chainId: number): { chain: Chain; rpcUrl: string; routerAddress: `0x${string}` } {
    switch (chainId) {
        case CHAIN_IDS.KASPLEX:
            return {
                chain: kasplex,
                rpcUrl: RPC_URLS[CHAIN_IDS.KASPLEX],
                routerAddress: ROUTER_ADDRESSES[CHAIN_IDS.KASPLEX] as `0x${string}`,
            };
        case CHAIN_IDS.IGRA:
        default:
            return {
                chain: igra,
                rpcUrl: RPC_URLS[CHAIN_IDS.IGRA],
                routerAddress: ROUTER_ADDRESSES[CHAIN_IDS.IGRA] as `0x${string}`,
            };
    }
}

// Event listener class
export class EventListener {
    private client;
    private routerAddress: `0x${string}`;
    private chainId: number;
    private paymentCallbacks: PaymentCallback[] = [];
    private refundCallbacks: RefundCallback[] = [];
    private unwatchPayment: (() => void) | null = null;
    private unwatchRefund: (() => void) | null = null;

    constructor(chainId: number = CHAIN_IDS.KASPLEX) {
        this.chainId = chainId;
        const { chain, rpcUrl, routerAddress } = getChainConfig(chainId);

        this.client = createPublicClient({
            chain,
            transport: http(rpcUrl),
        });

        this.routerAddress = routerAddress;
    }

    // Get current chain ID
    getChainId(): number {
        return this.chainId;
    }

    // Get router address for current chain
    getRouterAddress(): string {
        return this.routerAddress;
    }

    // Subscribe to payment events
    onPayment(callback: PaymentCallback) {
        this.paymentCallbacks.push(callback);
    }

    // Subscribe to refund events
    onRefund(callback: RefundCallback) {
        this.refundCallbacks.push(callback);
    }

    // Remove payment callback
    offPayment(callback: PaymentCallback) {
        this.paymentCallbacks = this.paymentCallbacks.filter((cb) => cb !== callback);
    }

    // Remove refund callback
    offRefund(callback: RefundCallback) {
        this.refundCallbacks = this.refundCallbacks.filter((cb) => cb !== callback);
    }

    // Start listening for events
    async start() {
        console.log(`Starting event listener for router ${this.routerAddress} on chain ${this.chainId}`);

        // Watch for PaymentMade events
        this.unwatchPayment = this.client.watchContractEvent({
            address: this.routerAddress,
            abi: ROUTER_ABI,
            eventName: "PaymentMade",
            onLogs: (logs) => {
                for (const log of logs) {
                    const event: PaymentEvent = {
                        paymentId: log.args.paymentId as string,
                        payer: log.args.payer as string,
                        merchant: log.args.merchant as string,
                        token: log.args.token as string,
                        amount: log.args.amount as bigint,
                        fee: log.args.fee as bigint,
                        txHash: log.transactionHash,
                        blockNumber: log.blockNumber,
                    };

                    console.log("Payment detected:", event.paymentId);
                    this.paymentCallbacks.forEach((cb) => cb(event));
                }
            },
        });

        // Watch for RefundMade events
        this.unwatchRefund = this.client.watchContractEvent({
            address: this.routerAddress,
            abi: ROUTER_ABI,
            eventName: "RefundMade",
            onLogs: (logs) => {
                for (const log of logs) {
                    const event: RefundEvent = {
                        paymentId: log.args.paymentId as string,
                        merchant: log.args.merchant as string,
                        payer: log.args.payer as string,
                        amount: log.args.amount as bigint,
                        fee: log.args.fee as bigint,
                        txHash: log.transactionHash,
                        blockNumber: log.blockNumber,
                    };

                    console.log("Refund detected:", event.paymentId);
                    this.refundCallbacks.forEach((cb) => cb(event));
                }
            },
        });
    }

    // Stop listening for all events
    stop() {
        if (this.unwatchPayment) {
            this.unwatchPayment();
            this.unwatchPayment = null;
        }
        if (this.unwatchRefund) {
            this.unwatchRefund();
            this.unwatchRefund = null;
        }
        console.log("Event listener stopped");
    }

    // Query past events
    async getPastPayments(fromBlock: bigint): Promise<PaymentEvent[]> {
        const logs = await this.client.getContractEvents({
            address: this.routerAddress,
            abi: ROUTER_ABI,
            eventName: "PaymentMade",
            fromBlock,
        });

        return logs.map((log) => ({
            paymentId: log.args.paymentId as string,
            payer: log.args.payer as string,
            merchant: log.args.merchant as string,
            token: log.args.token as string,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
        }));
    }

    // Query past refunds
    async getPastRefunds(fromBlock: bigint): Promise<RefundEvent[]> {
        const logs = await this.client.getContractEvents({
            address: this.routerAddress,
            abi: ROUTER_ABI,
            eventName: "RefundMade",
            fromBlock,
        });

        return logs.map((log) => ({
            paymentId: log.args.paymentId as string,
            merchant: log.args.merchant as string,
            payer: log.args.payer as string,
            amount: log.args.amount as bigint,
            fee: log.args.fee as bigint,
            txHash: log.transactionHash,
            blockNumber: log.blockNumber,
        }));
    }

    // Verify a specific payment on-chain
    async verifyPayment(
        paymentId: string,
        expectedMerchant: string,
        expectedAmount: bigint
    ): Promise<{ valid: boolean; reason?: string }> {
        try {
            const payment = (await this.client.readContract({
                address: this.routerAddress,
                abi: ROUTER_ABI,
                functionName: "getPayment",
                args: [paymentId as `0x${string}`],
            })) as { payer: string; merchant: string; amount: bigint };

            if (payment.payer === "0x0000000000000000000000000000000000000000") {
                return { valid: false, reason: "Payment not found" };
            }

            if (payment.merchant.toLowerCase() !== expectedMerchant.toLowerCase()) {
                return { valid: false, reason: "Merchant mismatch" };
            }

            if (payment.amount < expectedAmount) {
                return { valid: false, reason: "Amount insufficient" };
            }

            return { valid: true };
        } catch (error) {
            return { valid: false, reason: "Verification failed" };
        }
    }
}

// Instance cache by chainId
const eventListeners = new Map<number, EventListener>();

export function getEventListener(chainId: number = CHAIN_IDS.KASPLEX): EventListener {
    if (!eventListeners.has(chainId)) {
        eventListeners.set(chainId, new EventListener(chainId));
    }
    return eventListeners.get(chainId)!;
}

// Clean up all listeners
export function stopAllEventListeners() {
    eventListeners.forEach((listener) => listener.stop());
    eventListeners.clear();
}
