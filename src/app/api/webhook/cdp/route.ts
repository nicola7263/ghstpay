import { NextRequest, NextResponse } from "next/server";
import { createHmac } from "crypto";
import { getSupabase, updatePaymentRequest, getPaymentRequest } from "@/lib/supabase";
import { getPaymentOnChain } from "@/lib/onchain";
import { CHAIN_IDS } from "@/lib/constants";

// Coinbase CDP Webhook signature verification
const WEBHOOK_SECRET = process.env.CDP_WEBHOOK_SECRET;

interface WebhookPayload {
    webhookId: string;
    eventType: string;
    eventId: string;
    timestamp: string;
    data: {
        // Smart Contract Event / Transaction Event
        contractAddress?: string;
        eventName?: string;  // "PaymentMade" or "RefundMade"
        transactionHash?: string;
        blockNumber?: number;
        blockHash?: string;
        logIndex?: number;
        network?: string;
        args?: {
            paymentId?: string;
            payer?: string;
            merchant?: string;
            token?: string;
            amount?: string;
            fee?: string;
        };
        // UserOperation Event specific
        userOperationHash?: string;
        status?: string;
        sender?: string;
    };
}

// Verify webhook signature from Coinbase CDP
function verifySignature(payload: string, signature: string, timestamp: string): boolean {
    if (!WEBHOOK_SECRET) {
        console.warn("CDP_WEBHOOK_SECRET not configured, skipping signature verification");
        return true; // Allow in development without secret
    }

    const signedPayload = `${timestamp}.${payload}`;
    const expectedSignature = createHmac("sha256", WEBHOOK_SECRET)
        .update(signedPayload)
        .digest("hex");

    return signature === expectedSignature;
}

// Map network name to chainId
function networkToChainId(network: string): number {
    const networkMap: Record<string, number> = {
        "base": 8453,
        "base-sepolia": 84532,
        "ethereum": CHAIN_IDS.ETHEREUM,
        "ethereum-sepolia": CHAIN_IDS.SEPOLIA,
        "polygon": CHAIN_IDS.POLYGON,
        "sepolia": CHAIN_IDS.SEPOLIA,
    };
    return networkMap[network.toLowerCase()] || CHAIN_IDS.SEPOLIA;
}

// POST: Receive webhook from Coinbase CDP
export async function POST(request: NextRequest) {
    try {
        const rawBody = await request.text();
        const signature = request.headers.get("x-coinbase-signature") || "";
        const timestamp = request.headers.get("x-coinbase-timestamp") || "";

        // Verify signature (skip in development if secret not set)
        if (WEBHOOK_SECRET && !verifySignature(rawBody, signature, timestamp)) {
            console.error("Invalid webhook signature");
            return NextResponse.json(
                { error: "Invalid signature" },
                { status: 401 }
            );
        }

        const payload: WebhookPayload = JSON.parse(rawBody);
        console.log("Received webhook:", payload.eventType, payload.eventId);

        // Handle different event types
        switch (payload.eventType) {
            case "evm.smart_contract_event": {
                await handleSmartContractEvent(payload);
                break;
            }
            case "evm.user_operation_included": {
                await handleUserOperationIncluded(payload);
                break;
            }
            case "evm.transaction_confirmed": {
                await handleTransactionConfirmed(payload);
                break;
            }
            default:
                console.log("Unhandled event type:", payload.eventType);
        }

        return NextResponse.json({ received: true });
    } catch (error) {
        console.error("Webhook error:", error);
        return NextResponse.json(
            { error: "Webhook processing failed" },
            { status: 500 }
        );
    }
}

// Handle PaymentMade/RefundMade events from our contract
async function handleSmartContractEvent(payload: WebhookPayload) {
    const { data } = payload;

    if (!data.eventName || !data.args?.paymentId) {
        console.log("Missing event data, skipping");
        return;
    }

    const { eventName, args, transactionHash, network } = data;
    const chainId = network ? networkToChainId(network) : CHAIN_IDS.SEPOLIA;

    console.log(`Processing ${eventName} event for payment ${args.paymentId}`);

    // Find the payment request by paymentId
    const { data: requests, error } = await getSupabase()
        .from("payment_requests")
        .select("*")
        .eq("payment_id", args.paymentId)
        .limit(1);

    if (error || !requests || requests.length === 0) {
        console.log("Payment request not found for paymentId:", args.paymentId);
        return;
    }

    const paymentRequest = requests[0];

    if (eventName === "PaymentMade") {
        // Update to completed
        await updatePaymentRequest(paymentRequest.request_id, {
            status: "completed",
            tx_hash: transactionHash,
            payer_address: args.payer,
        });
        console.log(`Payment ${paymentRequest.request_id} marked as completed`);
    } else if (eventName === "RefundMade") {
        // Update to refunded
        await updatePaymentRequest(paymentRequest.request_id, {
            status: "refunded",
            tx_hash: transactionHash,
        });
        console.log(`Payment ${paymentRequest.request_id} marked as refunded`);
    }
}

// Handle UserOperation inclusion (for ERC-4337 smart accounts)
async function handleUserOperationIncluded(payload: WebhookPayload) {
    const { data } = payload;

    if (!data.userOperationHash) {
        return;
    }

    console.log(`UserOperation ${data.userOperationHash} included in tx ${data.transactionHash}`);

    // Find payment request by userOpHash
    const { data: requests, error } = await getSupabase()
        .from("payment_requests")
        .select("*")
        .eq("user_op_hash", data.userOperationHash)
        .limit(1);

    if (error || !requests || requests.length === 0) {
        console.log("Payment request not found for userOpHash:", data.userOperationHash);
        return;
    }

    const paymentRequest = requests[0];

    // Update with actual transaction hash
    await updatePaymentRequest(paymentRequest.request_id, {
        tx_hash: data.transactionHash,
    });

    // If included successfully, verify on-chain
    if (data.status === "included" && data.transactionHash) {
        const chainId = paymentRequest.chain_id;
        const onChainResult = await getPaymentOnChain(paymentRequest.payment_id, chainId);

        if (onChainResult?.exists) {
            const newStatus = onChainResult.refunded ? "refunded" : "completed";
            await updatePaymentRequest(paymentRequest.request_id, {
                status: newStatus,
            });
            console.log(`Payment ${paymentRequest.request_id} verified and marked as ${newStatus}`);
        }
    }
}

// Handle direct transaction confirmation
async function handleTransactionConfirmed(payload: WebhookPayload) {
    const { data } = payload;

    if (!data.transactionHash) {
        return;
    }

    console.log(`Transaction ${data.transactionHash} confirmed`);

    // Find payment request by tx_hash
    const { data: requests, error } = await getSupabase()
        .from("payment_requests")
        .select("*")
        .eq("tx_hash", data.transactionHash)
        .eq("status", "processing")
        .limit(1);

    if (error || !requests || requests.length === 0) {
        return;
    }

    const paymentRequest = requests[0];
    const chainId = paymentRequest.chain_id;

    // Verify on-chain
    const onChainResult = await getPaymentOnChain(paymentRequest.payment_id, chainId);

    if (onChainResult?.exists) {
        const newStatus = onChainResult.refunded ? "refunded" : "completed";
        await updatePaymentRequest(paymentRequest.request_id, {
            status: newStatus,
        });
        console.log(`Payment ${paymentRequest.request_id} confirmed and marked as ${newStatus}`);
    }
}

// GET: Health check for webhook endpoint
export async function GET() {
    return NextResponse.json({
        status: "ok",
        webhook: "cdp-webhook",
        timestamp: new Date().toISOString(),
    });
}
