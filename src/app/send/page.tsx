"use client";

import { useState } from "react";
import Link from "next/link";
import NumPad from "@/components/NumPad";
import { DesktopSidebar } from "@/components/DesktopSidebar";
import { useNativeTransfer } from "@/hooks/usePayment";
import { parseKAS } from "@/lib/onchain";
import { CHAIN_IDS, CHAIN_NAMES, NATIVE_TOKEN_SYMBOL } from "@/lib/constants";

export default function SendPage() {
    const { send, isPending, error } = useNativeTransfer();
    const [step, setStep] = useState<"amount" | "address" | "confirm" | "complete">("amount");
    const [amount, setAmount] = useState("");
    const [recipient, setRecipient] = useState("");
    const [chainId, setChainId] = useState<number>(CHAIN_IDS.KASPLEX);

    const formattedAmount = amount ? parseInt(amount).toLocaleString() : "0";

    const handleNext = () => {
        if (step === "amount" && amount) {
            setStep("address");
        } else if (step === "address" && recipient) {
            setStep("confirm");
        }
    };

    const handleSend = async () => {
        try {
            const amountWei = parseKAS(amount);
            const result = await send({
                to: recipient,
                amount: amountWei,
                chainId,
            });

            if (result.success) {
                setStep("complete");
            }
        } catch (err) {
            console.error("Send failed:", err);
        }
    };

    // Complete state
    if (step === "complete") {
        return (
            <div className="min-h-screen bg-[#F5F6FA]">
                <div className="lg:hidden flex flex-col items-center justify-center px-6 min-h-screen">
                    <div className="w-20 h-20 bg-[#12B76A] rounded-full flex items-center justify-center mb-6">
                        <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                    <p className="text-2xl font-bold text-[#0F172A] mb-2">送金完了</p>
                    <p className="text-[#6B7280] mb-8">{formattedAmount} {NATIVE_TOKEN_SYMBOL}</p>
                    <Link href="/" className="px-8 py-3 ghst-btn-primary">
                        ホームに戻る
                    </Link>
                </div>

                <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                    <DesktopSidebar active="send" />
                    <main className="flex items-center justify-center">
                        <div className="ghst-card p-10 text-center max-w-md w-full">
                            <div className="w-20 h-20 bg-[#12B76A] rounded-full flex items-center justify-center mx-auto mb-6">
                                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                            </div>
                            <p className="text-2xl font-bold text-[#0F172A] mb-2">送金完了</p>
                            <p className="text-[#6B7280] mb-8">{formattedAmount} {NATIVE_TOKEN_SYMBOL}</p>
                            <Link href="/" className="px-8 py-3 ghst-btn-primary inline-flex justify-center">
                                ホームに戻る
                            </Link>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // Confirm state
    if (step === "confirm") {
        return (
            <div className="min-h-screen bg-[#F5F6FA]">
                <div className="lg:hidden flex flex-col min-h-screen">
                    <header className="flex items-center justify-between px-4 py-4">
                        <button onClick={() => setStep("address")} className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <h1 className="text-lg font-semibold text-[#0F172A]">送金確認</h1>
                        <div className="w-10" />
                    </header>

                    <div className="flex-1 flex flex-col items-center justify-center px-6">
                        <p className="text-5xl font-semibold text-[#0F172A] mb-2">{formattedAmount}</p>
                        <p className="text-sm text-[#98A2B3] mb-4">{NATIVE_TOKEN_SYMBOL}</p>

                        <div className="w-full max-w-sm ghst-card p-4 mb-6">
                            <p className="text-sm text-[#98A2B3] mb-1">送金先</p>
                            <p className="text-sm text-[#0F172A] font-mono break-all">{recipient}</p>
                        </div>

                        <div className="text-xs text-[#6B7280]">
                            送金ネットワーク: {CHAIN_NAMES[chainId]}
                        </div>

                        {error && (
                            <div className="mt-4 w-full max-w-sm p-3 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-600 text-center">{error}</p>
                            </div>
                        )}
                    </div>

                    <div className="px-6 pb-8">
                        <button
                            onClick={handleSend}
                            disabled={isPending}
                            className="w-full py-4 ghst-btn-primary
                       disabled:opacity-50 active:scale-[0.98] transition-all"
                        >
                            {isPending ? "送金中..." : "送金する"}
                        </button>
                    </div>
                </div>

                <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                    <DesktopSidebar active="send" />
                    <main className="space-y-6">
                        <div>
                            <h1 className="text-xl font-semibold text-[#0F172A]">Send</h1>
                            <p className="text-sm text-[#98A2B3]">送金内容の確認</p>
                        </div>
                        <div className="ghst-card p-8 max-w-xl">
                            <div className="text-4xl font-semibold text-[#0F172A]">
                                {formattedAmount} <span className="text-base text-[#98A2B3]">{NATIVE_TOKEN_SYMBOL}</span>
                            </div>
                            <div className="mt-6 space-y-4">
                                <div className="ghst-card-soft p-4">
                                    <p className="text-xs text-[#98A2B3] mb-2">送金先</p>
                                    <p className="text-sm font-mono text-[#0F172A] break-all">{recipient}</p>
                                </div>
                                <p className="text-xs text-[#6B7280]">送金ネットワーク: {CHAIN_NAMES[chainId]}</p>
                                {error && (
                                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                                        <p className="text-sm text-red-600">{error}</p>
                                    </div>
                                )}
                            </div>
                            <div className="mt-6 flex gap-3">
                                <button onClick={() => setStep("address")} className="px-4 py-2 ghst-btn-ghost">戻る</button>
                                <button
                                    onClick={handleSend}
                                    disabled={isPending}
                                    className="px-6 py-2 ghst-btn-primary disabled:opacity-50"
                                >
                                    {isPending ? "送金中..." : "送金する"}
                                </button>
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // Address input state
    if (step === "address") {
        return (
            <div className="min-h-screen bg-[#F5F6FA]">
                <div className="lg:hidden flex flex-col min-h-screen">
                    <header className="flex items-center justify-between px-4 py-4">
                        <button onClick={() => setStep("amount")} className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <h1 className="text-lg font-semibold text-[#0F172A]">送金先</h1>
                        <div className="w-10" />
                    </header>

                    <div className="flex-1 px-6 py-8">
                        <p className="text-sm text-[#98A2B3] mb-2">送金額</p>
                        <p className="text-2xl font-semibold text-[#0F172A] mb-6">{formattedAmount} {NATIVE_TOKEN_SYMBOL}</p>

                        <div className="flex gap-2 mb-6">
                            {[CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA].map((id) => (
                                <button
                                    key={id}
                                    onClick={() => setChainId(id)}
                                    className={`px-4 py-2 rounded-full text-xs font-semibold ${chainId === id
                                        ? "bg-[#d8ff6a] text-[#0F172A]"
                                        : "bg-white text-[#6B7280]"
                                        }`}
                                >
                                    {CHAIN_NAMES[id]}
                                </button>
                            ))}
                        </div>

                        <label className="block text-sm text-[#6B7280] mb-2">
                            ウォレットアドレス
                        </label>
                        <input
                            type="text"
                            value={recipient}
                            onChange={(e) => setRecipient(e.target.value)}
                            placeholder="0x..."
                            className="w-full px-4 py-3 bg-white rounded-xl text-[#0F172A] 
                       placeholder-[#98A2B3] outline-none focus:ring-2 focus:ring-[#d8ff6a]"
                        />
                    </div>

                    <div className="px-6 pb-8">
                        <button
                            onClick={handleNext}
                            disabled={!recipient || recipient.length < 42}
                            className="w-full py-4 ghst-btn-primary
                       disabled:opacity-30 active:scale-[0.98] transition-all"
                        >
                            次へ
                        </button>
                    </div>
                </div>

                <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                    <DesktopSidebar active="send" />
                    <main className="space-y-6">
                        <div>
                            <h1 className="text-xl font-semibold text-[#0F172A]">Send</h1>
                            <p className="text-sm text-[#98A2B3]">送金先とチェーンを指定</p>
                        </div>
                        <div className="ghst-card p-8 max-w-xl">
                            <p className="text-sm text-[#98A2B3]">送金額</p>
                            <p className="text-2xl font-semibold text-[#0F172A] mb-6">{formattedAmount} {NATIVE_TOKEN_SYMBOL}</p>
                            <div className="flex gap-2 mb-6">
                                {[CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA].map((id) => (
                                    <button
                                        key={id}
                                        onClick={() => setChainId(id)}
                                        className={`px-4 py-2 rounded-full text-xs font-semibold ${chainId === id
                                            ? "bg-[#d8ff6a] text-[#0F172A]"
                                            : "bg-[#F1F3F8] text-[#6B7280]"
                                            }`}
                                    >
                                        {CHAIN_NAMES[id]}
                                    </button>
                                ))}
                            </div>
                            <label className="block text-sm text-[#6B7280] mb-2">ウォレットアドレス</label>
                            <input
                                type="text"
                                value={recipient}
                                onChange={(e) => setRecipient(e.target.value)}
                                placeholder="0x..."
                                className="w-full px-4 py-3 bg-white rounded-xl text-[#0F172A] placeholder-[#98A2B3] outline-none focus:ring-2 focus:ring-[#d8ff6a]"
                            />
                            <div className="mt-6 flex gap-3">
                                <button onClick={() => setStep("amount")} className="px-4 py-2 ghst-btn-ghost">戻る</button>
                                <button
                                    onClick={handleNext}
                                    disabled={!recipient || recipient.length < 42}
                                    className="px-6 py-2 ghst-btn-primary disabled:opacity-30"
                                >
                                    次へ
                                </button>
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        );
    }

    // Amount input state (default)
    return (
        <div className="min-h-screen bg-[#F5F6FA]">
            <div className="lg:hidden flex flex-col min-h-screen">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">Send</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6">
                    <p className="text-sm text-[#98A2B3] mb-2">送金額</p>
                    <p className="text-5xl font-semibold text-[#0F172A]">{formattedAmount}</p>
                    <p className="text-sm text-[#98A2B3] mt-2">{NATIVE_TOKEN_SYMBOL}</p>
                </div>

                <div className="px-6 pb-8">
                    <div className="flex gap-3">
                        <div className="flex-1">
                            <NumPad value={amount} onChange={setAmount} />
                        </div>
                        <button
                            onClick={handleNext}
                            disabled={!amount || amount === "0"}
                            className="w-24 ghst-btn-primary text-lg
                       disabled:opacity-30 active:scale-[0.98] transition-all"
                        >
                            次へ
                        </button>
                    </div>
                </div>
            </div>

            <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                <DesktopSidebar active="send" />
                <main className="space-y-6">
                    <div>
                        <h1 className="text-xl font-semibold text-[#0F172A]">Send</h1>
                        <p className="text-sm text-[#98A2B3]">送金額を入力</p>
                    </div>
                    <div className="ghst-card p-8 max-w-xl">
                        <div className="text-4xl font-semibold text-[#0F172A]">
                            {formattedAmount}
                            <span className="text-base text-[#98A2B3] ml-2">{NATIVE_TOKEN_SYMBOL}</span>
                        </div>
                        <div className="mt-6 flex gap-4">
                            <div className="flex-1">
                                <NumPad value={amount} onChange={setAmount} />
                            </div>
                            <button
                                onClick={handleNext}
                                disabled={!amount || amount === "0"}
                                className="w-28 ghst-btn-primary text-lg disabled:opacity-30"
                            >
                                次へ
                            </button>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
