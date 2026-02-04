import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import crypto from 'crypto';
import { CHAIN_IDS } from "./constants";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let supabaseClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
    if (!supabaseClient) {
        if (!supabaseUrl || !supabaseAnonKey) {
            throw new Error(
                "[GhstPay] Supabase configuration missing. " +
                "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env"
            );
        }
        supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
    }
    return supabaseClient;
}

// Types for database tables
export interface PaymentRequestRow {
    id: string;
    request_id: string;
    payment_id: string;
    chain_id: number;
    merchant_address: string;
    merchant_name: string;
    merchant_icon?: string;
    amount: string;
    fee: string;
    token: string;
    expires_at: string;
    status: 'pending' | 'processing' | 'completed' | 'expired' | 'refunded' | 'failed';
    payer_address?: string;
    tx_hash?: string;
    user_op_hash?: string;
    // Token fields (moved from in-memory)
    payment_token?: string;
    token_used_by?: string;
    created_at: string;
    updated_at: string;
}

export interface MerchantRow {
    id: string;
    address: string;
    name: string;
    icon?: string | null;
    is_registered_onchain: boolean;
    chain_id: number;
    // Auth fields
    auth_nonce?: string | null;
    auth_nonce_expires_at?: string | null;
    last_signed_at?: string | null;
    session_token?: string | null;
    session_expires_at?: string | null;
    created_at: string;
    updated_at: string;
}

// ========================================
// Payment Request Functions
// ========================================

export async function createPaymentRequest(
    data: Omit<PaymentRequestRow, 'id' | 'created_at' | 'updated_at'>
) {
    const { data: result, error } = await getSupabase()
        .from('payment_requests')
        .insert(data)
        .select()
        .single();

    if (error) throw error;
    return result as PaymentRequestRow;
}

export async function getPaymentRequest(requestId: string) {
    const { data, error } = await getSupabase()
        .from('payment_requests')
        .select('*')
        .eq('request_id', requestId)
        .single();

    if (error) return null;
    return data as PaymentRequestRow;
}

export async function updatePaymentRequest(
    requestId: string,
    updates: Partial<Pick<PaymentRequestRow,
        'status' | 'payer_address' | 'tx_hash' | 'user_op_hash' | 'token_used_by' | 'chain_id'
    >>
) {
    const { data, error } = await getSupabase()
        .from('payment_requests')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('request_id', requestId)
        .select()
        .single();

    if (error) throw error;
    return data as PaymentRequestRow;
}

// ========================================
// Payment Token Functions (moved from in-memory)
// ========================================

export async function validatePaymentToken(
    requestId: string,
    token: string
): Promise<{ valid: boolean; usedBy: string | null; expired: boolean }> {
    const request = await getPaymentRequest(requestId);

    if (!request) {
        return { valid: false, usedBy: null, expired: false };
    }

    // Check if token matches
    if (request.payment_token !== token) {
        return { valid: false, usedBy: null, expired: false };
    }

    // Check if expired
    const expiresAt = new Date(request.expires_at).getTime();
    if (Date.now() > expiresAt) {
        return { valid: false, usedBy: request.token_used_by || null, expired: true };
    }

    return {
        valid: true,
        usedBy: request.token_used_by || null,
        expired: false
    };
}

export async function claimPaymentToken(
    requestId: string,
    token: string,
    walletAddress: string
): Promise<{ success: boolean; error?: string }> {
    const validation = await validatePaymentToken(requestId, token);

    if (!validation.valid) {
        if (validation.expired) {
            return { success: false, error: 'Token expired' };
        }
        return { success: false, error: 'Invalid token' };
    }

    // Allow same user to reuse
    if (validation.usedBy && validation.usedBy.toLowerCase() !== walletAddress.toLowerCase()) {
        return { success: false, error: 'Token already used by another wallet' };
    }

    // Mark as used
    await updatePaymentRequest(requestId, {
        token_used_by: walletAddress,
        status: 'processing',
        payer_address: walletAddress,
    });

    return { success: true };
}

// ========================================
// Merchant Functions
// ========================================

export async function getMerchant(address: string) {
    const { data, error } = await getSupabase()
        .from('merchants')
        .select('*')
        .eq('address', address.toLowerCase())
        .single();

    if (error) return null;
    return data as MerchantRow;
}

export async function createMerchant(
    data: Omit<MerchantRow, 'id' | 'created_at' | 'updated_at' | 'auth_nonce' | 'auth_nonce_expires_at' | 'last_signed_at' | 'session_token' | 'session_expires_at'>
) {
    const { data: result, error } = await getSupabase()
        .from('merchants')
        .insert({ ...data, address: data.address.toLowerCase() })
        .select()
        .single();

    if (error) throw error;
    return result as MerchantRow;
}

