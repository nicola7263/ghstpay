"use client";

import { useState, useMemo, useEffect, useCallback, ReactNode } from "react";
import Link from "next/link";
import { useEvmAddress, useIsInitialized, useIsSignedIn } from "@coinbase/cdp-hooks";
import NumPad from "@/components/NumPad";
import { DesktopSidebar } from "@/components/DesktopSidebar";
import { useRefund, useMerchantRegistration, usePaymentRequest } from "@/hooks/usePayment";
import { getMerchantRegistrationStatus, canRefundPayment, parseKAS, MerchantRegistrationStatus } from "@/lib/onchain";
import { CHAIN_IDS, CHAIN_NAMES, QR_EXPIRY_MS, NATIVE_TOKEN_SYMBOL } from "@/lib/constants";
import { keccak256, encodePacked } from "viem";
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
    const { createOnChainRequest, isPending: isIssuingOnChain, error: onChainError } = usePaymentRequest();

    const [mode, setMode] = useState<Mode>("input");
    const [amount, setAmount] = useState("");
    const [refundId, setRefundId] = useState("");
    const [merchantName, setMerchantName] = useState("");
    const [paymentUrl, setPaymentUrl] = useState("");
    const [expiryTimer, setExpiryTimer] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [activeChainId, setActiveChainId] = useState<number>(CHAIN_IDS.KASPLEX);

    const [registrationSteps, setRegistrationSteps] = useState<RegistrationStep[]>([
        { chainId: CHAIN_IDS.KASPLEX, chainName: CHAIN_NAMES[CHAIN_IDS.KASPLEX], isRegistered: false, isLoading: false, error: null },
        { chainId: CHAIN_IDS.IGRA, chainName: CHAIN_NAMES[CHAIN_IDS.IGRA], isRegistered: false, isLoading: false, error: null },
    ]);


    const checkRegistration = useCallback(async () => {
        if (!evmAddress) return;

        setIsLoading(true);
        try {
            const status = await getMerchantRegistrationStatus(evmAddress);

            setRegistrationSteps(prev => prev.map(step => ({
                ...step,
                isRegistered: status[step.chainId as keyof MerchantRegistrationStatus] as boolean || false,
            })));

            const res = await fetch(`/api/merchants?address=${evmAddress}`);
            if (res.ok) {
                const data = await res.json();
                if (data.merchant?.name) {
                    setMerchantName(data.merchant.name);
                }
            }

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

    const formattedAmount = useMemo(() => {
        if (!amount) return "0";
        return parseInt(amount).toLocaleString();
    }, [amount]);

    const handleConfirm = async () => {
        if (!amount || amount === "0" || !evmAddress) return;

        setError(null);

        try {
            const amountWei = parseKAS(amount).toString();
            const requestId = `req_${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
            const paymentId = keccak256(encodePacked(["string"], [requestId]));

            const expiresAtMs = Date.now() + QR_EXPIRY_MS;
            const expiresAtSec = Math.floor(expiresAtMs / 1000);

            const onChainResult = await createOnChainRequest({
                paymentId,
                chainId: activeChainId,
                amount: BigInt(amountWei),
                expiresAt: expiresAtSec,
            });

            if (!onChainResult.success) {
                setError(onChainResult.error || "オンチェーン発行に失敗しました");
                return;
            }

            const res = await fetch("/api/payment-request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    chainId: activeChainId,
                    merchant: evmAddress,
                    merchantName: merchantName || "店舗",
                    merchantIcon: "🏪",
                    amount: amountWei,
                    requestId,
                    paymentId,
                    expiresAt: expiresAtMs,
                }),
            });

            if (!res.ok) {
                const data = await res.json();
                setError(data.error || "決済リクエストの作成に失敗しました");
                return;
            }

            const data = await res.json();

            const baseUrl = typeof window !== "undefined" ? window.location.origin : "";
            const url = `${baseUrl}/pay?r=${data.requestId}&t=${data.token}`;
            setPaymentUrl(url);

            setExpiryTimer(Math.floor(QR_EXPIRY_MS / 1000));
            setMode("qr");
        } catch (err) {
            setError("決済リクエストの作成に失敗しました");
        }
    };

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

    const handleRegisterOnChain = async (chainId: number) => {
        if (!merchantName || !evmAddress) return;

        setRegistrationSteps(prev => prev.map(step =>
            step.chainId === chainId ? { ...step, isLoading: true, error: null } : step
        ));

        try {
            const result = await registerMerchant(merchantName, undefined, chainId);

            if (result.success) {
                setRegistrationSteps(prev => prev.map(step =>
                    step.chainId === chainId ? { ...step, isRegistered: true, isLoading: false } : step
                ));

                const allRegistered = registrationSteps.every(step =>
                    step.chainId === chainId ? true : step.isRegistered
                );

                if (allRegistered) {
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

    const registeredChains = registrationSteps.filter(step => step.isRegistered);

    const renderShell = (mobile: ReactNode, desktop: ReactNode) => (
        <div className="min-h-screen bg-[#F5F6FA]">
            <div className="lg:hidden">{mobile}</div>
            <div className="hidden lg:grid lg:grid-cols-[240px_1fr] lg:gap-6 lg:p-6">
                <DesktopSidebar active="merchant" />
                <main className="space-y-6">{desktop}</main>
            </div>
        </div>
    );

    if (!isSignedIn) {
        return null;
    }

    if (!isInitialized || isLoading) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
            </div>
        );
    }

    if (mode === "setup") {
        const completedSteps = registrationSteps.filter(s => s.isRegistered).length;
        const totalSteps = registrationSteps.length;

        const setupBody = (
            <>
                <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-[#98A2B3]">登録状況</span>
                        <span className="text-sm font-medium text-[#0F172A]">{completedSteps}/{totalSteps} 完了</span>
                    </div>
                    <div className="w-full h-2 bg-white/70 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-[#d8ff6a] transition-all duration-500"
                            style={{ width: `${(completedSteps / totalSteps) * 100}%` }}
                        />
                    </div>
                </div>

                <p className="text-sm text-[#6B7280] mb-6">
                    GhstPayで決済を受け付けるには、すべてのチェーンでの店舗登録が必要です。
                </p>

                <div className="mb-6">
                    <label className="block text-sm font-medium text-[#6B7280] mb-2">店舗名</label>
                    <input
                        type="text"
                        value={merchantName}
                        onChange={(e) => setMerchantName(e.target.value)}
                        placeholder="例: カフェABC"
                        className="w-full px-4 py-3 bg-white rounded-xl border-none focus:ring-2 focus:ring-[#d8ff6a]"
                    />
                </div>

                <div className="space-y-4">
                    {registrationSteps.map((step) => (
                        <div
                            key={step.chainId}
                            className={`p-4 rounded-xl border-2 ${step.isRegistered
                                ? "border-[#12B76A] bg-[#ECFDF3]"
                                : "border-[#E6E8F0] bg-white"}`}
                        >
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    {step.isRegistered ? (
                                        <div className="w-6 h-6 bg-[#12B76A] rounded-full flex items-center justify-center">
                                            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                            </svg>
                                        </div>
                                    ) : (
                                        <div className="w-6 h-6 bg-[#F1F3F8] rounded-full flex items-center justify-center">
                                            <span className="text-xs text-[#98A2B3]">
                                                {registrationSteps.indexOf(step) + 1}
                                            </span>
                                        </div>
                                    )}
                                    <span className="font-medium text-[#0F172A]">{step.chainName}</span>
                                </div>

                                {step.isRegistered ? (
                                    <span className="text-sm text-[#12B76A]">登録済み ✓</span>
                                ) : (
                                    <button
                                        onClick={() => handleRegisterOnChain(step.chainId)}
                                        disabled={!merchantName || step.isLoading || isRegistering}
                                        className="px-4 py-2 bg-[#d8ff6a] text-[#0F172A] text-sm rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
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

                <p className="text-xs text-[#98A2B3] mt-6 text-center">
                    ※ 各チェーンでの登録にはガス代がかかります
                </p>
            </>
        );

        return renderShell(
            (
                <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                    <header className="flex items-center justify-between px-4 py-4">
                        <Link href="/merchant" className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </Link>
                        <h1 className="text-lg font-semibold text-[#0F172A]">店舗登録</h1>
                        <div className="w-10" />
                    </header>
                    <div className="flex-1 px-6 py-8">{setupBody}</div>
                </div>
            ),
            (
                <div className="max-w-2xl">
                    <h1 className="text-xl font-semibold text-[#0F172A] mb-4">店舗登録</h1>
                    <div className="ghst-card p-8">{setupBody}</div>
                </div>
            )
        );
    }

    if (mode === "qr") {
        const minutes = Math.floor(expiryTimer / 60);
        const seconds = expiryTimer % 60;
        const isExpired = expiryTimer <= 0;

        const qrBody = (
            <>
                <div className="flex items-center gap-3 mb-6">
                    <span className="text-4xl">🏪</span>
                    <h2 className="text-xl font-bold text-[#0F172A]">{merchantName || "店舗"}</h2>
                </div>

                <p className="text-4xl font-bold text-[#0F172A] mb-2">{formattedAmount}</p>
                <p className="text-sm text-[#6B7280] mb-6">{NATIVE_TOKEN_SYMBOL}</p>

                {isExpired ? (
                    <div className="p-6 bg-red-50 rounded-2xl">
                        <p className="text-[#F04438] text-center">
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
                {onChainError && (
                    <p className="text-xs text-[#F04438] mt-3 text-center">
                        {onChainError}
                    </p>
                )}
            </>
        );

        return renderShell(
            (
                <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                    <header className="flex items-center justify-between px-4 py-4">
                        <button onClick={handleBack} className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <span className={`text-sm ${isExpired ? "text-[#F04438]" : "text-[#6B7280]"}`}>
                            {isExpired ? "期限切れ" : `${minutes}:${seconds.toString().padStart(2, "0")}`}
                        </span>
                        <div className="w-10" />
                    </header>
                    <div className="flex-1 flex flex-col items-center justify-center px-6">{qrBody}</div>
                </div>
            ),
            (
                <div className="max-w-xl">
                    <div className="flex items-center justify-between mb-4">
                        <h1 className="text-xl font-semibold text-[#0F172A]">QR決済</h1>
                        <span className={`text-sm ${isExpired ? "text-[#F04438]" : "text-[#6B7280]"}`}>
                            {isExpired ? "期限切れ" : `${minutes}:${seconds.toString().padStart(2, "0")}`}
                        </span>
                    </div>
                    <div className="ghst-card p-8 flex flex-col items-center">{qrBody}</div>
                </div>
            )
        );
    }

    if (mode === "refund") {
        const refundForm = (
            <>
                {error && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                        <p className="text-sm text-[#F04438]">{error}</p>
                    </div>
                )}

                <div className="mb-6">
                    <label className="block text-sm font-medium text-[#6B7280] mb-2">決済ID</label>
                    <input
                        type="text"
                        value={refundId}
                        onChange={(e) => setRefundId(e.target.value)}
                        placeholder="payment_id"
                        className="w-full px-4 py-3 bg-white rounded-xl border-none focus:ring-2 focus:ring-[#d8ff6a] font-mono text-sm"
                    />
                </div>

                <button
                    onClick={handleRefundSubmit}
                    disabled={!refundId || isRefunding}
                    className="w-full py-4 bg-[#F04438] text-white rounded-xl font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {isRefunding ? "返金処理中..." : "返金を実行"}
                </button>

                <p className="text-xs text-[#98A2B3] mt-4 text-center">
                    返金は決済から72時間以内のみ可能です
                </p>
            </>
        );

        return renderShell(
            (
                <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                    <header className="flex items-center justify-between px-4 py-4">
                        <button onClick={handleBack} className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <h1 className="text-lg font-semibold text-[#0F172A]">返金</h1>
                        <div className="w-10" />
                    </header>
                    <div className="flex-1 px-6 py-8">{refundForm}</div>
                </div>
            ),
            (
                <div className="max-w-xl">
                    <h1 className="text-xl font-semibold text-[#0F172A] mb-4">返金</h1>
                    <div className="ghst-card p-8">{refundForm}</div>
                </div>
            )
        );
    }

    const inputBody = (
        <>
            <div className="px-6 py-4 flex gap-2 flex-wrap">
                {registeredChains.map((step) => (
                    <button
                        key={step.chainId}
                        onClick={() => setActiveChainId(step.chainId)}
                        className={`px-4 py-2 rounded-full text-xs font-semibold ${activeChainId === step.chainId
                            ? "bg-[#d8ff6a] text-[#0F172A]"
                            : "bg-white text-[#6B7280]"}`}
                    >
                        {step.chainName}
                    </button>
                ))}
            </div>

            <div className="px-6 py-8 text-center">
                <p className="text-5xl font-semibold text-[#0F172A]">{formattedAmount}</p>
                <p className="text-sm text-[#98A2B3] mt-2">{NATIVE_TOKEN_SYMBOL}</p>
            </div>

            {error && (
                <div className="mx-6 mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <p className="text-sm text-[#F04438] text-center">{error}</p>
                </div>
            )}

            <div className="flex-1 flex items-end px-6 pb-8">
                <NumPad
                    value={amount}
                    onChange={setAmount}
                    onConfirm={handleConfirm}
                    confirmText={isIssuingOnChain ? "オンチェーン発行中..." : "QRコードを生成"}
                    maxLength={8}
                />
            </div>
        </>
    );

    return renderShell(
        (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                <header className="flex items-center justify-between px-4 py-4">
                    <Link href="/merchant" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </Link>
                    <div className="flex items-center gap-2">
                        <span className="text-lg">🏪</span>
                        <h1 className="text-lg font-semibold text-[#0F172A]">{merchantName || "店舗"}</h1>
                    </div>
                    <button
                        onClick={() => setMode("refund")}
                        className="p-2 -mr-2 text-[#98A2B3]"
                        title="返金"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                        </svg>
                    </button>
                </header>
                <div className="flex-1 flex flex-col">{inputBody}</div>
            </div>
        ),
        (
            <div className="max-w-2xl">
                <div className="flex items-center justify-between mb-4">
                    <h1 className="text-xl font-semibold text-[#0F172A]">決済QRの発行</h1>
                    <button onClick={() => setMode("refund")} className="px-4 py-2 ghst-btn-ghost">返金</button>
                </div>
                <div className="ghst-card p-6">{inputBody}</div>
            </div>
        )
    );
}
