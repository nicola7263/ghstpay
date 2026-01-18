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

    // Full authentication flow (all steps combined)
    const authenticate = useCallback(async (): Promise<boolean> => {
        if (!evmAddress || !smartAccount) {
            setState(prev => ({ ...prev, error: "ウォレットが接続されていません" }));
            return false;
        }

        setState(prev => ({ ...prev, isLoading: true, error: null }));

        try {
            // Step 1: Request nonce from server
            const nonceRes = await fetch(`/api/merchant-auth?address=${evmAddress}`);
            const nonceData = await nonceRes.json();

            if (!nonceRes.ok) {
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: nonceData.error || "認証リクエストに失敗しました"
                }));
                return false;
            }

            const { nonce, message } = nonceData;

            if (!message) {
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: "署名メッセージの取得に失敗しました"
                }));
                return false;
            }

            // Step 2: Sign the message
            setIsSigning(true);
            let signature: string;

            try {
                const result = await signEvmMessage({
                    evmAccount: smartAccount.address as `0x${string}`,
                    message,
                });

                if (!result?.signature) {
                    setState(prev => ({ ...prev, isLoading: false, error: "署名がキャンセルされました" }));
                    return false;
                }
                signature = result.signature;
            } catch (err) {
                console.error("Sign error:", err);
                setState(prev => ({ ...prev, isLoading: false, error: "署名がキャンセルされました" }));
                return false;
            } finally {
                setIsSigning(false);
            }

            // Step 3: Verify signature and create session
            const verifyRes = await fetch("/api/merchant-auth", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    address: evmAddress,
                    nonce,
                    signature,
                }),
            });

            const verifyData = await verifyRes.json();

            if (!verifyRes.ok) {
                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: verifyData.error || "認証に失敗しました"
                }));
                return false;
            }

            // Store session token in cookie
            Cookies.set(MERCHANT_SESSION_COOKIE, verifyData.sessionToken, {
                expires: SESSION_EXPIRY_DAYS,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict",
            });

            setState({
                isAuthenticated: true,
                isLoading: false,
                merchant: verifyData.merchant,
                error: null,
            });

            return true;
        } catch (err) {
            console.error("Authentication error:", err);
            setState(prev => ({
                ...prev,
                isLoading: false,
                error: "認証に失敗しました"
            }));
            return false;
        }
    }, [evmAddress, smartAccount, signEvmMessage]);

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
