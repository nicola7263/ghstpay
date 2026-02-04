"use client";

import Link from "next/link";
import { useState, useEffect, useCallback } from "react";
import { useMerchantAuth } from "@/hooks/useMerchantAuth";
import { useEvmAddress, useIsInitialized, useIsSignedIn } from "@coinbase/cdp-hooks";
import { subscribeToPaymentUpdates, unsubscribe, PaymentRequestRow } from "@/lib/supabase";
import { RealtimeChannel } from "@supabase/supabase-js";
import { formatKAS, getMerchantRegistrationStatus, MerchantRegistrationStatus } from "@/lib/onchain";
import { CHAIN_IDS, NATIVE_TOKEN_SYMBOL } from "@/lib/constants";
import { DesktopSidebar } from "@/components/DesktopSidebar";

export default function MerchantDashboard() {
    const { isInitialized } = useIsInitialized();
    const { isSignedIn } = useIsSignedIn();
    const { evmAddress } = useEvmAddress();
    const {
        isAuthenticated,
        isLoading: authLoading,
        merchant,
        isSigning,
        isWalletReady,
        authenticate,
        logout,
        error: authError,
    } = useMerchantAuth();

    const [todaySales, setTodaySales] = useState(0);
    const [transactions, setTransactions] = useState<{
        id: string;
        amount: number;
        time: string;
        status: string;
    }[]>([]);
    const [realtimeChannel, setRealtimeChannel] = useState<RealtimeChannel | null>(null);
    const [notification, setNotification] = useState<string | null>(null);

    // Registration status
    const [registrationStatus, setRegistrationStatus] = useState<MerchantRegistrationStatus | null>(null);
    const [isCheckingRegistration, setIsCheckingRegistration] = useState(true);

    // Check merchant registration status
    const checkRegistrationStatus = useCallback(async () => {
        if (!evmAddress) return;

        setIsCheckingRegistration(true);
        try {
            const status = await getMerchantRegistrationStatus(evmAddress);
            setRegistrationStatus(status);
        } catch (err) {
            console.error("Error checking registration:", err);
        } finally {
            setIsCheckingRegistration(false);
        }
    }, [evmAddress]);

    useEffect(() => {
        if (isAuthenticated && evmAddress) {
            checkRegistrationStatus();
        }
    }, [isAuthenticated, evmAddress, checkRegistrationStatus]);

    // Setup realtime subscription for payment updates
    useEffect(() => {
            if (isAuthenticated && evmAddress && registrationStatus?.isFullyRegistered) {
            const channel = subscribeToPaymentUpdates(evmAddress, (payload: PaymentRequestRow) => {
                console.log("New payment update:", payload);

                if (payload.status === "completed") {
                    // Show notification
                    setNotification(`${formatKAS(BigInt(payload.amount))} ${NATIVE_TOKEN_SYMBOL} 受け取りました！`);
                    setTimeout(() => setNotification(null), 5000);

                    // Add to transactions
                    setTransactions(prev => [{
                        id: payload.payment_id.slice(0, 16) + "...",
                        amount: Number(formatKAS(BigInt(payload.amount))),
                        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
                        status: "completed",
                    }, ...prev.slice(0, 9)]); // Keep last 10

                    // Update sales
                    setTodaySales(prev => prev + Number(formatKAS(BigInt(payload.amount))));
                }
            });

            setRealtimeChannel(channel);
        }

        return () => {
            if (realtimeChannel) {
                unsubscribe(realtimeChannel);
            }
        };
    }, [isAuthenticated, evmAddress, registrationStatus?.isFullyRegistered]);

    // Handle authentication
    const handleAuth = async () => {
        if (!isWalletReady) {
            return; // Button should be disabled anyway
        }
        await authenticate();
    };

    // Loading state (initial load)
    if (!isInitialized) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
            </div>
        );
    }

    // If not signed in, return null - AuthGuard will show login popup
    if (!isSignedIn) {
        return null;
    }

    // Not merchant-authenticated view - show auth prompt
    if (!isAuthenticated) {
        // Determine button state and text
        const isButtonDisabled = authLoading || isSigning || !isWalletReady;
        let buttonText = "ウォレットで認証";

        if (!isWalletReady) {
            buttonText = "ウォレット準備中...";
        } else if (isSigning) {
            buttonText = "署名中...";
        } else if (authLoading) {
            buttonText = "認証中...";
        }

        return (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#E6E8F0]">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">店舗認証</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6">
                    <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mb-6 shadow-lg">
                        <svg className="w-10 h-10 text-[#98A2B3]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                    </div>

                    <h2 className="text-xl font-bold text-[#0F172A] mb-2">店舗機能の認証</h2>
                    <p className="text-[#6B7280] text-center mb-8 max-w-xs">
                        店舗モードにアクセスするには、ウォレットで署名して認証してください。
                    </p>

                    {authError && (
                        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl max-w-xs w-full">
                            <p className="text-sm text-red-600 text-center">{authError}</p>
                        </div>
                    )}

                    <button
                        onClick={handleAuth}
                        disabled={isButtonDisabled}
                            className="w-full max-w-xs py-4 ghst-btn-primary
                         disabled:opacity-50 disabled:cursor-not-allowed
                         active:scale-[0.98] transition-all"
                    >
                        {(isSigning || authLoading) ? (
                            <span className="flex items-center justify-center gap-2">
                                <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full" />
                                {buttonText}
                            </span>
                        ) : (
                            buttonText
                        )}
                    </button>

                    <p className="text-xs text-[#98A2B3] mt-4 text-center max-w-xs">
                        認証は24時間有効です。メールアドレスの登録は必要ありません。
                    </p>
                </div>
            </div>
        );
    }

    // Checking registration status
    if (isCheckingRegistration) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full mx-auto mb-4" />
                    <p className="text-[#6B7280]">店舗情報を確認中...</p>
                </div>
            </div>
        );
    }

    // Authenticated - show dashboard
    return (
        <div className="min-h-screen bg-[#F5F6FA]">
            {notification && (
                <div className="fixed top-4 left-4 right-4 z-50 animate-slide-down">
                    <div className="bg-[#12B76A] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="font-medium">{notification}</span>
                    </div>
                </div>
            )}

            {/* Mobile Layout */}
            <div className="lg:hidden">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/" className="p-2 -ml-2">
                        <svg
                            className="w-6 h-6 text-[#0F172A]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">ダッシュボード</h1>
                    <button
                        onClick={logout}
                        className="p-2 -mr-2 text-[#98A2B3] hover:text-[#0F172A]"
                        title="ログアウト"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                    </button>
                </header>

                {merchant && (
                    <div className="px-6 py-3">
                        <div className="ghst-card p-3 flex items-center gap-2">
                            <span className="text-lg">{merchant.icon || "🏪"}</span>
                            <span className="text-sm font-medium text-[#0F172A]">{merchant.name}</span>
                        </div>
                    </div>
                )}

                {registrationStatus && !registrationStatus.isFullyRegistered && (
                    <div className="mx-6 mt-4 p-4 bg-[#FEF9E8] border border-[#F5D27A] rounded-xl">
                        <div className="flex items-start gap-3">
                            <svg className="w-5 h-5 text-[#B54708] mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <div>
                                <p className="font-medium text-[#B54708]">店舗登録が未完了です</p>
                                <p className="text-sm text-[#B54708] mt-1">
                                    決済を受け付けるには、すべてのチェーンで登録を完了してください。
                                </p>
                                <div className="mt-2 flex gap-2 flex-wrap">
                                    {!registrationStatus[CHAIN_IDS.KASPLEX] && (
                                        <span className="text-xs bg-white text-[#B54708] px-2 py-1 rounded">
                                            Kasplex: 未登録
                                        </span>
                                    )}
                                    {!registrationStatus[CHAIN_IDS.IGRA] && (
                                        <span className="text-xs bg-white text-[#B54708] px-2 py-1 rounded">
                                            Igra: 未登録
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="px-6 py-6">
                    <div className="ghst-card-dark p-6">
                        <p className="text-sm text-white/70">本日の売上</p>
                        <p className="text-3xl font-bold mt-2 text-white">
                            {todaySales.toLocaleString()}
                            <span className="text-lg font-normal ml-1">{NATIVE_TOKEN_SYMBOL}</span>
                        </p>
                    </div>
                </div>

                <div className="px-6 pb-6">
                    {registrationStatus?.isFullyRegistered ? (
                        <Link
                            href="/merchant/register"
                            className="block w-full py-4 bg-[#0F172A] text-white text-center rounded-xl font-semibold text-lg"
                        >
                            運転モードを開始
                        </Link>
                    ) : (
                        <Link
                            href="/merchant/register"
                            className="block w-full py-4 ghst-btn-primary text-center font-semibold text-lg"
                        >
                            店舗登録を完了する
                        </Link>
                    )}
                </div>

                <div className="px-6 pb-10">
                    <h2 className="text-sm font-medium text-[#98A2B3] mb-3">リアルタイム取引</h2>
                    {transactions.length === 0 ? (
                        <div className="py-8 text-center">
                            <p className="text-[#6B7280]">まだ取引がありません</p>
                            <p className="text-sm text-[#98A2B3] mt-1">
                                決済が完了するとここに表示されます
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {transactions.map((tx, index) => (
                                <div
                                    key={`${tx.id}-${index}`}
                                    className="ghst-card flex items-center justify-between py-3 px-4"
                                >
                                    <div>
                                        <p className="text-xs text-[#98A2B3] font-mono">{tx.id}</p>
                                        <p className="text-xs text-[#98A2B3] mt-0.5">{tx.time}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-medium text-[#0F172A]">
                                            {tx.amount.toLocaleString()}
                                        </p>
                                        {tx.status === "refunded" && (
                                            <p className="text-xs text-[#F04438]">返金済み</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Desktop Layout */}
            <div className="hidden lg:grid lg:grid-cols-[240px_1fr_320px] lg:gap-6 lg:p-6">
                <DesktopSidebar active="merchant" />
                <main className="space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-xl font-semibold text-[#0F172A]">Merchant Dashboard</h1>
                            <p className="text-sm text-[#98A2B3]">店舗の売上とステータス</p>
                        </div>
                        <button onClick={logout} className="px-4 py-2 ghst-btn-ghost">ログアウト</button>
                    </div>

                    {merchant && (
                        <div className="ghst-card p-4 flex items-center gap-2">
                            <span className="text-lg">{merchant.icon || "🏪"}</span>
                            <span className="text-sm font-medium text-[#0F172A]">{merchant.name}</span>
                        </div>
                    )}

                    {registrationStatus && !registrationStatus.isFullyRegistered && (
                        <div className="ghst-card p-4 border border-[#F5D27A] bg-[#FEF9E8]">
                            <p className="font-medium text-[#B54708]">店舗登録が未完了です</p>
                            <p className="text-sm text-[#B54708] mt-1">
                                決済を受け付けるには、すべてのチェーンで登録を完了してください。
                            </p>
                        </div>
                    )}

                    <div className="ghst-card-dark p-6">
                        <p className="text-sm text-white/70">本日の売上</p>
                        <p className="text-3xl font-bold mt-2 text-white">
                            {todaySales.toLocaleString()}
                            <span className="text-lg font-normal ml-1">{NATIVE_TOKEN_SYMBOL}</span>
                        </p>
                    </div>

                    {registrationStatus?.isFullyRegistered ? (
                        <Link
                            href="/merchant/register"
                            className="inline-flex px-6 py-3 bg-[#0F172A] text-white rounded-xl font-semibold"
                        >
                            運転モードを開始
                        </Link>
                    ) : (
                        <Link
                            href="/merchant/register"
                            className="inline-flex px-6 py-3 ghst-btn-primary font-semibold"
                        >
                            店舗登録を完了する
                        </Link>
                    )}
                </main>

                <aside className="space-y-3">
                    <h2 className="text-sm font-semibold text-[#0F172A]">リアルタイム取引</h2>
                    {transactions.length === 0 ? (
                        <div className="ghst-card p-6 text-center text-[#98A2B3]">まだ取引がありません</div>
                    ) : (
                        <div className="space-y-2">
                            {transactions.map((tx, index) => (
                                <div key={`${tx.id}-${index}`} className="ghst-card p-4">
                                    <p className="text-xs text-[#98A2B3] font-mono">{tx.id}</p>
                                    <div className="mt-2 flex items-center justify-between">
                                        <span className="text-sm text-[#0F172A] font-semibold">{tx.amount.toLocaleString()}</span>
                                        <span className="text-xs text-[#98A2B3]">{tx.time}</span>
                                    </div>
                                    {tx.status === "refunded" && (
                                        <p className="text-xs text-[#F04438] mt-1">返金済み</p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </aside>
            </div>
        </div>
    );
}
