"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import { getAllKASBalances, formatKAS, TotalBalance } from "@/lib/onchain";
import { CHAIN_IDS, CHAIN_SHORT_NAMES, NATIVE_TOKEN_SYMBOL } from "@/lib/constants";
import { getTransactionHistory, formatTransaction, TransactionRecord } from "@/lib/history";
import { DesktopSidebar } from "@/components/DesktopSidebar";

export default function HomePage() {
  const { isInitialized } = useIsInitialized();
  const { evmAddress } = useEvmAddress();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [balanceData, setBalanceData] = useState<TotalBalance | null>(null);
  const [showChainBreakdown, setShowChainBreakdown] = useState(false);
  const [recentTransactions, setRecentTransactions] = useState<TransactionRecord[]>([]);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false);

  // Fetch real balances
  const fetchBalances = useCallback(async () => {
    if (!evmAddress) return;

    setIsLoadingBalance(true);
    try {
      const data = await getAllKASBalances(evmAddress);
      setBalanceData(data);
    } catch (error) {
      console.error("Error fetching balances:", error);
    } finally {
      setIsLoadingBalance(false);
    }
  }, [evmAddress]);

  const fetchRecentTransactions = useCallback(async () => {
    if (!evmAddress) return;
    setIsLoadingTransactions(true);
    try {
      const txs = await getTransactionHistory(evmAddress, {
        chainIds: [CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA],
        limit: 4,
      });
      setRecentTransactions(txs);
    } catch (error) {
      console.error("Error fetching transactions:", error);
    } finally {
      setIsLoadingTransactions(false);
    }
  }, [evmAddress]);

  useEffect(() => {
    if (isInitialized && evmAddress) {
      fetchBalances();
      fetchRecentTransactions();
    }
  }, [isInitialized, evmAddress, fetchBalances, fetchRecentTransactions]);

  // Format total balance for display
  const totalBalanceDisplay = balanceData
    ? formatKAS(balanceData.total)
    : "0";

  const hasRecentTransactions = recentTransactions.length > 0;

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
      </div>
    );
  }

  const shortAddress = evmAddress
    ? `${evmAddress.slice(0, 10)}...`
    : "未接続";

  return (
    <div className="min-h-screen bg-[#F5F6FA]">
      {/* Mobile Layout */}
      <div className="lg:hidden">
        <header className="flex items-center justify-between px-4 py-5">
          <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2 -ml-2">
            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#0F172A] flex items-center justify-center">
              <img src="/icons/ghostpay2.svg" alt="GhstPay" className="w-5 h-5" />
            </div>
            <h1 className="text-base font-semibold text-[#0F172A]">GhstPay</h1>
          </div>
          <button onClick={fetchBalances} className="p-2 -mr-2" title="残高を更新">
            <svg className={`w-5 h-5 text-[#6B7280] ${isLoadingBalance ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </header>

        <div className="px-4">
          <div className="ghst-card-dark p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-white/60">Total Balance</p>
                <div className="mt-3 text-3xl font-semibold text-white">
                  {isLoadingBalance ? "--" : totalBalanceDisplay}
                  <span className="text-sm text-white/60 ml-2">{NATIVE_TOKEN_SYMBOL}</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-white/10" />
            </div>
            <div className="mt-6 flex gap-3">
              <Link href="/receive" className="px-4 py-2 ghst-btn-primary text-sm">
                受け取る
              </Link>
              <Link href="/send" className="px-4 py-2 ghst-btn-ghost text-sm">
                送る
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-6 px-4 grid grid-cols-3 gap-3">
          <Link href="/pay" className="ghst-card p-4 flex flex-col items-center gap-2">
            <div className="w-10 h-10 ghst-icon-tile flex items-center justify-center">
              <svg className="w-6 h-6 text-[#0F172A]" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 13h6v6H3v-6zm2 2v2h2v-2H5zm13-2h1v1h-1v-1zm-3 0h1v3h-1v-3zm3 2h1v1h-1v-1zm-3 2h1v3h-1v-3zm2 0h3v1h-3v-1zm0 2h1v1h-1v-1zm2 0h1v1h-1v-1z" />
              </svg>
            </div>
            <span className="text-xs font-semibold text-[#0F172A]">Pay</span>
          </Link>
          <Link href="/send" className="ghst-card p-4 flex flex-col items-center gap-2">
            <div className="w-10 h-10 ghst-icon-tile flex items-center justify-center">
              <span className="text-lg">➤</span>
            </div>
            <span className="text-xs font-semibold text-[#0F172A]">Send</span>
          </Link>
          <Link href="/receive" className="ghst-card p-4 flex flex-col items-center gap-2">
            <div className="w-10 h-10 ghst-icon-tile flex items-center justify-center">
              <span className="text-lg">⬇</span>
            </div>
            <span className="text-xs font-semibold text-[#0F172A]">Receive</span>
          </Link>
        </div>

        <div className="mt-6 px-4">
          <button
            onClick={() => setShowChainBreakdown(!showChainBreakdown)}
            className="w-full ghst-card px-4 py-3 flex items-center justify-between"
          >
            <span className="text-sm font-medium text-[#0F172A]">Chain Balances</span>
            <span className="text-xs text-[#6B7280]">
              {showChainBreakdown ? "閉じる" : "表示"}
            </span>
          </button>
          {showChainBreakdown && balanceData && (
            <div className="mt-3 ghst-card p-4 space-y-2">
              {balanceData.perChain.map((chain) => (
                <div key={chain.chainId} className="flex items-center justify-between text-sm">
                  <span className="text-[#6B7280]">{chain.chainName}</span>
                  <span className="text-[#0F172A] font-semibold">
                    {formatKAS(chain.balance)} {NATIVE_TOKEN_SYMBOL}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 px-4 pb-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Recent Activity</h2>
            <Link href="/history" className="text-xs ghst-link">View all</Link>
          </div>
          <div className="space-y-3">
            {isLoadingTransactions && (
              <div className="ghst-card px-4 py-3 text-xs text-[#98A2B3]">履歴を読み込み中...</div>
            )}
            {!isLoadingTransactions && !hasRecentTransactions && (
              <div className="ghst-card px-4 py-3 text-xs text-[#98A2B3]">まだ取引がありません</div>
            )}
            {recentTransactions.map((tx) => {
              const formatted = formatTransaction(tx);
              return (
                <div key={`${tx.txHash}-${tx.type}`} className="ghst-card px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{formatted.typeLabel}</p>
                    <p className="text-xs text-[#98A2B3]">{formatted.counterpartyShort} • {formatted.chainName}</p>
                  </div>
                  <p className={`text-sm font-semibold ${formatted.isPositive ? "text-[#12B76A]" : "text-[#0F172A]"}`}>
                    {formatted.amountDisplay}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {isMenuOpen && (
          <>
            <div
              className="fixed inset-0 bg-black/50 z-40"
              onClick={() => setIsMenuOpen(false)}
            />
            <div className="fixed top-0 left-0 bottom-0 w-72 bg-white z-50 shadow-2xl p-6">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#0F172A] flex items-center justify-center">
                  <img src="/icons/ghostpay2.svg" alt="GhstPay" className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">GhstPay</p>
                  <p className="text-[11px] text-[#98A2B3] font-mono">{shortAddress}</p>
                </div>
              </div>
              <nav className="mt-6 space-y-2">
                <Link href="/history" className="block px-3 py-2 rounded-xl text-sm text-[#6B7280] hover:bg-[#F1F3F8]" onClick={() => setIsMenuOpen(false)}>
                  Activity
                </Link>
                <Link href="/merchant" className="block px-3 py-2 rounded-xl text-sm text-[#6B7280] hover:bg-[#F1F3F8]" onClick={() => setIsMenuOpen(false)}>
                  Merchant
                </Link>
                <Link href="/settings" className="block px-3 py-2 rounded-xl text-sm text-[#6B7280] hover:bg-[#F1F3F8]" onClick={() => setIsMenuOpen(false)}>
                  Settings
                </Link>
              </nav>
            </div>
          </>
        )}
      </div>

      {/* Desktop Layout */}
      <div className="hidden lg:grid lg:grid-cols-[240px_1fr_320px] lg:gap-6 lg:p-6">
        <DesktopSidebar active="dashboard" />

        <main className="space-y-6">
          <div className="ghst-card-dark p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-white/60">Total Balance</p>
                <div className="mt-4 text-4xl font-semibold text-white">
                  {isLoadingBalance ? "--" : totalBalanceDisplay}
                  <span className="text-base text-white/60 ml-2">{NATIVE_TOKEN_SYMBOL}</span>
                </div>
                <div className="mt-6 flex gap-3">
                  <Link href="/receive" className="px-5 py-2 ghst-btn-primary text-sm">受け取る</Link>
                  <Link href="/send" className="px-5 py-2 ghst-btn-ghost text-sm">送る</Link>
                </div>
              </div>
              <div className="w-16 h-16 rounded-2xl bg-white/10" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Link href="/pay" className="ghst-card p-6 flex flex-col gap-6">
              <div className="w-12 h-12 ghst-icon-tile flex items-center justify-center">
                <svg className="w-6 h-6 text-[#0F172A]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 13h6v6H3v-6zm2 2v2h2v-2H5zm13-2h1v1h-1v-1zm-3 0h1v3h-1v-3zm3 2h1v1h-1v-1zm-3 2h1v3h-1v-3zm2 0h3v1h-3v-1zm0 2h1v1h-1v-1zm2 0h1v1h-1v-1z" />
                </svg>
              </div>
              <div>
                <p className="text-xs text-[#98A2B3]">Pay</p>
                <p className="text-base font-semibold text-[#0F172A]">QR決済</p>
              </div>
            </Link>
            <Link href="/send" className="ghst-card p-6 flex flex-col gap-6">
              <div className="w-12 h-12 ghst-icon-tile flex items-center justify-center">
                <span className="text-xl">➤</span>
              </div>
              <div>
                <p className="text-xs text-[#98A2B3]">Send</p>
                <p className="text-base font-semibold text-[#0F172A]">送金</p>
              </div>
            </Link>
            <Link href="/receive" className="ghst-card p-6 flex flex-col gap-6">
              <div className="w-12 h-12 ghst-icon-tile flex items-center justify-center">
                <span className="text-xl">⬇</span>
              </div>
              <div>
                <p className="text-xs text-[#98A2B3]">Receive</p>
                <p className="text-base font-semibold text-[#0F172A]">受取</p>
              </div>
            </Link>
          </div>

          <div className="ghst-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">Chain Balances</h3>
              <span className="text-xs text-[#98A2B3]">{Object.values(CHAIN_SHORT_NAMES).join(" · ")}</span>
            </div>
            {isLoadingBalance ? (
              <div className="h-24 flex items-center justify-center text-xs text-[#98A2B3]">読み込み中...</div>
            ) : balanceData ? (
              <div className="space-y-2">
                {balanceData.perChain.map((chain) => (
                  <div key={chain.chainId} className="flex items-center justify-between text-sm">
                    <span className="text-[#6B7280]">{chain.chainName}</span>
                    <span className="text-[#0F172A] font-semibold">
                      {formatKAS(chain.balance)} {NATIVE_TOKEN_SYMBOL}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-[#98A2B3]">残高情報がありません</div>
            )}
          </div>
        </main>

        <aside className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">Activity</h3>
            <Link href="/history" className="text-xs ghst-link">View all</Link>
          </div>
          <div className="space-y-3">
            {isLoadingTransactions && (
              <div className="ghst-card p-4 text-xs text-[#98A2B3]">履歴を読み込み中...</div>
            )}
            {!isLoadingTransactions && !hasRecentTransactions && (
              <div className="ghst-card p-4 text-xs text-[#98A2B3]">まだ取引がありません</div>
            )}
            {recentTransactions.map((tx) => {
              const formatted = formatTransaction(tx);
              return (
                <div key={`${tx.txHash}-${tx.type}`} className="ghst-card p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{formatted.typeLabel}</p>
                    <p className="text-xs text-[#98A2B3]">{formatted.counterpartyShort} • {formatted.chainName}</p>
                  </div>
                  <p className={`text-sm font-semibold ${formatted.isPositive ? "text-[#12B76A]" : "text-[#0F172A]"}`}>
                    {formatted.amountDisplay}
                  </p>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
