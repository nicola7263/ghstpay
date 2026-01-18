"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import { getTransactionHistory, formatTransaction, TransactionRecord, getBlockTimestamp } from "@/lib/history";
import { CHAIN_IDS } from "@/lib/constants";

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
                chainIds: [CHAIN_IDS.SEPOLIA], // Add ETHEREUM, POLYGON when contracts are deployed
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
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">取引履歴</h1>
                    <div className="w-10" />
                </header>
                <div className="flex-1 flex items-center justify-center">
                    <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white flex flex-col">
            {/* Header */}
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                <Link href="/" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <h1 className="text-lg font-bold text-[#1A1A2E]">取引履歴</h1>
                <button onClick={fetchHistory} className="p-2 -mr-2">
                    <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                </button>
            </header>

            {/* Error state */}
            {error && (
                <div className="px-6 py-4 bg-red-50">
                    <p className="text-sm text-red-600">{error}</p>
                </div>
            )}

            {/* Transactions */}
            <div className="flex-1 px-6 py-4">
                {transactions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 text-[#6B7280]">
                        <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                        </svg>
                        <p>取引履歴がありません</p>
                    </div>
                ) : (
                    <div className="space-y-1">
                        {transactions.map((tx) => {
                            const formatted = formatTransaction(tx);
                            return (
                                <div
                                    key={`${tx.txHash}-${tx.type}`}
                                    className="flex items-center justify-between py-4 border-b border-[#F5F7FA]"
                                >
                                    <div className="flex items-center gap-3">
                                        {/* Type icon */}
                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${formatted.isPositive ? "bg-[#10B981]/10" : "bg-[#6B7280]/10"
                                            }`}>
                                            {tx.type === "payment" && (
                                                <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                                </svg>
                                            )}
                                            {tx.type === "received" && (
                                                <svg className="w-5 h-5 text-[#10B981]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                                </svg>
                                            )}
                                            {tx.type === "refund" && (
                                                <svg className="w-5 h-5 text-[#10B981]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                                                </svg>
                                            )}
                                        </div>
                                        <div>
                                            <p className="font-medium text-[#1A1A2E]">{formatted.typeLabel}</p>
                                            <p className="text-xs text-[#6B7280]">
                                                {formatted.counterpartyShort} • {formatted.chainName}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className={`font-medium ${formatted.isPositive ? "text-[#10B981]" : "text-[#1A1A2E]"}`}>
                                            {formatted.amountDisplay}
                                        </p>
                                        <p className="text-xs text-[#6B7280]">{formatDate(tx)}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
