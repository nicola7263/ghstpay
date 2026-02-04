"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useEvmAddress } from "@coinbase/cdp-hooks";
import { usePayment, ChainOption } from "@/hooks/usePayment";
import { formatKAS } from "@/lib/onchain";
import { CHAIN_NAMES, NATIVE_TOKEN_SYMBOL } from "@/lib/constants";
import { subscribeToPaymentRequest, unsubscribe, PaymentRequestRow } from "@/lib/supabase";
import { RealtimeChannel } from "@supabase/supabase-js";

interface PaymentRequest {
    requestId: string;
    paymentId: string;
    chainId: number;
    merchant: string;
    merchantName: string;
    merchantIcon?: string;
    amount: string;
    fee: string;
    expiresAt: number;
    status: string;
    token?: string;
}

function PayContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { evmAddress } = useEvmAddress();
    const {
        checkBalances,
        selectBestChain,
        executePayment,
        chainOptions,
        isLoadingBalances,
        isPending,
        error: paymentError
    } = usePayment();

    const [paymentRequest, setPaymentRequest] = useState<PaymentRequest | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [step, setStep] = useState<"loading" | "select_chain" | "confirm" | "processing" | "complete" | "error">("loading");
    const [selectedChainId, setSelectedChainId] = useState<number | null>(null);
    const [availableChains, setAvailableChains] = useState<ChainOption[]>([]);
    // Auto-select chain mode (hide chain complexity from users)
    const [autoSelectChain, setAutoSelectChain] = useState(true);
    const [realtimeChannel, setRealtimeChannel] = useState<RealtimeChannel | null>(null);

    const requestId = searchParams.get("r");
    const token = searchParams.get("t");

    // Cleanup realtime subscription on unmount
    useEffect(() => {
        return () => {
            if (realtimeChannel) {
                unsubscribe(realtimeChannel);
            }
        };
    }, [realtimeChannel]);

    // Subscribe to realtime updates for this payment
    const setupRealtimeSubscription = useCallback((reqId: string) => {
        const channel = subscribeToPaymentRequest(reqId, (payload: PaymentRequestRow) => {
            console.log("Payment update received:", payload.status);

            if (payload.status === "completed") {
                setStep("complete");
            } else if (payload.status === "failed") {
                setError("支払いに失敗しました");
                setStep("error");
            }
        });

        setRealtimeChannel(channel);
    }, []);

    // Fetch payment request
    useEffect(() => {
        if (!requestId) {
            setError("支払いリクエストが見つかりません");
            setStep("error");
            setIsLoading(false);
            return;
        }

        fetch(`/api/payment-request?id=${requestId}`)
            .then((res) => res.json())
            .then((data) => {
                if (data.error) {
                    setError(data.error);
                    setStep("error");
                } else if (data.status === "expired") {
                    setError("このQRコードは有効期限が切れています");
                    setStep("error");
                } else if (data.status === "completed") {
                    setStep("complete");
                    setPaymentRequest(data);
                } else {
                    setPaymentRequest({ ...data, token });
                    // Setup realtime subscription
                    setupRealtimeSubscription(requestId);
                }
            })
            .catch(() => {
                setError("支払い情報の取得に失敗しました");
                setStep("error");
            })
            .finally(() => {
                setIsLoading(false);
            });
    }, [requestId, token, setupRealtimeSubscription]);

    // Check balances once we have the payment request and wallet
    useEffect(() => {
        if (paymentRequest && evmAddress && step === "loading" && !isLoading) {
            checkChainBalances();
        }
    }, [paymentRequest, evmAddress, step, isLoading]);

    const checkChainBalances = async () => {
        if (!paymentRequest) return;

        const totalAmount = BigInt(paymentRequest.amount) + BigInt(paymentRequest.fee);
        const chains = await checkBalances(totalAmount.toString());

        if (chains.length === 0) {
            setError("支払いに必要なKAS残高がありません");
            setStep("error");
        } else if (autoSelectChain) {
            // Auto-select: hide chain complexity from user
            const bestChain = await selectBestChain(totalAmount.toString());
            if (bestChain) {
                setSelectedChainId(bestChain);
                setStep("confirm");
            } else {
                setError("支払いに必要なKAS残高がありません");
                setStep("error");
            }
        } else if (chains.length === 1) {
            // Only one chain available
            setSelectedChainId(chains[0].chainId);
            setStep("confirm");
        } else {
            // Multiple chains: show selection
            setAvailableChains(chains);
            setStep("select_chain");
        }
    };

    const handleChainSelect = (chainId: number) => {
        setSelectedChainId(chainId);
        setStep("confirm");
    };

    const pollPaymentStatus = async (reqId: string, attempts = 8) => {
        for (let i = 0; i < attempts; i += 1) {
            await new Promise((resolve) => setTimeout(resolve, 2500));

            try {
                const statusRes = await fetch(`/api/payment-request?id=${reqId}&verify=true`);
                const statusData = await statusRes.json();

                if (statusData.status === "completed") {
                    setStep("complete");
                    return;
                }

                if (["failed", "expired", "mismatch", "refunded"].includes(statusData.status)) {
                    setError("支払いが完了しませんでした。履歴でご確認ください。");
                    setStep("error");
                    return;
                }
            } catch (err) {
                console.error("Payment status check failed:", err);
            }
        }

        setError("支払いの確認に時間がかかっています。履歴でご確認ください。");
        setStep("error");
    };

    const handlePay = async () => {
        if (!paymentRequest || !evmAddress) return;

        setStep("processing");

        // Claim token first
        if (token) {
            try {
                const claimRes = await fetch("/api/payment-request", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        requestId: paymentRequest.requestId,
                        token,
                        walletAddress: evmAddress,
                    }),
                });

                if (!claimRes.ok) {
                    const data = await claimRes.json();
                    setError(data.error || "トークンの確認に失敗しました");
                    setStep("error");
                    return;
                }
            } catch {
                setError("トークンの確認に失敗しました");
                setStep("error");
                return;
            }
        }

        // Execute payment (will auto-select chain if selectedChainId is null)
        const result = await executePayment(
            {
                paymentId: paymentRequest.paymentId,
                merchant: paymentRequest.merchant,
                amount: paymentRequest.amount,
            },
            selectedChainId || undefined // Let hook auto-select if not specified
        );

        if (result.success && result.txHash) {
            const patchRes = await fetch("/api/payment-request", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    requestId: paymentRequest.requestId,
                    walletAddress: evmAddress,
                    txHash: result.txHash,
                    chainId: result.chainId || selectedChainId,
                }),
            });

            const patchData = await patchRes.json();

            if (!patchRes.ok) {
                setError(patchData.error || "支払い確認に失敗しました");
                setStep("error");
                return;
            }

            if (result.chainId) {
                setSelectedChainId(result.chainId);
            }

            if (patchData.status === "completed") {
                setStep("complete");
                return;
            }

            if (["failed", "expired", "mismatch", "refunded"].includes(patchData.status)) {
                setError("支払いが完了しませんでした。履歴でご確認ください。");
                setStep("error");
                return;
            }

            await pollPaymentStatus(paymentRequest.requestId);
        } else {
            setError(result.error || "支払いに失敗しました");
            setStep("error");
        }
    };

    // Loading state
    if (step === "loading" || isLoading || isLoadingBalances) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full mb-4" />
                <p className="text-[#6B7280]">
                    {isLoadingBalances ? "残高を確認中..." : "読み込み中..."}
                </p>
            </div>
        );
    }

    // Error state
    if (step === "error") {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col items-center justify-center px-6">
                <div className="w-16 h-16 bg-[#F04438] rounded-full flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </div>
                <p className="text-lg font-medium text-[#0F172A] mb-2">エラー</p>
                <p className="text-[#6B7280] text-center mb-6">{error || paymentError}</p>
                <Link href="/" className="ghst-link">
                    ホームに戻る
                </Link>
            </div>
        );
    }

    // Complete state
    if (step === "complete") {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col items-center justify-center px-6">
                <div className="w-20 h-20 bg-[#12B76A] rounded-full flex items-center justify-center mb-6">
                    <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                <p className="text-2xl font-bold text-[#0F172A] mb-2">支払い完了</p>
                <p className="text-[#6B7280] mb-8">
                    {paymentRequest ? formatKAS(BigInt(paymentRequest.amount)) : "0"} {NATIVE_TOKEN_SYMBOL}
                </p>
                <Link
                    href="/"
                    className="px-8 py-3 ghst-btn-primary"
                >
                    ホームに戻る
                </Link>
            </div>
        );
    }

    // Chain selection state (only shown if autoSelectChain is false)
    if (step === "select_chain") {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
                <header className="flex items-center justify-between px-4 py-4 border-b border-[#E6E8F0]">
                    <Link href="/" className="p-2 -ml-2">
                        <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </Link>
                    <h1 className="text-lg font-semibold text-[#0F172A]">チェーン選択</h1>
                    <div className="w-10" />
                </header>

                <div className="flex-1 px-6 py-8">
                    <p className="text-center text-[#6B7280] mb-6">
                        支払いに使用するチェーンを選択してください
                    </p>

                    <div className="space-y-3">
                        {availableChains.map((chain) => (
                            <button
                                key={chain.chainId}
                                onClick={() => handleChainSelect(chain.chainId)}
                                className="w-full p-4 ghst-card flex items-center justify-between
                           hover:bg-[#F1F3F8] active:scale-[0.98] transition-all"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-[#0F172A] rounded-full flex items-center justify-center">
                                        <span className="text-white font-bold text-sm">
                                            {chain.chainName.slice(0, 1)}
                                        </span>
                                    </div>
                                    <div className="text-left">
                                        <p className="font-medium text-[#0F172A]">{chain.chainName}</p>
                                        <p className="text-sm text-[#6B7280]">
                                            残高: {formatKAS(chain.balance)} {NATIVE_TOKEN_SYMBOL}
                                        </p>
                                    </div>
                                </div>
                                <svg className="w-5 h-5 text-[#98A2B3]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    // Confirm / Processing state
    return (
        <div className="min-h-screen bg-[#F5F6FA] flex flex-col">
            <header className="flex items-center justify-between px-4 py-4 border-b border-[#E6E8F0]">
                <Link href="/" className="p-2 -ml-2">
                    <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </Link>
                <h1 className="text-lg font-semibold text-[#0F172A]">支払い確認</h1>
                <div className="w-10" />
            </header>

            <div className="flex-1 flex flex-col items-center justify-center px-6">
                <div className="flex items-center gap-3 mb-4">
                    <span className="text-4xl">{paymentRequest?.merchantIcon || "🏪"}</span>
                    <span className="text-xl font-medium text-[#0F172A]">
                        {paymentRequest?.merchantName}
                    </span>
                </div>

                <p className="text-5xl font-semibold text-[#0F172A] mb-2">
                    {paymentRequest ? formatKAS(BigInt(paymentRequest.amount)) : "0"}
                </p>
                <p className="text-sm text-[#98A2B3] mb-8">{NATIVE_TOKEN_SYMBOL}</p>

                <div className="w-full max-w-sm ghst-card p-4 mb-8">
                    <div className="flex justify-between text-sm mb-2">
                        <span className="text-[#98A2B3]">支払い額</span>
                        <span className="text-[#0F172A]">
                            {paymentRequest ? formatKAS(BigInt(paymentRequest.amount)) : "0"} {NATIVE_TOKEN_SYMBOL}
                        </span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-[#98A2B3]">手数料</span>
                        <span className="text-[#0F172A]">
                            {paymentRequest ? formatKAS(BigInt(paymentRequest.fee)) : "0"} {NATIVE_TOKEN_SYMBOL}
                        </span>
                    </div>
                </div>
            </div>

            <div className="px-6 pb-8">
                <button
                    onClick={handlePay}
                    disabled={isPending || step === "processing"}
                    className="w-full py-4 ghst-btn-primary
                     disabled:opacity-50 disabled:cursor-not-allowed
                     active:scale-[0.98] transition-all"
                >
                    {isPending || step === "processing" ? (
                        <span className="flex items-center justify-center gap-2">
                            <div className="animate-spin w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full" />
                            処理中...
                        </span>
                    ) : (
                        "支払う"
                    )}
                </button>
            </div>
        </div>
    );
}

export default function PayPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                    <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
                </div>
            }
        >
            <PayContent />
        </Suspense>
    );
}
