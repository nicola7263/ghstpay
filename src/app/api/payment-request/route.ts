import { NextRequest, NextResponse } from "next/server";
import { keccak256, encodePacked, recoverMessageAddress } from "viem";
import {
    createPaymentRequest,
    getPaymentRequest,
    updatePaymentRequest,
    validatePaymentToken,
    claimPaymentToken,
} from "@/lib/supabase";
import { getPaymentOnChain, getPaymentRequestOnChain } from "@/lib/onchain";
import { NATIVE_TOKEN_ADDRESS, FEE_CONFIG, QR_EXPIRY_MS } from "@/lib/constants";
import crypto from "crypto";

// Generate paymentId from requestId
function generatePaymentId(requestId: string): string {
    return keccak256(encodePacked(["string"], [requestId]));
}

// Calculate fee (0.2%, max 1000 KAS)
function calculateFee(amount: bigint): bigint {
    const fee = (amount * BigInt(FEE_CONFIG.RATE_BPS)) / BigInt(10000);
    return fee > FEE_CONFIG.MAX_FEE ? FEE_CONFIG.MAX_FEE : fee;
}

// POST: Create new payment request
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const {
            chainId,
            merchant,
            merchantName,
            merchantIcon,
            amount,
            requestId: incomingRequestId,
            paymentId: incomingPaymentId,
            expiresAt: incomingExpiresAt,
        } = body;

        // Validation
        if (!chainId || !merchant || !merchantName || !amount) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }

        // Validate amount
        let amountBigInt: bigint;
        try {
            amountBigInt = BigInt(amount);
            if (amountBigInt <= 0) throw new Error("Amount must be positive");
        } catch {
            return NextResponse.json(
                { error: "Invalid amount format" },
                { status: 400 }
            );
        }

        // Generate IDs (or accept from on-chain issuance)
        const requestId = incomingRequestId || `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
        const paymentId = incomingPaymentId || generatePaymentId(requestId);

        let fee = calculateFee(amountBigInt);
        let expiresAt = incomingExpiresAt ? new Date(incomingExpiresAt) : new Date(Date.now() + QR_EXPIRY_MS);

        // If on-chain request exists, validate and use its fee/expiry
        if (incomingPaymentId) {
            const onChainRequest = await getPaymentRequestOnChain(paymentId, chainId);

            if (!onChainRequest?.exists) {
                return NextResponse.json(
                    { error: "On-chain payment request not found" },
                    { status: 400 }
                );
            }

            if (onChainRequest.merchant?.toLowerCase() !== merchant.toLowerCase()) {
                return NextResponse.json(
                    { error: "On-chain merchant mismatch" },
                    { status: 400 }
                );
            }

            if (onChainRequest.amount && onChainRequest.amount !== amountBigInt) {
                return NextResponse.json(
                    { error: "On-chain amount mismatch" },
                    { status: 400 }
                );
            }

            if (onChainRequest.fee) {
                fee = onChainRequest.fee;
            }

            if (onChainRequest.expiresAt) {
                expiresAt = new Date(Number(onChainRequest.expiresAt) * 1000);
            }
        }

        // Generate one-time token (now stored in DB instead of memory)
        const token = crypto.randomBytes(32).toString("hex");

        // Save to Supabase (including token)
        const paymentRequest = await createPaymentRequest({
            request_id: requestId,
            payment_id: paymentId,
            chain_id: chainId,
            merchant_address: merchant,
            merchant_name: merchantName,
            merchant_icon: merchantIcon,
            amount: amount.toString(),
            fee: fee.toString(),
            token: NATIVE_TOKEN_ADDRESS,
            expires_at: expiresAt.toISOString(),
            status: "pending",
            payment_token: token, // Stored in DB now
            token_used_by: undefined,
        });

        return NextResponse.json({
            requestId,
            paymentId,
            chainId,
            merchant,
            merchantName,
            merchantIcon,
            amount: amount.toString(),
            fee: fee.toString(),
            expiresAt: expiresAt.getTime(),
            status: "pending",
            token, // For QR code
        });
    } catch (error) {
        console.error("Error creating payment request:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// GET: Get payment request by requestId
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const requestId = searchParams.get("id");
        const verify = searchParams.get("verify") === "true";

        if (!requestId) {
            return NextResponse.json(
                { error: "Missing requestId" },
                { status: 400 }
            );
        }

        const paymentRequest = await getPaymentRequest(requestId);

        if (!paymentRequest) {
            return NextResponse.json(
                { error: "Payment request not found" },
                { status: 404 }
            );
        }

        // Check expiry
        const expiresAt = new Date(paymentRequest.expires_at).getTime();
        if (paymentRequest.status === "pending" && Date.now() > expiresAt) {
            await updatePaymentRequest(requestId, { status: "expired" });
            paymentRequest.status = "expired";
        }

        // Verify on-chain if requested
        if (verify && (paymentRequest.status === "processing" || paymentRequest.status === "pending")) {
            const onChainResult = await getPaymentOnChain(
                paymentRequest.payment_id,
                paymentRequest.chain_id
            );

            if (onChainResult?.exists) {
                const newStatus = onChainResult.refunded ? "refunded" : "completed";
                await updatePaymentRequest(requestId, { status: newStatus });
                paymentRequest.status = newStatus;
            }
        }

        // Don't expose payment_token in response
        return NextResponse.json({
            requestId: paymentRequest.request_id,
            paymentId: paymentRequest.payment_id,
            chainId: paymentRequest.chain_id,
            merchant: paymentRequest.merchant_address,
            merchantName: paymentRequest.merchant_name,
            merchantIcon: paymentRequest.merchant_icon,
            amount: paymentRequest.amount,
            fee: paymentRequest.fee,
            expiresAt,
            status: paymentRequest.status,
            txHash: paymentRequest.tx_hash,
        });
    } catch (error) {
        console.error("Error fetching payment request:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// PATCH: Update payment request status
export async function PATCH(request: NextRequest) {
    try {
        const body = await request.json();
        const { requestId, token, walletAddress, walletSignature, txHash, userOpHash, chainId } = body;

        if (!requestId) {
            return NextResponse.json(
                { error: "Missing requestId" },
                { status: 400 }
            );
        }

        const paymentRequest = await getPaymentRequest(requestId);

        if (!paymentRequest) {
            return NextResponse.json(
                { error: "Payment request not found" },
                { status: 404 }
            );
        }

        // Step 1: Claim token (user opens QR code link)
        if (token && walletAddress && !walletSignature && !txHash && !userOpHash) {
            // Validate and claim token using DB-based validation
            const claimResult = await claimPaymentToken(requestId, token, walletAddress);

            if (!claimResult.success) {
                return NextResponse.json(
                    { error: claimResult.error },
                    { status: 401 }
                );
            }

            return NextResponse.json({
                message: "Token claimed successfully",
                requestId,
                paymentId: paymentRequest.payment_id,
                amount: paymentRequest.amount,
                fee: paymentRequest.fee,
                merchant: paymentRequest.merchant_address,
                chainId: paymentRequest.chain_id,
            });
        }

        // Step 2: Submit userOpHash (legacy AA flow)
        if (walletAddress && userOpHash && !txHash) {
            // Verify this wallet was the one that claimed the token
            if (paymentRequest.payer_address?.toLowerCase() !== walletAddress.toLowerCase()) {
                return NextResponse.json(
                    { error: "Wallet address mismatch" },
                    { status: 401 }
                );
            }

            // Update with userOpHash and optional chainId override
            const updates: { status: 'processing'; user_op_hash: string; chain_id?: number } = {
                status: "processing" as const,
                user_op_hash: userOpHash,
            };

            if (chainId) {
                updates.chain_id = chainId;
            }

            await updatePaymentRequest(requestId, updates);

            return NextResponse.json({
                message: "UserOperation submitted",
                status: "processing",
                userOpHash,
            });
        }

        // Step 3: Complete payment with txHash verification
        if (walletAddress && txHash) {
            // Verify this wallet was the one that claimed the token
            if (paymentRequest.payer_address?.toLowerCase() !== walletAddress.toLowerCase()) {
                return NextResponse.json(
                    { error: "Wallet address mismatch" },
                    { status: 401 }
                );
            }

            // Optionally verify signature if provided
            if (walletSignature) {
                const messageToSign = `Confirm GhstPay payment:
