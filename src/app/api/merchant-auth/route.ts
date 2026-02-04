import { NextRequest, NextResponse } from "next/server";
import { recoverMessageAddress } from "viem";
import {
    generateMerchantNonce,
    verifyMerchantNonce,
    createMerchantSession,
    validateMerchantSession,
    getMerchantBySession,
} from "@/lib/supabase";

// Message template for wallet signature
function getSignMessage(address: string, nonce: string): string {
    return `GhstPay 店舗認証

ウォレットアドレス: ${address}
認証コード: ${nonce}
タイムスタンプ: ${new Date().toISOString().split('T')[0]}

この署名はGhstPayの店舗機能へのアクセスを許可します。
署名は24時間有効です。`;
}

// GET: Request auth nonce or validate session
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const address = searchParams.get("address");
        const sessionToken = searchParams.get("session");

        // Validate existing session
        if (sessionToken) {
            const validation = await validateMerchantSession(sessionToken);

            if (!validation.valid) {
                return NextResponse.json(
                    { valid: false, error: "Session expired or invalid" },
                    { status: 401 }
                );
            }

            const merchant = await getMerchantBySession(sessionToken);

            return NextResponse.json({
                valid: true,
                merchant: merchant ? {
                    address: merchant.address,
                    name: merchant.name,
                    icon: merchant.icon,
                    chainId: merchant.chain_id,
                    isRegisteredOnChain: merchant.is_registered_onchain,
                } : null,
            });
        }

        // Generate new nonce for address
        if (!address) {
            return NextResponse.json(
                { error: "Missing address parameter" },
                { status: 400 }
            );
        }

        // Validate address format
        if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
            return NextResponse.json(
                { error: "Invalid wallet address format" },
                { status: 400 }
            );
        }

        const normalizedAddress = address.toLowerCase();
        const nonce = await generateMerchantNonce(normalizedAddress);
        const message = getSignMessage(normalizedAddress, nonce);

        return NextResponse.json({
            nonce,
            message,
            expiresIn: 300, // 5 minutes
        });
    } catch (error) {
        console.error("Error in merchant auth GET:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// POST: Verify signature and create session
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { address, nonce, signature } = body;

        // Validation
        if (!address || !nonce || !signature) {
            return NextResponse.json(
                { error: "Missing required fields: address, nonce, signature" },
                { status: 400 }
            );
        }

        // Validate address format
        if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
            return NextResponse.json(
                { error: "Invalid wallet address format" },
                { status: 400 }
            );
        }

        const normalizedAddress = address.toLowerCase();

        // Verify nonce is valid and not expired
        const nonceValid = await verifyMerchantNonce(normalizedAddress, nonce);
        if (!nonceValid) {
            return NextResponse.json(
                { error: "Invalid or expired nonce. Please request a new one." },
                { status: 401 }
            );
        }

        // Verify signature
        const message = getSignMessage(normalizedAddress, nonce);

        try {
            const recoveredAddress = await recoverMessageAddress({
                message,
                signature: signature as `0x${string}`,
            });

            if (recoveredAddress.toLowerCase() !== normalizedAddress) {
                return NextResponse.json(
                    { error: "Signature verification failed: address mismatch" },
                    { status: 401 }
                );
            }
        } catch (err) {
            console.error("Signature verification error:", err);
            return NextResponse.json(
                { error: "Invalid signature format" },
                { status: 401 }
            );
        }

        // Create session
        const sessionToken = await createMerchantSession(normalizedAddress);

        // Get merchant info
        const merchant = await getMerchantBySession(sessionToken);

        return NextResponse.json({
            success: true,
            sessionToken,
            expiresIn: 86400, // 24 hours
            merchant: merchant ? {
                address: merchant.address,
                name: merchant.name,
                icon: merchant.icon,
                chainId: merchant.chain_id,
                isRegisteredOnChain: merchant.is_registered_onchain,
            } : null,
        });
    } catch (error) {
        console.error("Error in merchant auth POST:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// DELETE: Logout / invalidate session
export async function DELETE(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const sessionToken = searchParams.get("session");

        if (!sessionToken) {
            return NextResponse.json(
                { error: "Missing session token" },
                { status: 400 }
            );
        }

        const merchant = await getMerchantBySession(sessionToken);

        if (merchant) {
            // Clear session (using raw update since we need to set null)
            const { getSupabase } = await import("@/lib/supabase");
            await getSupabase()
                .from("merchants")
                .update({
                    session_token: null,
                    session_expires_at: null
                })
                .eq("session_token", sessionToken);
        }

        return NextResponse.json({
            success: true,
            message: "Session invalidated",
        });
    } catch (error) {
        console.error("Error in merchant auth DELETE:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}
