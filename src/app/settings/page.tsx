"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignOut, useEvmAddress } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";
import { DesktopSidebar } from "@/components/DesktopSidebar";

const SESSION_COOKIE_NAME = "ghstpay_session";

export default function SettingsPage() {
    const router = useRouter();
    const { evmAddress } = useEvmAddress();
    const { signOut } = useSignOut();
    const [showConfirm, setShowConfirm] = useState(false);

    const handleDisconnect = async () => {
        // Clear session cookie
        Cookies.remove(SESSION_COOKIE_NAME);

        // Sign out from CDP
        await signOut();

        router.push("/");
    };

    const handleMfaSetup = () => {
        router.push("/settings/mfa");
    };

    // Note: AuthGuard handles login requirement globally
    // This page will only render if user is already signed in

    return (
        <div className="min-h-screen bg-[#F5F6FA]">
            {/* Mobile Layout */}
            <div className="lg:hidden flex flex-col min-h-screen">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">Settings</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-6">
                    <div className="mb-6">
                        <h2 className="text-sm font-medium text-[#98A2B3] mb-3">アカウント</h2>
                        <div className="ghst-card p-4">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-[#98A2B3]">ユーザーアドレス</span>
                                <span className="text-sm font-mono text-[#0F172A]">
                                    {evmAddress ? `${evmAddress.slice(0, 8)}...${evmAddress.slice(-6)}` : "読み込み中..."}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="mb-6">
                        <h2 className="text-sm font-medium text-[#98A2B3] mb-3">セキュリティ</h2>
                        <div className="ghst-card divide-y divide-[#E6E8F0]">
                            <button
                                onClick={handleMfaSetup}
                                className="w-full flex items-center justify-between p-4"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-[#0F172A] rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                        </svg>
                                    </div>
                                    <div className="text-left">
                                        <span className="text-[#0F172A] block">2段階認証</span>
                                        <span className="text-xs text-[#98A2B3]">
                                            認証アプリで追加の保護を設定
                                        </span>
                                    </div>
                                </div>
                                <svg className="w-5 h-5 text-[#98A2B3]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    <div className="mb-6">
                        <h2 className="text-sm font-medium text-[#98A2B3] mb-3">アプリ</h2>
                        <div className="ghst-card divide-y divide-[#E6E8F0]">
                            <Link href="/history" className="flex items-center justify-between p-4">
                                <span className="text-[#0F172A]">取引履歴</span>
                                <svg className="w-5 h-5 text-[#98A2B3]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </Link>
                            <Link href="/merchant" className="flex items-center justify-between p-4">
                                <span className="text-[#0F172A]">店舗モード</span>
                                <svg className="w-5 h-5 text-[#98A2B3]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </Link>
                        </div>
                    </div>

                    <div className="mb-8">
                        <h2 className="text-sm font-medium text-[#98A2B3] mb-3">情報</h2>
                        <div className="ghst-card p-4">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-sm text-[#98A2B3]">手数料</span>
                                <span className="text-sm text-[#0F172A]">0.2% (最大1,000 KAS)</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-[#98A2B3]">バージョン</span>
                                <span className="text-sm text-[#98A2B3]">1.0.0</span>
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={() => setShowConfirm(true)}
                        className="w-full py-4 bg-[#F04438] text-white rounded-xl font-bold text-lg active:scale-[0.98] transition-all"
                    >
                        ログアウト
                    </button>
                </div>
            </div>

            {/* Desktop Layout */}
            <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                <DesktopSidebar active="settings" />
                <main className="space-y-6">
                    <div>
                        <h1 className="text-xl font-semibold text-[#0F172A]">Settings</h1>
                        <p className="text-sm text-[#98A2B3]">アカウントとセキュリティの管理</p>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                        <div className="ghst-card p-6">
                            <h2 className="text-sm font-semibold text-[#0F172A] mb-4">アカウント</h2>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-[#98A2B3]">ユーザーアドレス</span>
                                <span className="text-sm font-mono text-[#0F172A]">
                                    {evmAddress ? `${evmAddress.slice(0, 8)}...${evmAddress.slice(-6)}` : "読み込み中..."}
                                </span>
                            </div>
                        </div>
                        <div className="ghst-card p-6">
                            <h2 className="text-sm font-semibold text-[#0F172A] mb-4">情報</h2>
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-sm text-[#98A2B3]">手数料</span>
                                <span className="text-sm text-[#0F172A]">0.2% (最大1,000 KAS)</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-[#98A2B3]">バージョン</span>
                                <span className="text-sm text-[#98A2B3]">1.0.0</span>
                            </div>
                        </div>
                    </div>

                    <div className="ghst-card p-6">
                        <h2 className="text-sm font-semibold text-[#0F172A] mb-4">セキュリティ</h2>
                        <button
                            onClick={handleMfaSetup}
                            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#F1F3F8]"
                        >
                            <div className="text-left">
                                <p className="text-sm font-semibold text-[#0F172A]">2段階認証</p>
                                <p className="text-xs text-[#98A2B3]">認証アプリで追加の保護を設定</p>
                            </div>
                            <span className="text-xs text-[#98A2B3]">設定</span>
                        </button>
                    </div>

                    <div className="ghst-card p-6">
                        <h2 className="text-sm font-semibold text-[#0F172A] mb-4">アプリ</h2>
                        <div className="flex items-center gap-4">
                            <Link href="/history" className="px-4 py-2 ghst-btn-ghost">取引履歴</Link>
                            <Link href="/merchant" className="px-4 py-2 ghst-btn-ghost">店舗モード</Link>
                        </div>
                    </div>

                    <div>
                        <button
                            onClick={() => setShowConfirm(true)}
                            className="px-6 py-3 bg-[#F04438] text-white rounded-xl font-bold"
                        >
                            ログアウト
                        </button>
                    </div>
                </main>
            </div>

            {/* Confirm Modal */}
            {showConfirm && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 z-40 animate-fade-in"
                        onClick={() => setShowConfirm(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-white rounded-t-3xl z-50 p-6 safe-area-bottom animate-slide-up lg:bottom-auto lg:top-1/2 lg:left-1/2 lg:right-auto lg:translate-x-[-50%] lg:translate-y-[-50%] lg:rounded-3xl lg:w-[420px]">
                        <h3 className="text-xl font-bold text-[#0F172A] mb-2">
                            ログアウトしますか？
                        </h3>
                        <p className="text-[#6B7280] mb-6">
                            ログアウトすると再度認証が必要になります。
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowConfirm(false)}
                                className="flex-1 py-4 ghst-btn-ghost"
                            >
                                キャンセル
                            </button>
                            <button
                                onClick={handleDisconnect}
                                className="flex-1 py-4 bg-[#F04438] text-white rounded-xl font-bold"
                            >
                                ログアウト
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
