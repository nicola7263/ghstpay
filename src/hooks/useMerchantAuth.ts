"use client";

import { useState, useCallback, useEffect } from "react";
import { useSignEvmMessage, useEvmAccounts, useIsSignedIn, useEvmAddress } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";

const MERCHANT_SESSION_COOKIE = "ghstpay_merchant_session";
const LEGACY_MERCHANT_SESSION_COOKIE = "ghst_merchant_session";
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
    const { evmAccounts } = useEvmAccounts(); // EOA accounts (needed for signing)
    const { signEvmMessage } = useSignEvmMessage();
    const { isSignedIn } = useIsSignedIn();

    const [isSigning, setIsSigning] = useState(false);

    const [state, setState] = useState<MerchantAuthState>({
        isAuthenticated: false,
        isLoading: true,
        merchant: null,
        error: null,
    });

    // Get the first EOA (required for signEvmMessage)
    const eoaAccount = evmAccounts?.[0];
    const eoaAddress = eoaAccount?.address;

    // Is accounts still loading? (null = loading, array = loaded)
    const isAccountsLoading = evmAccounts === null;

    // Is the wallet ready? (need EOA for signing)
    const isWalletReady = isSignedIn && !!eoaAddress;

    // Check existing session on mount
    useEffect(() => {
        const checkSession = async () => {
            // Wait for accounts to finish loading
            if (isAccountsLoading) return;

            const legacyToken = Cookies.get(LEGACY_MERCHANT_SESSION_COOKIE);
            const sessionToken = Cookies.get(MERCHANT_SESSION_COOKIE) || legacyToken;

            if (legacyToken && !Cookies.get(MERCHANT_SESSION_COOKIE)) {
                Cookies.set(MERCHANT_SESSION_COOKIE, legacyToken, {
                    expires: SESSION_EXPIRY_DAYS,
                    secure: process.env.NODE_ENV === "production",
                    sameSite: "strict",
                });
                Cookies.remove(LEGACY_MERCHANT_SESSION_COOKIE);
            }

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
    }, [isAccountsLoading]);

    // Full authentication flow (all steps combined)
    const authenticate = useCallback(async (): Promise<boolean> => {
        // Check if wallet is ready
        if (!isSignedIn) {
            setState(prev => ({ ...prev, error: "ログインしてください" }));
            return false;
        }

        if (!eoaAddress) {
            setState(prev => ({ ...prev, error: "ウォレットの準備中です。しばらくお待ちください。" }));
            return false;
        }

        setState(prev => ({ ...prev, isLoading: true, error: null }));

        try {
            // Step 1: Request nonce from server (use EOA address for signing)
            const requestNonce = async () => {
                const nonceRes = await fetch(`/api/merchant-auth?address=${eoaAddress}`);
                const nonceData = await nonceRes.json();

                if (!nonceRes.ok) {
                    throw new Error(nonceData.error || "認証リクエストに失敗しました");
                }

                if (!nonceData.message) {
                    throw new Error("署名メッセージの取得に失敗しました");
                }

                return nonceData as { nonce: string; message: string };
            };

            for (let attempt = 0; attempt < 2; attempt += 1) {
                const { nonce, message } = await requestNonce();

                setIsSigning(true);
                let signature: string;

                try {
                    const result = await signEvmMessage({
                        evmAccount: eoaAddress as `0x${string}`,
                        message,
                    });

                    if (!result?.signature) {
                        setState(prev => ({ ...prev, isLoading: false, error: "署名がキャンセルされました" }));
                        return false;
                    }
                    signature = result.signature;
                } catch (err) {
                    console.error("Sign error:", err);
                    setState(prev => ({ ...prev, isLoading: false, error: "署名に失敗しました。もう一度お試しください。" }));
                    return false;
                } finally {
                    setIsSigning(false);
                }

                const verifyRes = await fetch("/api/merchant-auth", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        address: eoaAddress,
                        nonce,
                        signature,
                    }),
                });

                const verifyData = await verifyRes.json();

                if (verifyRes.ok) {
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
                }

                if (verifyRes.status === 401 && verifyData?.error?.includes("Invalid or expired nonce") && attempt === 0) {
                    continue;
                }

                setState(prev => ({
                    ...prev,
                    isLoading: false,
                    error: verifyData.error || "認証に失敗しました",
                }));
                return false;
            }

            setState(prev => ({
                ...prev,
                isLoading: false,
                error: "認証に失敗しました",
            }));
            return false;
        } catch (err) {
            console.error("Authentication error:", err);
            setState(prev => ({
                ...prev,
                isLoading: false,
                error: "認証に失敗しました"
            }));
            return false;
        }
    }, [eoaAddress, signEvmMessage, isSignedIn]);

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
        Cookies.remove(LEGACY_MERCHANT_SESSION_COOKIE);

        setState({
            isAuthenticated: false,
            isLoading: false,
            merchant: null,
            error: null,
        });
    }, []);

    // Get current session token
    const getSessionToken = useCallback((): string | null => {
        return Cookies.get(MERCHANT_SESSION_COOKIE) || Cookies.get(LEGACY_MERCHANT_SESSION_COOKIE) || null;
    }, []);

    return {
        ...state,
        isSigning,
        isWalletReady,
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
