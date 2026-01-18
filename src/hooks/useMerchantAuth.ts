"use client";

import { useState, useCallback, useEffect } from "react";
import { useEvmAddress, useSignEvmMessage, useEvmSmartAccounts } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";

const MERCHANT_SESSION_COOKIE = "jpyc_merchant_session";
const SESSION_EXPIRY_DAYS = 1; // 24 hours

export interface MerchantInfo {
    address: string;
    name: string;
    icon?: string;
    chainId: number;
    isRegisteredOnChain: boolean;
}

export interface MerchantAuthState {
    isAuthenticated: boolean;
    isLoading: boolean;
    merchant: MerchantInfo | null;
    error: string | null;
}

export function useMerchantAuth() {
    const { evmAddress } = useEvmAddress();
    const { evmSmartAccounts } = useEvmSmartAccounts();
    const { signEvmMessage } = useSignEvmMessage();

    const [isSigning, setIsSigning] = useState(false);

    const [state, setState] = useState<MerchantAuthState>({
        isAuthenticated: false,
        isLoading: true,
        merchant: null,
        error: null,
    });

    const [pendingNonce, setPendingNonce] = useState<string | null>(null);
    const [pendingMessage, setPendingMessage] = useState<string | null>(null);

    // Get the first smart account
    const smartAccount = evmSmartAccounts?.[0];

    // Check existing session on mount
    useEffect(() => {
        const checkSession = async () => {
            const sessionToken = Cookies.get(MERCHANT_SESSION_COOKIE);

            if (!sessionToken) {
                setState(prev => ({ ...prev, isLoading: false }));
                return;
            }

            try {
                const res = await fetch(`/api/merchant-auth?session=${sessionToken}`);
                const data = await res.json();

                if (data.valid && data.merchant) {
                    setState({
                        isAuthenticated: true,
                        isLoading: false,
                        merchant: data.merchant,
                        error: null,
                    });
                } else {
                    // Session invalid, clear cookie
                    Cookies.remove(MERCHANT_SESSION_COOKIE);
                    setState({
                        isAuthenticated: false,
                        isLoading: false,
                        merchant: null,
                        error: null,
                    });
                }
            } catch (err) {
                console.error("Session check error:", err);
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: "セッション確認に失敗しました",
                }));
            }
        };

        checkSession();
    }, []);

    // Request authentication (Step 1: Get nonce)
    const requestAuth = useCallback(async (): Promise<boolean> => {
        if (!evmAddress) {
            setState(prev => ({ ...prev, error: "ウォレットが接続されていません" }));
            return false;
        }

        setState(prev => ({ ...prev, isLoading: true, error: null }));

        try {
            // Get nonce from server
            const res = await fetch(`/api/merchant-auth?address=${evmAddress}`);
            const data = await res.json();

            if (!res.ok) {
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: data.error || "認証リクエストに失敗しました"
                }));
                return false;
            }

            // Store nonce and message for signing
            setPendingNonce(data.nonce);
            setPendingMessage(data.message);

            setState(prev => ({ ...prev, isLoading: false }));
            return true;
        } catch (err) {
            setState(prev => ({
                ...prev,
                isLoading: false,
                error: "認証リクエストに失敗しました"
            }));
            return false;
        }
    }, [evmAddress]);

    // Sign message (Step 2)
    const signAuthMessage = useCallback(async (): Promise<string | null> => {
        if (!pendingMessage || !smartAccount) {
            setState(prev => ({ ...prev, error: "署名するメッセージがありません" }));
            return null;
        }

        setIsSigning(true);
        try {
            const result = await signEvmMessage({
                evmAccount: smartAccount.address as `0x${string}`,
                message: pendingMessage
            });

            if (result?.signature) {
                return result.signature;
            }

            return null;
        } catch (err) {
            setState(prev => ({ ...prev, error: "署名がキャンセルされました" }));
            return null;
        } finally {
            setIsSigning(false);
        }
    }, [pendingMessage, signEvmMessage, smartAccount]);

    // Verify signature and create session (Step 3)
    const verifySignature = useCallback(async (signature: string): Promise<boolean> => {
        if (!evmAddress || !pendingNonce) {
            setState(prev => ({ ...prev, error: "認証情報が不足しています" }));
            return false;
        }

        setState(prev => ({ ...prev, isLoading: true, error: null }));

        try {
            const res = await fetch("/api/merchant-auth", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    address: evmAddress,
                    nonce: pendingNonce,
                    signature,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: data.error || "認証に失敗しました"
                }));
                return false;
            }

            // Store session token in cookie
            Cookies.set(MERCHANT_SESSION_COOKIE, data.sessionToken, {
                expires: SESSION_EXPIRY_DAYS,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict",
            });

            // Clear pending state
            setPendingNonce(null);
            setPendingMessage(null);

            setState({
                isAuthenticated: true,
                isLoading: false,
                merchant: data.merchant,
                error: null,
            });

            return true;
        } catch (err) {
            setState(prev => ({
                ...prev,
                isLoading: false,
                error: "認証に失敗しました"
            }));
            return false;
        }
    }, [evmAddress, pendingNonce]);

    // Full authentication flow (combines all steps)
    const authenticate = useCallback(async (): Promise<boolean> => {
        // Step 1: Request nonce
        const nonceRequested = await requestAuth();
        if (!nonceRequested) return false;

        // Step 2: Sign message
        const signature = await signAuthMessage();
        if (!signature) return false;

        // Step 3: Verify and create session
        return verifySignature(signature);
    }, [requestAuth, signAuthMessage, verifySignature]);

    // Logout
    const logout = useCallback(async () => {
        const sessionToken = Cookies.get(MERCHANT_SESSION_COOKIE);

        if (sessionToken) {
            try {
                await fetch(`/api/merchant-auth?session=${sessionToken}`, {
                    method: "DELETE",
                });
            } catch (err) {
                console.error("Logout error:", err);
            }
        }

        Cookies.remove(MERCHANT_SESSION_COOKIE);

        setState({
            isAuthenticated: false,
            isLoading: false,
            merchant: null,
            error: null,
        });
    }, []);

    // Get current session token
    const getSessionToken = useCallback((): string | null => {
        return Cookies.get(MERCHANT_SESSION_COOKIE) || null;
    }, []);

    return {
        ...state,
        isSigning,
        pendingMessage,
        requestAuth,
        signAuthMessage,
        verifySignature,
        authenticate,
        logout,
        getSessionToken,
    };
}

// Hook for checking merchant auth requirement
export function useMerchantAuthRequired() {
    const auth = useMerchantAuth();
    const { evmAddress } = useEvmAddress();

    // Check if current user needs auth
    const needsAuth = !auth.isLoading && !auth.isAuthenticated && !!evmAddress;

    return {
        ...auth,
        needsAuth,
    };
}
