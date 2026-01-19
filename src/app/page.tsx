"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import { getAllJPYCBalances, formatJPYC, TotalBalance } from "@/lib/onchain";
import { CHAIN_SHORT_NAMES } from "@/lib/constants";

export default function HomePage() {
  const { isInitialized } = useIsInitialized();
  const { evmAddress } = useEvmAddress();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [balanceData, setBalanceData] = useState<TotalBalance | null>(null);
  const [showChainBreakdown, setShowChainBreakdown] = useState(false);

  // Fetch real balances
  const fetchBalances = useCallback(async () => {
    if (!evmAddress) return;

    setIsLoadingBalance(true);
    try {
      const data = await getAllJPYCBalances(evmAddress);
      setBalanceData(data);
    } catch (error) {
      console.error("Error fetching balances:", error);
    } finally {
      setIsLoadingBalance(false);
    }
  }, [evmAddress]);

  useEffect(() => {
    if (isInitialized && evmAddress) {
      fetchBalances();
    }
  }, [isInitialized, evmAddress, fetchBalances]);

  // Format total balance for display
  const totalBalanceDisplay = balanceData
    ? formatJPYC(balanceData.total)
    : "0";

  // Mock transactions (will be replaced with real data later)
  const transactions = [
    { id: 1, name: "カフェABC", amount: -500, date: "今日" },
    { id: 2, name: "田中さん", amount: 2000, date: "昨日" },
    { id: 3, name: "コンビニXYZ", amount: -380, date: "1/14" },
  ];

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
      </div>
    );
  }

  const shortAddress = evmAddress
    ? `${evmAddress.slice(0, 10)}...`
    : "未接続";

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
        <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2 -ml-2">
          <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <h1 className="text-lg font-bold text-[#0033FF]">JPYC PAY</h1>
        <button onClick={fetchBalances} className="p-2 -mr-2" title="残高を更新">
          <svg className={`w-5 h-5 text-[#6B7280] ${isLoadingBalance ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </header>

      {/* Balance */}
      <div className="px-6 py-8 text-center">
        <p className="text-sm text-[#6B7280] mb-1">残高</p>
        {isLoadingBalance ? (
          <div className="h-12 flex items-center justify-center">
            <div className="animate-pulse bg-[#F5F7FA] rounded-lg h-10 w-40" />
          </div>
        ) : (
          <>
            <button
              onClick={() => setShowChainBreakdown(!showChainBreakdown)}
              className="text-4xl font-bold text-[#1A1A2E] hover:opacity-80 transition-opacity"
            >
              ¥{totalBalanceDisplay} <span className="text-lg font-normal ml-1">JPYC</span>
            </button>

            {/* Chain Breakdown */}
            {showChainBreakdown && balanceData && (
              <div className="mt-4 space-y-2 animate-fade-in">
                {balanceData.perChain.map((chain) => (
                  <div
                    key={chain.chainId}
                    className="flex items-center justify-between px-4 py-2 bg-[#F5F7FA] rounded-lg mx-auto max-w-xs"
                  >
                    <span className="text-sm text-[#6B7280]">
                      {chain.chainName}
                    </span>
                    <span className="text-sm font-medium text-[#1A1A2E]">
                      ¥{formatJPYC(chain.balance)} JPYC
                    </span>
                  </div>
                ))}
                <p className="text-xs text-[#9CA3AF] mt-2">
                  タップで内訳を閉じる
                </p>
              </div>
            )}

            {!showChainBreakdown && (
              <p className="text-xs text-[#9CA3AF] mt-2">
                タップでチェーン別内訳を表示
              </p>
            )}
          </>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex justify-center gap-6 px-6 pb-8">
        <Link href="/pay" className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 bg-[#0033FF] rounded-full flex items-center justify-center shadow-lg">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
            </svg>
          </div>
          <span className="text-sm text-[#1A1A2E]">支払う</span>
        </Link>
        <Link href="/send" className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 bg-[#1A1A2E] rounded-full flex items-center justify-center shadow-lg">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </div>
          <span className="text-sm text-[#1A1A2E]">送る</span>
        </Link>
        <Link href="/receive" className="flex flex-col items-center gap-2">
          <div className="w-16 h-16 bg-[#10B981] rounded-full flex items-center justify-center shadow-lg">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </div>
          <span className="text-sm text-[#1A1A2E]">受取る</span>
        </Link>
      </div>

      {/* Recent Transactions */}
      <div className="px-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-medium text-[#6B7280]">最近の取引</h2>
          <Link href="/history" className="text-sm text-[#0033FF]">
            すべて見る
          </Link>
        </div>
        <div className="space-y-3">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between py-3 border-b border-[#F5F7FA]"
            >
              <div>
                <p className="font-medium text-[#1A1A2E]">{tx.name}</p>
                <p className="text-xs text-[#6B7280]">{tx.date}</p>
              </div>
              <p className={`font-medium ${tx.amount > 0 ? "text-[#10B981]" : "text-[#1A1A2E]"}`}>
                {tx.amount > 0 ? "+" : ""}
                {tx.amount.toLocaleString()} JPYC
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Menu Overlay */}
      {isMenuOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setIsMenuOpen(false)}
          />
          <div className="fixed top-0 left-0 bottom-0 w-72 bg-white z-50 shadow-2xl">
            <div className="p-6 border-b border-[#F5F7FA]">
              <h2 className="text-lg font-bold text-[#0033FF]">JPYC PAY</h2>
              <p className="text-xs text-[#6B7280] mt-1 font-mono">{shortAddress}</p>
            </div>
            <nav className="p-4 space-y-2">
              <Link
                href="/history"
                className="flex items-center gap-3 p-3 rounded-xl hover:bg-[#F5F7FA]"
                onClick={() => setIsMenuOpen(false)}
              >
                <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-[#1A1A2E]">履歴</span>
              </Link>
              <Link
                href="/settings"
                className="flex items-center gap-3 p-3 rounded-xl hover:bg-[#F5F7FA]"
                onClick={() => setIsMenuOpen(false)}
              >
                <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span className="text-[#1A1A2E]">設定</span>
              </Link>
              <div className="border-t border-[#F5F7FA] my-4" />
              <Link
                href="/merchant"
                className="flex items-center gap-3 p-3 rounded-xl hover:bg-[#F5F7FA]"
                onClick={() => setIsMenuOpen(false)}
              >
                <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
                <span className="text-[#1A1A2E]">店舗モード</span>
              </Link>
            </nav>
          </div>
        </>
      )}
    </div>
  );
}
