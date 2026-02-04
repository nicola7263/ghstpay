"use client";

import { useState } from "react";
import Link from "next/link";
import { useEvmAddress } from "@coinbase/cdp-hooks";
import QRCode from "react-qr-code";
import { DesktopSidebar } from "@/components/DesktopSidebar";

export default function ReceivePage() {
    const { evmAddress: address } = useEvmAddress();
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        if (address) {
            await navigator.clipboard.writeText(address);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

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
                    <h1 className="text-lg font-semibold text-[#0F172A]">Receive</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10">
                    <p className="text-sm text-[#6B7280] mb-6">
                        このアドレスにKASを送金してもらってください
                    </p>

                    <div className="w-64 h-64 ghst-card flex items-center justify-center mb-6">
                        {address ? (
                            <div className="bg-white p-4 rounded-2xl">
                                <QRCode value={address} size={200} />
                            </div>
                        ) : (
                            <div className="text-center">
                                <svg className="w-32 h-32 text-[#0F172A] mx-auto mb-2" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 13h6v6H3v-6zm2 2v2h2v-2H5zm13-2h1v1h-1v-1zm-3 0h1v3h-1v-3zm3 2h1v1h-1v-1zm-3 2h1v3h-1v-3zm2 0h3v1h-3v-1zm0 2h1v1h-1v-1zm2 0h1v1h-1v-1z" />
                                </svg>
                                <p className="text-xs text-[#98A2B3] mt-2">Wallet QR</p>
                            </div>
                        )}
                    </div>

                    <div className="w-full max-w-sm ghst-card p-4 mb-6">
                        <p className="text-xs text-[#98A2B3] mb-1">ウォレットアドレス</p>
                        <p className="text-sm font-mono text-[#0F172A] break-all">
                            {address || "接続されていません"}
                        </p>
                    </div>

                    <button
                        onClick={handleCopy}
                        disabled={!address}
                        className="w-full max-w-sm py-3 ghst-btn-primary
                     disabled:opacity-30 active:scale-[0.98] transition-all"
                    >
                        {copied ? "コピーしました！" : "アドレスをコピー"}
                    </button>
                </div>
            </div>

            {/* Desktop Layout */}
            <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                <DesktopSidebar active="receive" />
                <main className="space-y-6">
                    <div>
                        <h1 className="text-xl font-semibold text-[#0F172A]">Receive</h1>
                        <p className="text-sm text-[#98A2B3]">KASを受け取るためのQRとアドレス</p>
                    </div>

                    <div className="grid grid-cols-[1fr_320px] gap-6">
                        <div className="ghst-card p-8 flex flex-col items-center justify-center">
                            <div className="w-64 h-64 ghst-card-soft flex items-center justify-center">
                                {address ? (
                                    <div className="bg-white p-4 rounded-2xl">
                                        <QRCode value={address} size={200} />
                                    </div>
                                ) : (
                                    <svg className="w-32 h-32 text-[#0F172A]" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 13h6v6H3v-6zm2 2v2h2v-2H5zm13-2h1v1h-1v-1zm-3 0h1v3h-1v-3zm3 2h1v1h-1v-1zm-3 2h1v3h-1v-3zm2 0h3v1h-3v-1zm0 2h1v1h-1v-1zm2 0h1v1h-1v-1z" />
                                    </svg>
                                )}
                            </div>
                            <p className="text-xs text-[#98A2B3] mt-4">Wallet QR</p>
                        </div>
                        <div className="ghst-card p-6 flex flex-col gap-4">
                            <div>
                                <p className="text-xs text-[#98A2B3] mb-2">ウォレットアドレス</p>
                                <p className="text-sm font-mono text-[#0F172A] break-all">
                                    {address || "接続されていません"}
                                </p>
                            </div>
                            <button
                                onClick={handleCopy}
                                disabled={!address}
                                className="w-full py-3 ghst-btn-primary disabled:opacity-30"
                            >
                                {copied ? "コピーしました！" : "アドレスをコピー"}
                            </button>
                            <p className="text-xs text-[#98A2B3]">受け取りにはKasplex / IgraのKASを使用します。</p>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
