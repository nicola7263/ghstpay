"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useMerchantAuth } from "@/hooks/useMerchantAuth";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import { subscribeToPaymentUpdates, unsubscribe, PaymentRequestRow } from "@/lib/supabase";
import { RealtimeChannel } from "@supabase/supabase-js";
import { formatJPYC } from "@/lib/onchain";

export default function MerchantDashboard() {
    const { isInitialized } = useIsInitialized();
    const { evmAddress } = useEvmAddress();
    const {
        isAuthenticated,
        isLoading: authLoading,
        merchant,
        isSigning,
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

    // Setup realtime subscription for payment updates
    useEffect(() => {
        if (isAuthenticated && evmAddress) {
            const channel = subscribeToPaymentUpdates(evmAddress, (payload: PaymentRequestRow) => {
                console.log("New payment update:", payload);

                if (payload.status === "completed") {
                    // Show notification
                    setNotification(`¥${formatJPYC(BigInt(payload.amount))} 受け取りました！`);
                    setTimeout(() => setNotification(null), 5000);

                    // Add to transactions
                    setTransactions(prev => [{
                        id: payload.payment_id.slice(0, 16) + "...",
                        amount: Number(formatJPYC(BigInt(payload.amount))),
                        time: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
                        status: "completed",
                    }, ...prev.slice(0, 9)]); // Keep last 10

                    // Update sales
                    setTodaySales(prev => prev + Number(formatJPYC(BigInt(payload.amount))));
                }
            });

            setRealtimeChannel(channel);
        }

        return () => {
            if (realtimeChannel) {
                unsubscribe(realtimeChannel);
            }
        };
    }, [isAuthenticated, evmAddress]);

    // Handle authentication
    const handleAuth = async () => {
        await authenticate();
    };

    // Loading state
    if (!isInitialized || authLoading) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
            </div>
        );
    }

    // Not authenticated - show auth prompt
    if (!isAuthenticated) {
        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">店舗認証</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6">
                    <div className="w-20 h-20 bg-[#F5F7FA] rounded-full flex items-center justify-center mb-6">
                        <svg className="w-10 h-10 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                    </div>

                    <h2 className="text-xl font-bold text-[#1A1A2E] mb-2">店舗機能の認証</h2>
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
                        disabled={isSigning}
                        className="w-full max-w-xs py-4 bg-[#0033FF] text-white rounded-xl font-semibold
                         disabled:opacity-50 disabled:cursor-not-allowed
                         active:scale-[0.98] transition-all"
                    >
                        {isSigning ? (
                            <span className="flex items-center justify-center gap-2">
                                <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full" />
                                署名中...
                            </span>
                        ) : (
                            "ウォレットで認証"
                        )}
                    </button>

                    <p className="text-xs text-[#6B7280] mt-4 text-center max-w-xs">
                        認証は24時間有効です。メールアドレスの登録は必要ありません。
                    </p>
                </div>
            </div>
        );
    }

    // Authenticated - show dashboard
    return (
        <div className="min-h-screen bg-white">
            {/* Notification Toast */}
            {notification && (
                <div className="fixed top-4 left-4 right-4 z-50 animate-slide-down">
                    <div className="bg-[#10B981] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="font-medium">{notification}</span>
                    </div>
                </div>
            )}

            {/* Header */}
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                <Link href="/" className="p-2 -ml-2">
                    <svg
                        className="w-6 h-6 text-[#1A1A2E]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M15 19l-7-7 7-7"
                        />
                    </svg>
                </Link>
                <h1 className="text-lg font-bold text-[#1A1A2E]">ダッシュボード</h1>
                <button
                    onClick={logout}
                    className="p-2 -mr-2 text-[#6B7280] hover:text-[#1A1A2E]"
                    title="ログアウト"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                </button>
            </header>

            {/* Merchant Info */}
            {merchant && (
                <div className="px-6 py-3 bg-[#F5F7FA] flex items-center gap-2">
                    <span className="text-lg">{merchant.icon || "🏪"}</span>
                    <span className="text-sm font-medium text-[#1A1A2E]">{merchant.name}</span>
                    {!merchant.isRegisteredOnChain && (
                        <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">
                            未登録
                        </span>
                    )}
                </div>
            )}

            {/* Today's Sales */}
            <div className="px-6 py-6 bg-[#0033FF] text-white">
                <p className="text-sm opacity-80">本日の売上</p>
                <p className="text-3xl font-bold mt-1">
                    ¥{todaySales.toLocaleString()}
                    <span className="text-lg font-normal ml-1">JPYC</span>
                </p>
            </div>

            {/* Operation Mode Button */}
            <div className="px-6 py-6">
                <Link
                    href="/merchant/register"
                    className="block w-full py-4 bg-[#1A1A2E] text-white text-center rounded-xl font-semibold text-lg"
                >
                    運転モードを開始
                </Link>
            </div>

            {/* Transactions */}
            <div className="px-6">
                <h2 className="text-sm font-medium text-[#6B7280] mb-3">リアルタイム取引</h2>
                {transactions.length === 0 ? (
                    <div className="py-8 text-center">
                        <p className="text-[#6B7280]">まだ取引がありません</p>
                        <p className="text-sm text-[#9CA3AF] mt-1">
                            決済が完了するとここに表示されます
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {transactions.map((tx, index) => (
                            <div
                                key={`${tx.id}-${index}`}
                                className="flex items-center justify-between py-3 px-4 bg-[#F5F7FA] rounded-lg"
                            >
                                <div>
                                    <p className="text-xs text-[#6B7280] font-mono">{tx.id}</p>
                                    <p className="text-xs text-[#6B7280] mt-0.5">{tx.time}</p>
                                </div>
                                <div className="text-right">
                                    <p className="font-medium text-[#1A1A2E]">
                                        ¥{tx.amount.toLocaleString()}
                                    </p>
                                    {tx.status === "refunded" && (
                                        <p className="text-xs text-[#DC2626]">返金済み</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
