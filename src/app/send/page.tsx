"use client";

import { useState } from "react";
import Link from "next/link";
import NumPad from "@/components/NumPad";

export default function SendPage() {
    const [step, setStep] = useState<"amount" | "address" | "confirm" | "complete">("amount");
    const [amount, setAmount] = useState("");
    const [recipient, setRecipient] = useState("");
    const [isSending, setIsSending] = useState(false);

    const formattedAmount = amount ? parseInt(amount).toLocaleString() : "0";

    const handleNext = () => {
        if (step === "amount" && amount) {
            setStep("address");
        } else if (step === "address" && recipient) {
            setStep("confirm");
        }
    };

    const handleSend = async () => {
        setIsSending(true);
        try {
            // TODO: Execute actual JPYC transfer
            await new Promise((resolve) => setTimeout(resolve, 2000));
            setStep("complete");
        } catch (error) {
            console.error("Send failed:", error);
        } finally {
            setIsSending(false);
        }
    };

    // Complete state
    if (step === "complete") {
        return (
            <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6">
                <div className="w-20 h-20 bg-[#10B981] rounded-full flex items-center justify-center mb-6">
                    <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                <p className="text-2xl font-bold text-[#1A1A2E] mb-2">送金完了</p>
                <p className="text-[#6B7280] mb-8">¥{formattedAmount} JPYC</p>
                <Link href="/" className="px-8 py-3 bg-[#0033FF] text-white rounded-xl font-medium">
                    ホームに戻る
                </Link>
            </div>
        );
    }

    // Confirm state
    if (step === "confirm") {
        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                    <button onClick={() => setStep("address")} className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">送金確認</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6">
                    <p className="text-5xl font-bold text-[#1A1A2E] mb-2">¥{formattedAmount}</p>
                    <p className="text-sm text-[#6B7280] mb-8">JPYC</p>

                    <div className="w-full max-w-sm bg-[#F5F7FA] rounded-xl p-4 mb-8">
                        <p className="text-sm text-[#6B7280] mb-1">送金先</p>
                        <p className="text-sm text-[#1A1A2E] font-mono break-all">{recipient}</p>
                    </div>
                </div>

                <div className="px-6 pb-8">
                    <button
                        onClick={handleSend}
                        disabled={isSending}
                        className="w-full py-4 bg-[#0033FF] text-white rounded-xl font-semibold text-lg
                       disabled:opacity-50 active:scale-[0.98] transition-all"
                    >
                        {isSending ? "送金中..." : "送金する"}
                    </button>
                </div>
            </div>
        );
    }

    // Address input state
    if (step === "address") {
        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                    <button onClick={() => setStep("amount")} className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">送金先</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-8">
                    <p className="text-sm text-[#6B7280] mb-2">送金額</p>
                    <p className="text-2xl font-bold text-[#1A1A2E] mb-6">¥{formattedAmount} JPYC</p>

                    <label className="block text-sm text-[#6B7280] mb-2">
                        ウォレットアドレス
                    </label>
                    <input
                        type="text"
                        value={recipient}
                        onChange={(e) => setRecipient(e.target.value)}
                        placeholder="0x..."
                        className="w-full px-4 py-3 bg-[#F5F7FA] rounded-xl text-[#1A1A2E] 
                       placeholder-[#6B7280] outline-none focus:ring-2 focus:ring-[#0033FF]"
                    />
                </div>

                <div className="px-6 pb-8">
                    <button
                        onClick={handleNext}
                        disabled={!recipient || recipient.length < 42}
                        className="w-full py-4 bg-[#0033FF] text-white rounded-xl font-semibold text-lg
                       disabled:opacity-30 active:scale-[0.98] transition-all"
                    >
                        次へ
                    </button>
                </div>
            </div>
        );
    }

    // Amount input state (default)
    return (
        <div className="min-h-screen bg-white flex flex-col">
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#F5F7FA]">
                <Link href="/" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <h1 className="text-lg font-bold text-[#1A1A2E]">送金</h1>
                <div className="w-10" />
            </header>

            <div className="flex-1 flex flex-col items-center justify-center px-6">
                <p className="text-sm text-[#6B7280] mb-2">送金額</p>
                <p className="text-5xl font-bold text-[#1A1A2E]">¥{formattedAmount}</p>
            </div>

            <div className="px-6 pb-8">
                <div className="flex gap-3">
                    <div className="flex-1">
                        <NumPad value={amount} onChange={setAmount} />
                    </div>
                    <button
                        onClick={handleNext}
                        disabled={!amount || amount === "0"}
                        className="w-24 bg-[#0033FF] text-white rounded-xl font-semibold text-lg
                       disabled:opacity-30 active:scale-[0.98] transition-all"
                    >
                        次へ
                    </button>
                </div>
            </div>
        </div>
    );
}
