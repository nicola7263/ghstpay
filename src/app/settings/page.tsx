"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignOut, useEvmAddress } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";
import { CHAIN_NAMES } from "@/lib/constants";

const SESSION_COOKIE_NAME = "jpyc_pay_session";

export default function SettingsPage() {
    const router = useRouter();
    const { evmAddress } = useEvmAddress();
    const { signOut } = useSignOut();
    const [showConfirm, setShowConfirm] = useState(false);
    const [mfaEnabled, setMfaEnabled] = useState(false);

    const shortAddress = evmAddress
        ? `${evmAddress.slice(0, 10)}...${evmAddress.slice(-8)}`
        : "未接続";

    // TODO: Get actual chain ID from CDP
    const chainId = 11155111; // Sepolia for now

    const handleDisconnect = async () => {
        // Clear session cookie
        Cookies.remove(SESSION_COOKIE_NAME);

        // Sign out from CDP
        await signOut();

        router.push("/onboarding");
    };

    const handleMfaSetup = () => {
        router.push("/settings/mfa");
    };

    return (
        <div className="min-h-screen bg-white flex flex-col">
            {/* Header */}
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                <Link href="/" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <h1 className="text-lg font-bold text-[#1A1A2E]">設定</h1>
                <div className="w-10" />
            </header>

            {/* Settings */}
            <div className="flex-1 px-6 py-6">
                {/* Account Info */}
                <div className="mb-6">
                    <h2 className="text-sm font-medium text-[#6B7280] mb-3">アカウント</h2>
                    <div className="bg-[#F5F7FA] rounded-xl p-4">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-sm text-[#6B7280]">Smart Account</span>
                            <span className="text-sm font-mono text-[#1A1A2E]">{shortAddress}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-[#6B7280]">ネットワーク</span>
                            <span className="text-sm text-[#1A1A2E]">
                                {CHAIN_NAMES[chainId] || "Sepolia"}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Security */}
                <div className="mb-6">
                    <h2 className="text-sm font-medium text-[#6B7280] mb-3">セキュリティ</h2>
                    <div className="bg-[#F5F7FA] rounded-xl divide-y divide-white">
                        <button
                            onClick={handleMfaSetup}
                            className="w-full flex items-center justify-between p-4"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-[#0033FF] rounded-full flex items-center justify-center">
                                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                </div>
                                <div className="text-left">
                                    <span className="text-[#1A1A2E] block">2段階認証</span>
                                    <span className="text-xs text-[#6B7280]">
                                        {mfaEnabled ? "有効" : "認証アプリで追加の保護を設定"}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {mfaEnabled && (
                                    <span className="text-xs bg-[#10B981] text-white px-2 py-1 rounded-full">有効</span>
                                )}
                                <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Links */}
                <div className="mb-6">
                    <h2 className="text-sm font-medium text-[#6B7280] mb-3">アプリ</h2>
                    <div className="bg-[#F5F7FA] rounded-xl divide-y divide-white">
                        <Link href="/history" className="flex items-center justify-between p-4">
                            <span className="text-[#1A1A2E]">取引履歴</span>
                            <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                        </Link>
                        <Link href="/merchant" className="flex items-center justify-between p-4">
                            <span className="text-[#1A1A2E]">店舗モード</span>
                            <svg className="w-5 h-5 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                        </Link>
                    </div>
                </div>

                {/* Info */}
                <div className="mb-8">
                    <h2 className="text-sm font-medium text-[#6B7280] mb-3">情報</h2>
                    <div className="bg-[#F5F7FA] rounded-xl divide-y divide-white">
                        <div className="flex items-center justify-between p-4">
                            <span className="text-[#1A1A2E]">バージョン</span>
                            <span className="text-sm text-[#6B7280]">1.0.0</span>
                        </div>
                        <div className="flex items-center justify-between p-4">
                            <span className="text-[#1A1A2E]">手数料</span>
                            <span className="text-sm text-[#6B7280]">0.2% (最大1000 JPYC)</span>
                        </div>
                    </div>
                </div>

                {/* Disconnect */}
                <button
                    onClick={() => setShowConfirm(true)}
                    className="w-full py-3 bg-[#EF4444] text-white rounded-xl font-medium"
                >
                    ログアウト
                </button>
            </div>

            {/* Confirm Modal */}
            {showConfirm && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 z-40"
                        onClick={() => setShowConfirm(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-white rounded-t-3xl z-50 p-6 safe-area-bottom">
                        <h3 className="text-lg font-bold text-[#1A1A2E] mb-2">
                            ログアウトしますか？
                        </h3>
                        <p className="text-sm text-[#6B7280] mb-6">
                            ログアウトすると再度認証が必要になります。
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowConfirm(false)}
                                className="flex-1 py-3 bg-[#F5F7FA] text-[#1A1A2E] rounded-xl font-medium"
                            >
                                キャンセル
                            </button>
                            <button
                                onClick={handleDisconnect}
                                className="flex-1 py-3 bg-[#EF4444] text-white rounded-xl font-medium"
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
