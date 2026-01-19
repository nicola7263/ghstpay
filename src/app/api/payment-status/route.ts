import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { sepolia } from "viem/chains";
import { ROUTER_ADDRESSES, RPC_URLS, CHAIN_IDS } from "@/lib/constants";
import { ROUTER_ABI } from "@/lib/abi";

// Create viem client
const client = createPublicClient({
    chain: sepolia,
    transport: http(RPC_URLS[CHAIN_IDS.SEPOLIA]),
});

// GET: Verify payment status on-chain
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const paymentId = searchParams.get("paymentId");
        const expectedMerchant = searchParams.get("merchant");
        const expectedAmount = searchParams.get("amount");

        if (!paymentId) {
            return NextResponse.json(
                { error: "Missing paymentId" },
                { status: 400 }
            );
        }

        // Query on-chain payment
        const payment = await client.readContract({
            address: ROUTER_ADDRESSES[CHAIN_IDS.SEPOLIA] as `0x${string}`,
            abi: ROUTER_ABI,
            functionName: "getPayment",
            args: [paymentId as `0x${string}`],
        });

        // Check if payment exists
        if (payment.payer === "0x0000000000000000000000000000000000000000") {
            return NextResponse.json({
                exists: false,
                status: "not_found",
            });
        }

        // Verify merchant if provided
        if (expectedMerchant && payment.merchant.toLowerCase() !== expectedMerchant.toLowerCase()) {
            return NextResponse.json({
                exists: true,
                status: "mismatch",
                reason: "Merchant address mismatch",
                onChain: {
                    merchant: payment.merchant,
                    expected: expectedMerchant,
                },
            });
        }

        // Verify amount if provided
        if (expectedAmount) {
            let expectedAmountBigInt: bigint;
            try {
                expectedAmountBigInt = BigInt(expectedAmount);
            } catch {
                return NextResponse.json(
                    { error: "Invalid amount format" },
                    { status: 400 }
                );
            }

            if (payment.amount < expectedAmountBigInt) {
                return NextResponse.json({
                    exists: true,
                    status: "mismatch",
                    reason: "Amount insufficient",
                    onChain: {
                        amount: payment.amount.toString(),
                        expected: expectedAmount,
                    },
                });
            }
        }

        // Check refund status
        const canRefund = await client.readContract({
            address: ROUTER_ADDRESSES[CHAIN_IDS.SEPOLIA] as `0x${string}`,
            abi: ROUTER_ABI,
            functionName: "canRefund",
            args: [paymentId as `0x${string}`],
        });

        return NextResponse.json({
            exists: true,
            status: payment.refunded ? "refunded" : "completed",
            payment: {
                payer: payment.payer,
                merchant: payment.merchant,
                token: payment.token,
                amount: payment.amount.toString(),
                fee: payment.fee.toString(),
                timestamp: payment.timestamp.toString(),
                refunded: payment.refunded,
                canRefund,
            },
        });
    } catch (error) {
        console.error("Error verifying payment:", error);
        return NextResponse.json(
            { error: "Failed to verify payment" },
            { status: 500 }
        );
    }
}
