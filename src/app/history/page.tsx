"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import { getTransactionHistory, formatTransaction, TransactionRecord, getBlockTimestamp } from "@/lib/history";
import { CHAIN_IDS } from "@/lib/constants";
import { DesktopSidebar } from "@/components/DesktopSidebar";

export default function HistoryPage() {
    const { isInitialized } = useIsInitialized();
    const { evmAddress } = useEvmAddress();

    const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [timestamps, setTimestamps] = useState<Record<string, Date>>({});

    useEffect(() => {
        if (isInitialized && evmAddress) {
            fetchHistory();
        }
    }, [isInitialized, evmAddress]);

    const fetchHistory = async () => {
        if (!evmAddress) return;

        setIsLoading(true);
        setError(null);

        try {
            // Fetch from all chains - for now just Sepolia (add ETH/Polygon when deployed)
            const txs = await getTransactionHistory(evmAddress, {
                chainIds: [CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA],
                limit: 50,
            });

            setTransactions(txs);

            // Fetch timestamps in background
            fetchTimestamps(txs);
        } catch (err) {
            setError("履歴の取得に失敗しました");
            console.error("Error fetching history:", err);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchTimestamps = async (txs: TransactionRecord[]) => {
        const newTimestamps: Record<string, Date> = {};

        await Promise.all(
            txs.map(async (tx) => {
                const timestamp = await getBlockTimestamp(tx.chainId, tx.blockNumber);
                if (timestamp) {
                    newTimestamps[tx.txHash] = timestamp;
                }
            })
        );

        setTimestamps(newTimestamps);
    };

    const formatDate = (tx: TransactionRecord) => {
        const timestamp = timestamps[tx.txHash];
        if (!timestamp) return "---";

        const now = new Date();
        const diff = now.getTime() - timestamp.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) return "今日";
        if (days === 1) return "昨日";
        if (days < 7) return `${days}日前`;

        return timestamp.toLocaleDateString("ja-JP", {
            month: "numeric",
            day: "numeric",
        });
    };

    // Loading state
    if (!isInitialized || isLoading) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F5F6FA]">
            {/* Mobile Layout */}
            <div className="lg:hidden">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">Activity</h1>
                    <button onClick={fetchHistory} className="p-2 -mr-2">
                        <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                    </button>
                </header>

                {error && (
                    <div className="px-6 py-4">
                        <div className="ghst-card p-4 border border-red-200 bg-red-50">
                            <p className="text-sm text-red-600">{error}</p>
                        </div>
                    </div>
                )}

                <div className="px-4 pb-10">
                    {transactions.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-64 text-[#6B7280]">
                            <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            <p>取引履歴がありません</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {transactions.map((tx) => {
                                const formatted = formatTransaction(tx);
                                return (
                                    <div
                                        key={`${tx.txHash}-${tx.type}`}
                                        className="ghst-card px-4 py-3 flex items-center justify-between"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${formatted.isPositive ? "bg-[#12B76A]/10" : "bg-[#0F172A]/10"}`}>
                                                {tx.type === "payment" && (
                                                    <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                                    </svg>
                                                )}
                                                {tx.type === "received" && (
                                                    <svg className="w-5 h-5 text-[#12B76A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                                    </svg>
                                                )}
                                                {tx.type === "refund" && (
                                                    <svg className="w-5 h-5 text-[#12B76A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                                                    </svg>
                                                )}
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-[#0F172A]">{formatted.typeLabel}</p>
                                                <p className="text-xs text-[#98A2B3]">
                                                    {formatted.counterpartyShort} • {formatted.chainName}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className={`text-sm font-semibold ${formatted.isPositive ? "text-[#12B76A]" : "text-[#0F172A]"}`}>
                                                {formatted.amountDisplay}
                                            </p>
                                            <p className="text-xs text-[#98A2B3]">{formatDate(tx)}</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Desktop Layout */}
            <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                <DesktopSidebar active="history" />
                <main className="space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-xl font-semibold text-[#0F172A]">Activity</h1>
                            <p className="text-sm text-[#98A2B3]">最新のKAS支払い履歴</p>
                        </div>
                        <button onClick={fetchHistory} className="px-4 py-2 ghst-btn-ghost text-sm">
                            更新
                        </button>
                    </div>

                    <div className="ghst-card p-6">
                        {error && (
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-600">{error}</p>
                            </div>
                        )}

                        {transactions.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-64 text-[#6B7280]">
                                <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                </svg>
                                <p>取引履歴がありません</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {transactions.map((tx) => {
                                    const formatted = formatTransaction(tx);
                                    return (
                                        <div
                                            key={`${tx.txHash}-${tx.type}`}
                                            className="flex items-center justify-between border-b border-[#E6E8F0] pb-3"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${formatted.isPositive ? "bg-[#12B76A]/10" : "bg-[#0F172A]/10"}`}>
                                                    {tx.type === "payment" && (
                                                        <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                                        </svg>
                                                    )}
                                                    {tx.type === "received" && (
                                                        <svg className="w-5 h-5 text-[#12B76A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                                        </svg>
                                                    )}
                                                    {tx.type === "refund" && (
                                                        <svg className="w-5 h-5 text-[#12B76A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-[#0F172A]">{formatted.typeLabel}</p>
                                                    <p className="text-xs text-[#98A2B3]">
                                                        {formatted.counterpartyShort} • {formatted.chainName}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className={`text-sm font-semibold ${formatted.isPositive ? "text-[#12B76A]" : "text-[#0F172A]"}`}>
                                                    {formatted.amountDisplay}
                                                </p>
                                                <p className="text-xs text-[#98A2B3]">{formatDate(tx)}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}
