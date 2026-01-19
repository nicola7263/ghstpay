import { NextRequest, NextResponse } from "next/server";
import { getMerchant, createMerchant, updateMerchant } from "@/lib/supabase";
import { isMerchantRegisteredOnChain } from "@/lib/onchain";

// POST: Register new merchant
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { address, name, icon, chainId } = body;

        // Validation
        if (!address || !name || !chainId) {
            return NextResponse.json(
                { error: "Missing required fields: address, name, chainId" },
                { status: 400 }
            );
        }

        // Check if already exists in DB
        const existing = await getMerchant(address);
        if (existing) {
            return NextResponse.json(
                { error: "Merchant already registered", merchant: existing },
                { status: 409 }
            );
        }

        // Check on-chain registration status
        const isRegisteredOnChain = await isMerchantRegisteredOnChain(address, chainId);

        // Create merchant in DB
        const merchant = await createMerchant({
            address,
            name,
            icon,
            chain_id: chainId,
            is_registered_onchain: isRegisteredOnChain,
        });

        return NextResponse.json({
            message: "Merchant registered successfully",
            merchant: {
                address: merchant.address,
                name: merchant.name,
                icon: merchant.icon,
                chainId: merchant.chain_id,
                isRegisteredOnChain: merchant.is_registered_onchain,
            },
        });
    } catch (error) {
        console.error("Error registering merchant:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// GET: Get merchant info
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const address = searchParams.get("address");
        const checkOnChain = searchParams.get("checkOnChain") === "true";
        const chainId = searchParams.get("chainId");

        if (!address) {
            return NextResponse.json(
                { error: "Missing address parameter" },
                { status: 400 }
            );
        }

        const merchant = await getMerchant(address);

        if (!merchant) {
            // Check if registered on-chain even if not in DB
            if (checkOnChain && chainId) {
                const isRegisteredOnChain = await isMerchantRegisteredOnChain(address, parseInt(chainId));
                return NextResponse.json({
                    exists: false,
                    isRegisteredOnChain,
                });
            }

            return NextResponse.json(
                { error: "Merchant not found" },
                { status: 404 }
            );
        }

        // Optionally verify on-chain status
        let isRegisteredOnChain = merchant.is_registered_onchain;
        if (checkOnChain) {
            isRegisteredOnChain = await isMerchantRegisteredOnChain(address, merchant.chain_id);

            // Update DB if status changed
            if (isRegisteredOnChain !== merchant.is_registered_onchain) {
                await updateMerchant(address, { is_registered_onchain: isRegisteredOnChain });
            }
        }

        return NextResponse.json({
            exists: true,
            merchant: {
                address: merchant.address,
                name: merchant.name,
                icon: merchant.icon,
                chainId: merchant.chain_id,
                isRegisteredOnChain,
            },
        });
    } catch (error) {
        console.error("Error fetching merchant:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

// PATCH: Update merchant info (e.g., after on-chain registration)
export async function PATCH(request: NextRequest) {
    try {
        const body = await request.json();
        const { address, name, icon, isRegisteredOnChain } = body;

        if (!address) {
            return NextResponse.json(
                { error: "Missing address" },
                { status: 400 }
            );
        }

        const updates: { name?: string; icon?: string; is_registered_onchain?: boolean } = {};
        if (name !== undefined) updates.name = name;
        if (icon !== undefined) updates.icon = icon;
        if (isRegisteredOnChain !== undefined) updates.is_registered_onchain = isRegisteredOnChain;

        const merchant = await updateMerchant(address, updates);

        return NextResponse.json({
            message: "Merchant updated successfully",
            merchant: {
                address: merchant.address,
                name: merchant.name,
                icon: merchant.icon,
                chainId: merchant.chain_id,
                isRegisteredOnChain: merchant.is_registered_onchain,
            },
        });
    } catch (error) {
        console.error("Error updating merchant:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}
