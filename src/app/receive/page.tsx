"use client";

import { useState } from "react";
import Link from "next/link";
import { useEvmAddress } from "@coinbase/cdp-hooks";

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

    const shortAddress = address
        ? `${address.slice(0, 10)}...${address.slice(-8)}`
        : "未接続";

    return (
        <div className="min-h-screen bg-white flex flex-col">
            {/* Header */}
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                <Link href="/" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <h1 className="text-lg font-bold text-[#1A1A2E]">受取る</h1>
                <div className="w-10" />
            </header>

            {/* Content */}
            <div className="flex-1 flex flex-col items-center justify-center px-6">
                <p className="text-sm text-[#6B7280] mb-6">
                    このアドレスにJPYCを送金してもらってください
                </p>

                {/* QR Code Placeholder */}
                <div className="w-64 h-64 bg-[#F5F7FA] rounded-2xl flex items-center justify-center mb-6">
                    <div className="text-center">
                        <svg className="w-32 h-32 text-[#1A1A2E] mx-auto mb-2" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M3 3h6v6H3V3zm2 2v2h2V5H5zm8-2h6v6h-6V3zm2 2v2h2V5h-2zM3 13h6v6H3v-6zm2 2v2h2v-2H5zm13-2h1v1h-1v-1zm-3 0h1v3h-1v-3zm3 2h1v1h-1v-1zm-3 2h1v3h-1v-3zm2 0h3v1h-3v-1zm0 2h1v1h-1v-1zm2 0h1v1h-1v-1z" />
                        </svg>
                        {address && (
                            <p className="text-xs text-[#6B7280] mt-2">
                                Wallet QR
                            </p>
                        )}
                    </div>
                </div>

                {/* Address */}
                <div className="w-full max-w-sm bg-[#F5F7FA] rounded-xl p-4 mb-6">
                    <p className="text-xs text-[#6B7280] mb-1">ウォレットアドレス</p>
                    <p className="text-sm font-mono text-[#1A1A2E] break-all">
                        {address || "接続されていません"}
                    </p>
                </div>

                {/* Copy Button */}
                <button
                    onClick={handleCopy}
                    disabled={!address}
                    className="w-full max-w-sm py-3 bg-[#0033FF] text-white rounded-xl font-medium
                     disabled:opacity-30 active:scale-[0.98] transition-all"
                >
                    {copied ? "コピーしました！" : "アドレスをコピー"}
                </button>
            </div>
        </div>
    );
}
