import { NextRequest, NextResponse } from "next/server";
import { getSupabase, updatePaymentRequest } from "@/lib/supabase";
import { getPaymentOnChain } from "@/lib/onchain";

// Secret key for cron job authentication
const CRON_SECRET = process.env.CRON_SECRET;

// POST: Process pending/processing payments (called by cron)
export async function POST(request: NextRequest) {
    try {
        // Verify cron secret
        const authHeader = request.headers.get("authorization");
        if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const results = await processPendingPayments();

        return NextResponse.json({
            processed: results.processed,
            updated: results.updated,
            errors: results.errors,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error("Cron job error:", error);
        return NextResponse.json(
            { error: "Processing failed" },
            { status: 500 }
        );
    }
}

// GET: Manual trigger / health check
export async function GET(request: NextRequest) {
    // Check for secret in query params for manual trigger
    const { searchParams } = new URL(request.url);
    const secret = searchParams.get("secret");

    if (CRON_SECRET && secret !== CRON_SECRET) {
        return NextResponse.json({
            status: "ok",
            endpoint: "verify-payments",
            note: "Add ?secret=XXX to trigger manually",
        });
    }

    // Process payments
    const results = await processPendingPayments();

    return NextResponse.json({
        processed: results.processed,
        updated: results.updated,
        errors: results.errors,
        timestamp: new Date().toISOString(),
    });
}

interface ProcessingResult {
    processed: number;
    updated: number;
    errors: number;
}

async function processPendingPayments(): Promise<ProcessingResult> {
    const result: ProcessingResult = {
        processed: 0,
        updated: 0,
        errors: 0,
    };

    try {
        // Get all processing payments that have a tx_hash or user_op_hash
        const { data: payments, error } = await getSupabase()
            .from("payment_requests")
            .select("*")
            .eq("status", "processing")
            .or("tx_hash.not.is.null,user_op_hash.not.is.null")
            .order("created_at", { ascending: true })
            .limit(50); // Process in batches

        if (error || !payments) {
            console.error("Error fetching payments:", error);
            return result;
        }

        console.log(`Processing ${payments.length} pending payments`);

        for (const payment of payments) {
            result.processed++;

            try {
                // Verify on-chain
                const onChainResult = await getPaymentOnChain(
                    payment.payment_id,
                    payment.chain_id
                );

                if (onChainResult?.exists) {
                    const newStatus = onChainResult.refunded ? "refunded" : "completed";

                    await updatePaymentRequest(payment.request_id, {
                        status: newStatus,
                    });

                    result.updated++;
                    console.log(`Payment ${payment.request_id} updated to ${newStatus}`);
                }
            } catch (err) {
                console.error(`Error processing payment ${payment.request_id}:`, err);
                result.errors++;
            }

            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Also check for expired pending payments
        const expiryThreshold = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago

        const { data: expiredPayments, error: expiredError } = await getSupabase()
            .from("payment_requests")
            .select("*")
            .eq("status", "pending")
            .lt("expires_at", expiryThreshold.toISOString())
            .limit(50);

        if (!expiredError && expiredPayments) {
            for (const payment of expiredPayments) {
                await updatePaymentRequest(payment.request_id, {
                    status: "expired",
                });
                console.log(`Payment ${payment.request_id} marked as expired`);
            }
        }

        return result;
    } catch (error) {
        console.error("Processing error:", error);
        result.errors++;
        return result;
    }
}
