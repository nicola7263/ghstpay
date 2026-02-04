"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

type OnboardingStep = 0 | 1 | 2;

const slides = [
    {
        title: "QRコードで\nかんたん支払い",
        description: "お店のQRコードをスキャンするだけ。\nKASでスムーズに決済できます。",
        illustration: "payment",
    },
    {
        title: "友達に送金も\nワンタップで",
        description: "アドレスを入力して送金。\n手数料も格安です。",
        illustration: "send",
    },
    {
        title: "残高管理も\nこれひとつ",
        description: "入出金履歴をかんたん確認。\n日々の支払いを見える化。",
        illustration: "wallet",
    },
];

export default function OnboardingPage() {
    const router = useRouter();
    const [step, setStep] = useState<OnboardingStep>(0);

    const handleNext = () => {
        if (step < 2) {
            setStep((step + 1) as OnboardingStep);
        } else {
            router.push("/login");
        }
    };

    const handleSkip = () => {
        router.push("/login");
    };

    const currentSlide = slides[step];

    return (
        <div className="min-h-screen bg-gradient-to-b from-white to-[#F5F6FA] flex flex-col">
            {/* Skip Button */}
            <div className="flex justify-end px-6 py-4">
                <button
                    onClick={handleSkip}
                    className="text-sm text-[#6B7280] hover:text-[#0F172A]"
                >
                    スキップ
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 flex flex-col items-center justify-center px-8">
                {/* Illustration Area */}
                <div className="w-72 h-72 relative mb-8">
                    {/* Custom illustrations based on step */}
                    <div className="w-full h-full flex items-center justify-center">
                        {currentSlide.illustration === "payment" && (
                            <div className="relative">
                                {/* Shopping bags with QR */}
                                <div className="w-40 h-48 bg-[#0F172A] rounded-2xl transform -rotate-6 shadow-lg flex items-center justify-center">
                                    <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center">
                                        <div className="w-16 h-16 grid grid-cols-3 gap-1">
                                            {[...Array(9)].map((_, i) => (
                                                <div
                                                    key={i}
                                                    className={`${i % 2 === 0 ? "bg-[#1A1A2E]" : "bg-transparent"
                                                        } rounded-sm`}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <div className="absolute -right-8 top-4 w-32 h-40 bg-[#d8ff6a] rounded-2xl transform rotate-12 shadow-lg opacity-80" />
                                <div className="absolute -left-6 top-8 w-28 h-36 bg-[#F1F3F8] rounded-2xl transform -rotate-12 shadow-lg opacity-80" />
                            </div>
                        )}
                        {currentSlide.illustration === "send" && (
                            <div className="relative">
                                <div className="w-32 h-32 bg-[#0F172A] rounded-full shadow-lg flex items-center justify-center">
                                    <svg
                                        className="w-16 h-16 text-white"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                                        />
                                    </svg>
                                </div>
                                <div className="absolute -right-8 -top-4 w-12 h-12 bg-[#12B76A] rounded-full opacity-60" />
                                <div className="absolute -left-6 top-12 w-8 h-8 bg-[#d8ff6a] rounded-full opacity-60" />
                                <div className="absolute right-4 -bottom-6 w-6 h-6 bg-[#F04438] rounded-full opacity-60" />
                            </div>
                        )}
                        {currentSlide.illustration === "wallet" && (
                            <div className="relative">
                                <div className="w-48 h-32 bg-gradient-to-br from-[#0F172A] to-[#111827] rounded-2xl shadow-lg p-4">
                                    <div className="flex justify-between items-start mb-4">
                                        <span className="text-white text-xs opacity-80">残高</span>
                                        <svg
                                            className="w-6 h-6 text-white opacity-80"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                            />
                                        </svg>
                                    </div>
                                    <p className="text-white text-2xl font-bold">12.5</p>
                                    <p className="text-white text-xs opacity-60">KAS</p>
                                </div>
                                <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-white rounded-2xl shadow-lg flex items-center justify-center">
                                    <svg
                                        className="w-10 h-10 text-[#12B76A]"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M5 13l4 4L19 7"
                                        />
                                    </svg>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Title */}
                <h1 className="text-3xl font-bold text-[#0F172A] text-center mb-4 whitespace-pre-line">
                    {currentSlide.title}
                </h1>

                {/* Description */}
                <p className="text-[#6B7280] text-center whitespace-pre-line leading-relaxed">
                    {currentSlide.description}
                </p>
            </div>

            {/* Dots & Buttons */}
            <div className="px-6 pb-12">
                {/* Dots */}
                <div className="flex justify-center gap-2 mb-8">
                    {slides.map((_, i) => (
                        <div
                            key={i}
                            className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-[#0F172A]" : "w-2 bg-[#E6E8F0]"
                                }`}
                        />
                    ))}
                </div>

                {/* Buttons */}
                <div className="space-y-3">
                    <button
                        onClick={() => router.push("/login?mode=register")}
                        className="w-full py-4 border border-[#E6E8F0] text-[#0F172A] rounded-xl font-semibold text-lg
                       hover:bg-[#F1F3F8] active:scale-[0.98] transition-all"
                    >
                        新規登録
                    </button>
                    <button
                        onClick={() => router.push("/login?mode=login")}
                        className="w-full py-4 bg-[#0F172A] text-white rounded-xl font-semibold text-lg
                       hover:bg-[#111827] active:scale-[0.98] transition-all"
                    >
                        ログイン
                    </button>
                </div>
            </div>
        </div>
    );
}