Request ID: ${requestId}
Transaction Hash: ${txHash}`;

                try {
                    const recoveredAddress = await recoverMessageAddress({
                        message: messageToSign,
                        signature: walletSignature as `0x${string}`,
                    });

                    if (recoveredAddress.toLowerCase() !== walletAddress.toLowerCase()) {
                        return NextResponse.json(
                            { error: "Invalid signature" },
                            { status: 401 }
                        );
                    }
                } catch {
                    return NextResponse.json(
                        { error: "Signature verification failed" },
                        { status: 401 }
                    );
                }
            }

            // Verify on-chain that payment actually happened
            const verifyChainId = chainId || paymentRequest.chain_id;
            const onChainResult = await getPaymentOnChain(
                paymentRequest.payment_id,
                verifyChainId
            );

            if (!onChainResult?.exists) {
                // Payment not yet on-chain, mark as processing with txHash
                await updatePaymentRequest(requestId, {
                    status: "processing",
                    tx_hash: txHash,
                });

                return NextResponse.json({
                    message: "Payment submitted, awaiting confirmation",
                    status: "processing",
                    txHash,
                });
            }

            // Verify amount is sufficient
            const requiredAmount = BigInt(paymentRequest.amount);
            if (onChainResult.amount && onChainResult.amount < requiredAmount) {
                await updatePaymentRequest(requestId, {
                    status: "failed",
                    tx_hash: txHash,
                });

                return NextResponse.json(
                    {
                        error: "Payment amount insufficient",
                        required: paymentRequest.amount,
                        received: onChainResult.amount.toString(),
                    },
                    { status: 400 }
                );
            }

            // Payment verified
            const finalStatus = onChainResult.refunded ? "refunded" : "completed";
            await updatePaymentRequest(requestId, {
                status: finalStatus,
                tx_hash: txHash,
            });

            return NextResponse.json({
                message: "Payment verified successfully",
                status: finalStatus,
                txHash,
            });
        }

        return NextResponse.json(
            { error: "Invalid request" },
            { status: 400 }
        );
    } catch (error) {
        console.error("Error updating payment request:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}