export async function updateMerchant(
    address: string,
    updates: Partial<Pick<MerchantRow,
        'name' | 'icon' | 'is_registered_onchain' | 'auth_nonce' | 'auth_nonce_expires_at' |
        'last_signed_at' | 'session_token' | 'session_expires_at'
    >>
) {
    const { data, error } = await getSupabase()
        .from('merchants')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('address', address.toLowerCase())
        .select()
        .single();

    if (error) throw error;
    return data as MerchantRow;
}

// ========================================
// Merchant Wallet Signature Auth
// ========================================

const NONCE_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const SESSION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

export async function generateMerchantNonce(address: string): Promise<string> {
    const normalizedAddress = address.toLowerCase();
    const nonce = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + NONCE_EXPIRY_MS).toISOString();

    // Check if merchant exists
    const existing = await getMerchant(normalizedAddress);

    if (existing) {
        await updateMerchant(normalizedAddress, {
            auth_nonce: nonce,
            auth_nonce_expires_at: expiresAt,
        });
    } else {
        const { error } = await getSupabase()
            .from('merchants')
            .insert({
                address: normalizedAddress,
                name: 'Pending Registration',
                chain_id: CHAIN_IDS.KASPLEX,
                auth_nonce: nonce,
                auth_nonce_expires_at: expiresAt,
            });

        if (error) {
            if (error.code === '23505') {
                await updateMerchant(normalizedAddress, {
                    auth_nonce: nonce,
                    auth_nonce_expires_at: expiresAt,
                });
            } else {
                throw error;
            }
        }
    }

    return nonce;
}

export async function verifyMerchantNonce(address: string, nonce: string): Promise<boolean> {
    const merchant = await getMerchant(address.toLowerCase());

    if (!merchant || !merchant.auth_nonce || !merchant.auth_nonce_expires_at) {
        return false;
    }

    // Check nonce match
    if (merchant.auth_nonce !== nonce) {
        return false;
    }

    // Check expiry
    if (Date.now() > new Date(merchant.auth_nonce_expires_at).getTime()) {
        return false;
    }

    return true;
}

export async function createMerchantSession(address: string): Promise<string> {
    const normalizedAddress = address.toLowerCase();
    const sessionToken = crypto.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_EXPIRY_MS).toISOString();

    await updateMerchant(normalizedAddress, {
        session_token: sessionToken,
        session_expires_at: expiresAt,
        last_signed_at: new Date().toISOString(),
        // Clear used nonce
        auth_nonce: null,
        auth_nonce_expires_at: null,
    });

    return sessionToken;
}

export async function validateMerchantSession(
    sessionToken: string
): Promise<{ valid: boolean; address?: string }> {
    const { data, error } = await getSupabase()
        .from('merchants')
        .select('address, session_expires_at')
        .eq('session_token', sessionToken)
        .single();

    if (error || !data) {
        return { valid: false };
    }

    // Check expiry
    if (Date.now() > new Date(data.session_expires_at).getTime()) {
        return { valid: false };
    }

    return { valid: true, address: data.address };
}

export async function getMerchantBySession(sessionToken: string): Promise<MerchantRow | null> {
    const { data, error } = await getSupabase()
        .from('merchants')
        .select('*')
        .eq('session_token', sessionToken)
        .single();

    if (error || !data) return null;

    // Check expiry
    if (data.session_expires_at && Date.now() > new Date(data.session_expires_at).getTime()) {
        return null;
    }

    return data as MerchantRow;
}

// ========================================
// Realtime Subscriptions
// ========================================

export function subscribeToPaymentUpdates(
    merchantAddress: string,
    onUpdate: (payload: PaymentRequestRow) => void
): RealtimeChannel {
    return getSupabase()
        .channel(`payment_updates_${merchantAddress}`)
        .on(
            'postgres_changes',
            {
                event: 'UPDATE',
                schema: 'public',
                table: 'payment_requests',
                filter: `merchant_address=eq.${merchantAddress.toLowerCase()}`,
            },
            (payload) => {
                onUpdate(payload.new as PaymentRequestRow);
            }
        )
        .subscribe();
}

export function subscribeToPaymentRequest(
    requestId: string,
    onUpdate: (payload: PaymentRequestRow) => void
): RealtimeChannel {
    return getSupabase()
        .channel(`payment_request_${requestId}`)
        .on(
            'postgres_changes',
            {
                event: 'UPDATE',
                schema: 'public',
                table: 'payment_requests',
                filter: `request_id=eq.${requestId}`,
            },
            (payload) => {
                onUpdate(payload.new as PaymentRequestRow);
            }
        )
        .subscribe();
}

export function unsubscribe(channel: RealtimeChannel) {
    getSupabase().removeChannel(channel);
}
