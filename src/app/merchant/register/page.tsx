"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized, useIsSignedIn } from "@coinbase/cdp-hooks";
import NumPad from "@/components/NumPad";
import { useRefund, useMerchantRegistration } from "@/hooks/usePayment";
import { getMerchantRegistrationStatus, canRefundPayment, formatJPYC, parseJPYC, MerchantRegistrationStatus } from "@/lib/onchain";
import { CHAIN_IDS, CHAIN_NAMES, QR_EXPIRY_MS } from "@/lib/constants";
import QRCode from "react-qr-code";

type Mode = "input" | "qr" | "refund" | "setup";

interface RegistrationStep {
    chainId: number;
    chainName: string;
    isRegistered: boolean;
    isLoading: boolean;
    error: string | null;
}

export default function RegisterPage() {
    const { isInitialized } = useIsInitialized();
    const { isSignedIn } = useIsSignedIn();
    const { evmAddress } = useEvmAddress();
    const { executeRefund, isPending: isRefunding } = useRefund();
    const { registerMerchant, isPending: isRegistering } = useMerchantRegistration();

    const [mode, setMode] = useState<Mode>("input");
    const [amount, setAmount] = useState("");
    const [refundId, setRefundId] = useState("");
    const [merchantName, setMerchantName] = useState("");
    const [paymentUrl, setPaymentUrl] = useState("");
    const [expiryTimer, setExpiryTimer] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [activeChainId, setActiveChainId] = useState<number>(CHAIN_IDS.SEPOLIA);

    // Registration status for each chain
    const [registrationSteps, setRegistrationSteps] = useState<RegistrationStep[]>([
        { chainId: CHAIN_IDS.SEPOLIA, chainName: "Sepolia", isRegistered: false, isLoading: false, error: null },
        { chainId: CHAIN_IDS.AMOY, chainName: "Amoy", isRegistered: false, isLoading: false, error: null },
    ]);

    // Is fully registered on all chains?
    const isFullyRegistered = registrationSteps.every(step => step.isRegistered);

    // Check merchant registration on mount
    const checkRegistration = useCallback(async () => {
        if (!evmAddress) return;

        setIsLoading(true);
        try {
            // Check on-chain registration for all chains
            const status = await getMerchantRegistrationStatus(evmAddress);

            setRegistrationSteps(prev => prev.map(step => ({
                ...step,
                isRegistered: status[step.chainId as keyof MerchantRegistrationStatus] as boolean || false,
            })));

            // Check DB for merchant name
            const res = await fetch(`/api/merchants?address=${evmAddress}`);
            if (res.ok) {
                const data = await res.json();
                if (data.merchant?.name) {
                    setMerchantName(data.merchant.name);
                }
            }

            // If not fully registered, show setup
            if (!status.isFullyRegistered) {
                setMode("setup");
            }
        } catch (err) {
            console.error("Error checking registration:", err);
        } finally {
            setIsLoading(false);
        }
    }, [evmAddress]);

    useEffect(() => {
        if (isInitialized && evmAddress) {
            checkRegistration();
        }
    }, [isInitialized, evmAddress, checkRegistration]);

    // Format amount with commas
    const formattedAmount = useMemo(() => {
        if (!amount) return "0";
        return parseInt(amount).toLocaleString();
    }, [amount]);

    // Create payment request
    const handleConfirm = async () => {
        if (!amount || amount === "0" || !evmAddress) return;

        setError(null);

        try {
            const amountWei = parseJPYC(amount).toString();

            const res = await fetch("/api/payment-request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    chainId: activeChainId,
                    merchant: evmAddress,
                    merchantName: merchantName || "店舗",
                    merchantIcon: "🏪",
                    amount: amountWei,
                }),
            });

            if (!res.ok) {
                const data = await res.json();
                setError(data.error || "決済リクエストの作成に失敗しました");
                return;
            }

            const data = await res.json();

            // Generate QR URL
            const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
            const url = `${baseUrl}/pay?r=${data.requestId}&t=${data.token}`;
            setPaymentUrl(url);

            // Start expiry timer
            setExpiryTimer(Math.floor(QR_EXPIRY_MS / 1000));

            setMode("qr");
        } catch (err) {
            setError("決済リクエストの作成に失敗しました");
        }
    };

    // Expiry countdown
    useEffect(() => {
        if (mode !== "qr" || expiryTimer <= 0) return;

        const interval = setInterval(() => {
            setExpiryTimer((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [mode, expiryTimer]);

    const handleBack = () => {
        if (mode === "qr") {
            setMode("input");
            setAmount("");
            setPaymentUrl("");
        } else if (mode === "refund") {
            setMode("input");
            setRefundId("");
        }
    };

    // Register on a specific chain
    const handleRegisterOnChain = async (chainId: number) => {
        if (!merchantName || !evmAddress) return;

        // Update loading state for this chain
        setRegistrationSteps(prev => prev.map(step =>
            step.chainId === chainId ? { ...step, isLoading: true, error: null } : step
        ));

        try {
            const result = await registerMerchant(merchantName, undefined, chainId);

            if (result.success) {
                // Update registration status
                setRegistrationSteps(prev => prev.map(step =>
                    step.chainId === chainId ? { ...step, isRegistered: true, isLoading: false } : step
                ));

                // Check if all chains are now registered
                const allRegistered = registrationSteps.every(step =>
                    step.chainId === chainId ? true : step.isRegistered
                );

                if (allRegistered) {
                    // Update DB with full registration
                    await fetch("/api/merchants", {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            address: evmAddress,
                            isFullyRegistered: true,
                        }),
                    });
                    setMode("input");
                }
            } else {
                setRegistrationSteps(prev => prev.map(step =>
                    step.chainId === chainId ? { ...step, isLoading: false, error: result.error || "登録に失敗しました" } : step
                ));
            }
        } catch (err) {
            setRegistrationSteps(prev => prev.map(step =>
                step.chainId === chainId ? { ...step, isLoading: false, error: "登録に失敗しました" } : step
            ));
        }
    };

    const handleRefundSubmit = async () => {
        if (!refundId) return;

        setError(null);

        // Check if refund is allowed
        const canRefund = await canRefundPayment(refundId, activeChainId);
        if (!canRefund) {
            setError("この取引は返金できません（72時間経過済み）");
            return;
        }

        const result = await executeRefund(refundId, activeChainId);

        if (result.success) {
            setMode("input");
            setRefundId("");
        } else {
            setError(result.error || "返金に失敗しました");
        }
    };

    // Not signed in
    if (!isSignedIn) {
        return null; // AuthGuard will handle this
    }

    // Loading state
    if (!isInitialized || isLoading) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
            </div>
        );
    }

    // Setup mode (registration required)
    if (mode === "setup") {
        const completedSteps = registrationSteps.filter(s => s.isRegistered).length;
        const totalSteps = registrationSteps.length;

        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/merchant" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">店舗登録</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-8">
                    {/* Progress */}
                    <div className="mb-6">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm text-[#6B7280]">登録状況</span>
                            <span className="text-sm font-medium text-[#1A1A2E]">{completedSteps}/{totalSteps} 完了</span>
                        </div>
                        <div className="w-full h-2 bg-[#F5F7FA] rounded-full overflow-hidden">
                            <div
                                className="h-full bg-[#0033FF] transition-all duration-500"
                                style={{ width: `${(completedSteps / totalSteps) * 100}%` }}
                            />
                        </div>
                    </div>

                    <p className="text-sm text-[#6B7280] mb-6">
                        JPYC PAYで決済を受け付けるには、すべてのチェーンでの店舗登録が必要です。
                    </p>

                    {/* Merchant Name Input */}
                    <div className="mb-6">
                        <label className="block text-sm font-medium text-[#6B7280] mb-2">
                            店舗名
                        </label>
                        <input
                            type="text"
                            value={merchantName}
                            onChange={(e) => setMerchantName(e.target.value)}
                            placeholder="例: カフェABC"
                            className="w-full px-4 py-3 bg-[#F5F7FA] rounded-xl border-none focus:ring-2 focus:ring-[#0033FF]"
                        />
                    </div>

                    {/* Chain Registration Steps */}
                    <div className="space-y-4">
                        {registrationSteps.map((step) => (
                            <div
                                key={step.chainId}
                                className={`p-4 rounded-xl border-2 ${step.isRegistered
                                        ? "border-[#10B981] bg-green-50"
                                        : "border-[#E5E7EB] bg-white"
                                    }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        {step.isRegistered ? (
                                            <div className="w-6 h-6 bg-[#10B981] rounded-full flex items-center justify-center">
                                                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                </svg>
                                            </div>
                                        ) : (
                                            <div className="w-6 h-6 bg-[#E5E7EB] rounded-full flex items-center justify-center">
                                                <span className="text-xs text-[#6B7280]">
                                                    {registrationSteps.indexOf(step) + 1}
                                                </span>
                                            </div>
                                        )}
                                        <span className="font-medium text-[#1A1A2E]">{step.chainName}</span>
                                    </div>

                                    {step.isRegistered ? (
                                        <span className="text-sm text-[#10B981]">登録済み ✓</span>
                                    ) : (
                                        <button
                                            onClick={() => handleRegisterOnChain(step.chainId)}
                                            disabled={!merchantName || step.isLoading || isRegistering}
                                            className="px-4 py-2 bg-[#0033FF] text-white text-sm rounded-lg font-medium
                                                     disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {step.isLoading ? "登録中..." : "登録"}
                                        </button>
                                    )}
                                </div>

                                {step.error && (
                                    <p className="text-sm text-red-500 mt-2">{step.error}</p>
                                )}
                            </div>
                        ))}
                    </div>

                    <p className="text-xs text-[#9CA3AF] mt-6 text-center">
                        ※ 各チェーンでの登録にはガス代がかかります
                    </p>
                </div>
            </div>
        );
    }

    // QR Display Screen
    if (mode === "qr") {
        const minutes = Math.floor(expiryTimer / 60);
        const seconds = expiryTimer % 60;
        const isExpired = expiryTimer <= 0;

        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4">
                    <button onClick={handleBack} className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <span className={`text-sm ${isExpired ? "text-[#EF4444]" : "text-[#6B7280]"}`}>
                        {isExpired ? "期限切れ" : `${minutes}:${seconds.toString().padStart(2, "0")}`}
                    </span>
                    <div className="w-10" />
                </header>

                <div className="flex-1 flex flex-col items-center justify-center px-6">
                    <div className="flex items-center gap-3 mb-6">
                        <span className="text-4xl">🏪</span>
                        <h2 className="text-xl font-bold text-[#1A1A2E]">{merchantName || "店舗"}</h2>
                    </div>

                    <p className="text-4xl font-bold text-[#1A1A2E] mb-8">
                        ¥{formattedAmount}
                    </p>

                    {isExpired ? (
                        <div className="p-6 bg-[#FEF2F2] rounded-2xl">
                            <p className="text-[#DC2626] text-center">
                                QRコードの有効期限が切れました。<br />
                                戻って新しいリクエストを作成してください。
                            </p>
                        </div>
                    ) : (
                        <div className="p-6 bg-white rounded-2xl shadow-lg">
                            <QRCode value={paymentUrl} size={200} />
                        </div>
                    )}

                    <p className="text-sm text-[#6B7280] mt-6 text-center">
                        {CHAIN_NAMES[activeChainId]} で決済
                    </p>
                </div>
            </div>
        );
    }

    // Refund mode
    if (mode === "refund") {
        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4">
                    <button onClick={handleBack} className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">返金</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-8">
                    {error && (
                        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                            <p className="text-sm text-red-600">{error}</p>
                        </div>
                    )}

                    <div className="mb-6">
                        <label className="block text-sm font-medium text-[#6B7280] mb-2">
                            決済ID
                        </label>
                        <input
                            type="text"
                            value={refundId}
                            onChange={(e) => setRefundId(e.target.value)}
                            placeholder="0x..."
                            className="w-full px-4 py-3 bg-[#F5F7FA] rounded-xl border-none focus:ring-2 focus:ring-[#0033FF] font-mono text-sm"
                        />
                    </div>

                    <button
                        onClick={handleRefundSubmit}
                        disabled={!refundId || isRefunding}
                        className="w-full py-4 bg-[#EF4444] text-white rounded-xl font-semibold
                                 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isRefunding ? "返金処理中..." : "返金を実行"}
                    </button>

                    <p className="text-xs text-[#9CA3AF] mt-4 text-center">
                        返金は決済から72時間以内のみ可能です
                    </p>
                </div>
            </div>
        );
    }

    // Main input mode
    return (
        <div className="min-h-screen bg-white flex flex-col">
            <header className="flex items-center justify-between px-4 py-4">
                <Link href="/merchant" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <div className="flex items-center gap-2">
                    <span className="text-lg">🏪</span>
                    <h1 className="text-lg font-bold text-[#1A1A2E]">{merchantName || "店舗"}</h1>
                </div>
                <button
                    onClick={() => setMode("refund")}
                    className="p-2 -mr-2 text-[#6B7280]"
                    title="返金"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                    </svg>
                </button>
            </header>

            <div className="flex-1 flex flex-col">
                {/* Chain Selector */}
                <div className="px-6 py-4 flex gap-2">
                    {registrationSteps.filter(s => s.isRegistered).map((step) => (
                        <button
                            key={step.chainId}
                            onClick={() => setActiveChainId(step.chainId)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeChainId === step.chainId
                                    ? "bg-[#0033FF] text-white"
                                    : "bg-[#F5F7FA] text-[#6B7280]"
                                }`}
                        >
                            {step.chainName}
                        </button>
                    ))}
                </div>

                {/* Amount Display */}
                <div className="px-6 py-8 text-center">
                    <p className="text-5xl font-bold text-[#1A1A2E]">
                        ¥{formattedAmount}
                    </p>
                </div>

                {error && (
                    <div className="mx-6 mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                        <p className="text-sm text-red-600 text-center">{error}</p>
                    </div>
                )}

                {/* NumPad */}
                <div className="flex-1 flex items-end px-6 pb-8">
                    <NumPad
                        value={amount}
                        onChange={setAmount}
                        onConfirm={handleConfirm}
                        confirmText="QRコードを生成"
                        maxLength={8}
                    />
                </div>
            </div>
        </div>
    );
}
