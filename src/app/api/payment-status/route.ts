import { NextRequest, NextResponse } from "next/server";
import { CHAIN_IDS } from "@/lib/constants";
import { canRefundPayment, getPaymentOnChain } from "@/lib/onchain";

// GET: Verify payment status on-chain
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const paymentId = searchParams.get("paymentId");
        const expectedMerchant = searchParams.get("merchant");
        const expectedAmount = searchParams.get("amount");
        const chainIdParam = searchParams.get("chainId");
        const chainId = chainIdParam ? parseInt(chainIdParam) : CHAIN_IDS.KASPLEX;

        if (!paymentId) {
            return NextResponse.json(
                { error: "Missing paymentId" },
                { status: 400 }
            );
        }

        // Query on-chain payment
        const payment = await getPaymentOnChain(paymentId, chainId);

        // Check if payment exists
        if (!payment?.exists) {
            return NextResponse.json({
                exists: false,
                status: "not_found",
            });
        }

        // Verify merchant if provided
        if (expectedMerchant && payment.merchant?.toLowerCase() !== expectedMerchant.toLowerCase()) {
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

            if (payment.amount && payment.amount < expectedAmountBigInt) {
                return NextResponse.json({
                    exists: true,
                    status: "mismatch",
                    reason: "Amount insufficient",
                    onChain: {
                        amount: payment.amount?.toString(),
                        expected: expectedAmount,
                    },
                });
            }
        }

        // Check refund status
        const canRefund = await canRefundPayment(paymentId, chainId);

        return NextResponse.json({
            exists: true,
            status: payment.refunded ? "refunded" : "completed",
            payment: {
                payer: payment.payer,
                merchant: payment.merchant,
                token: payment.token,
                amount: payment.amount?.toString(),
                fee: payment.fee?.toString(),
                timestamp: payment.timestamp?.toString(),
                refunded: payment.refunded,
                canRefund,
                chainId,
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
