"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized } from "@coinbase/cdp-hooks";
import NumPad from "@/components/NumPad";
import { useRefund, useMerchantRegistration } from "@/hooks/usePayment";
import { isMerchantRegistered, canRefundPayment, formatJPYC, parseJPYC } from "@/lib/onchain";
import { CHAIN_IDS, CHAIN_NAMES, QR_EXPIRY_MS } from "@/lib/constants";
import QRCode from "react-qr-code";

type Mode = "input" | "qr" | "refund" | "setup";

export default function RegisterPage() {
    const { isInitialized } = useIsInitialized();
    const { evmAddress } = useEvmAddress();
    const { executeRefund, isPending: isRefunding } = useRefund();
    const { registerMerchant, isPending: isRegistering } = useMerchantRegistration();

    const [mode, setMode] = useState<Mode>("input");
    const [amount, setAmount] = useState("");
    const [refundId, setRefundId] = useState("");
    const [isRegistered, setIsRegistered] = useState(false);
    const [merchantName, setMerchantName] = useState("");
    const [chainId, setChainId] = useState<number>(CHAIN_IDS.SEPOLIA);
    const [paymentUrl, setPaymentUrl] = useState("");
    const [expiryTimer, setExpiryTimer] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Check merchant registration on mount
    useEffect(() => {
        if (isInitialized && evmAddress) {
            checkRegistration();
        }
    }, [isInitialized, evmAddress]);

    const checkRegistration = async () => {
        if (!evmAddress) return;

        setIsLoading(true);
        try {
            // Check on-chain registration
            const registered = await isMerchantRegistered(evmAddress, chainId);
            setIsRegistered(registered);

            // Check DB for merchant name
            const res = await fetch(`/api/merchants?address=${evmAddress}`);
            if (res.ok) {
                const data = await res.json();
                if (data.merchant?.name) {
                    setMerchantName(data.merchant.name);
                }
            }

            if (!registered) {
                setMode("setup");
            }
        } catch (err) {
            console.error("Error checking registration:", err);
        } finally {
            setIsLoading(false);
        }
    };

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
                    chainId,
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

    const handleSetupComplete = async () => {
        if (!merchantName || !evmAddress) return;

        setError(null);

        const result = await registerMerchant(merchantName, undefined, chainId);

        if (result.success) {
            setIsRegistered(true);
            setMode("input");
        } else {
            setError(result.error || "店舗登録に失敗しました");
        }
    };

    const handleRefundSubmit = async () => {
        if (!refundId) return;

        setError(null);

        // Check if refund is allowed
        const canRefund = await canRefundPayment(refundId, chainId);
        if (!canRefund) {
            setError("この取引は返金できません（72時間経過済み）");
            return;
        }

        const result = await executeRefund(refundId, chainId);

        if (result.success) {
            setMode("input");
            setRefundId("");
        } else {
            setError(result.error || "返金に失敗しました");
        }
    };

    // Loading state
    if (!isInitialized || isLoading) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
            </div>
        );
    }

    // Setup mode (first-time registration)
    if (mode === "setup") {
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
                    <p className="text-sm text-[#6B7280] mb-6">
                        JPYC PAYで決済を受け付けるには、店舗登録が必要です。
                    </p>

                    {error && (
                        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                            <p className="text-sm text-red-600">{error}</p>
                        </div>
                    )}

                    <div className="space-y-4">
                        <div>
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

                        <div>
                            <label className="block text-sm font-medium text-[#6B7280] mb-2">
                                ネットワーク
                            </label>
                            <select
                                value={chainId}
                                onChange={(e) => setChainId(parseInt(e.target.value))}
                                className="w-full px-4 py-3 bg-[#F5F7FA] rounded-xl border-none focus:ring-2 focus:ring-[#0033FF]"
                            >
                                <option value={CHAIN_IDS.SEPOLIA}>Sepolia (テスト)</option>
                                <option value={CHAIN_IDS.ETHEREUM}>Ethereum</option>
                                <option value={CHAIN_IDS.POLYGON}>Polygon</option>
                            </select>
                        </div>
                    </div>

                    <div className="mt-8">
                        <button
                            onClick={handleSetupComplete}
                            disabled={!merchantName || isRegistering}
                            className="w-full py-4 bg-[#0033FF] text-white rounded-xl font-semibold
                         disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isRegistering ? "登録中..." : "店舗を登録"}
                        </button>
                    </div>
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
                        <span className="text-xl font-medium text-[#1A1A2E]">{merchantName || "店舗"}</span>
                    </div>

                    <p className="text-4xl font-bold text-[#1A1A2E] mb-2">¥{formattedAmount}</p>
                    <p className="text-sm text-[#6B7280] mb-8">JPYCでお支払い</p>

                    {/* QR Code */}
                    <div className={`p-4 bg-white rounded-2xl shadow-lg mb-6 ${isExpired ? "opacity-50" : ""}`}>
                        {paymentUrl ? (
                            <QRCode value={paymentUrl} size={200} />
                        ) : (
                            <div className="w-[200px] h-[200px] bg-[#F5F7FA] flex items-center justify-center">
                                <p className="text-[#6B7280]">読み込み中...</p>
                            </div>
                        )}
                    </div>

                    <p className="text-xs text-[#6B7280]">{CHAIN_NAMES[chainId]}</p>
                </div>
            </div>
        );
    }

    // Refund Mode
    if (mode === "refund") {
        return (
            <div className="min-h-screen bg-white flex flex-col">
                <header className="flex items-center justify-between px-4 py-4">
                    <button onClick={handleBack} className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-bold text-[#DC2626]">返金</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-8">
                    <p className="text-sm text-[#6B7280] mb-4">
                        返金する取引のPayment IDを入力してください（72時間以内の取引のみ）
                    </p>

                    {error && (
                        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                            <p className="text-sm text-red-600">{error}</p>
                        </div>
                    )}

                    <input
                        type="text"
                        value={refundId}
                        onChange={(e) => setRefundId(e.target.value)}
                        placeholder="Payment ID (0x...)"
                        className="w-full px-4 py-3 bg-[#F5F7FA] rounded-xl mb-4 border-none focus:ring-2 focus:ring-[#DC2626]"
                    />

                    <button
                        onClick={handleRefundSubmit}
                        disabled={!refundId || isRefunding}
                        className="w-full py-4 bg-[#DC2626] text-white rounded-xl font-semibold
                       disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isRefunding ? "処理中..." : "返金を実行"}
                    </button>

                    <div className="mt-6">
                        <Link
                            href="/history"
                            className="block w-full py-4 bg-[#F5F7FA] text-center rounded-xl text-[#1A1A2E] font-medium"
                        >
                            取引履歴から選択
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // Input Mode (Default)
    return (
        <div className="min-h-screen bg-white flex flex-col">
            <header className="flex items-center justify-between px-4 py-4">
                <Link href="/merchant" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#1A1A2E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>
                <button
                    onClick={() => setMode("refund")}
                    className="px-3 py-1.5 text-sm text-[#DC2626] font-medium rounded-lg hover:bg-red-50"
                >
                    返金
                </button>
            </header>

            <div className="flex-1 flex flex-col items-center justify-center px-6">
                <p className="text-sm text-[#6B7280] mb-2">JPYCでお支払い</p>
                <p className="text-5xl font-bold text-[#1A1A2E]">¥{formattedAmount}</p>
            </div>

            <div className="px-6 pb-8">
                {error && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                        <p className="text-sm text-red-600">{error}</p>
                    </div>
                )}

                <div className="flex gap-3">
                    <div className="flex-1">
                        <NumPad value={amount} onChange={setAmount} />
                    </div>
                    <button
                        onClick={handleConfirm}
                        disabled={!amount || amount === "0"}
                        className="w-24 bg-[#1A1A2E] text-white rounded-xl font-semibold text-lg
                       disabled:opacity-30 disabled:cursor-not-allowed
                       active:scale-[0.98] transition-all"
                    >
                        確定
                    </button>
                </div>
            </div>
        </div>
    );
}
