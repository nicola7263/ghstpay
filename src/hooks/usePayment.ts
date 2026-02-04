"use client";

import { useState, useCallback } from "react";
import { useEvmAddress, useEvmAccounts, useSignEvmTransaction } from "@coinbase/cdp-hooks";
import { encodeFunctionData } from "viem";
import { ROUTER_ADDRESSES, CHAIN_IDS, CHAIN_NAMES, ACTIVE_CHAINS, NATIVE_TOKEN_ADDRESS } from "@/lib/constants";
import { ROUTER_ABI } from "@/lib/abi";
import { getChainsWithSufficientBalance, getPublicClient, getPaymentOnChain } from "@/lib/onchain";


export interface PaymentParams {
    paymentId: string;
    merchant: string;
    amount: string; // in wei (18 decimals)
}

export interface ChainOption {
    chainId: number;
    chainName: string;
    balance: bigint;
    hasEnough: boolean;
}

type SignEvmTransaction = (params: {
    evmAccount: `0x${string}`;
    transaction: {
        to: `0x${string}`;
        data: `0x${string}`;
        value?: bigint;
        gas?: bigint;
        chainId: number;
        maxFeePerGas?: bigint;
        maxPriorityFeePerGas?: bigint;
        gasPrice?: bigint;
        type?: "eip1559" | "legacy";
    };
}) => Promise<{ signedTransaction?: `0x${string}` }>;

async function signAndSendTransaction(params: {
    signEvmTransaction: SignEvmTransaction;
    from: `0x${string}`;
    chainId: number;
    to: `0x${string}`;
    data: `0x${string}`;
    value?: bigint;
}): Promise<string> {
    const { signEvmTransaction, from, chainId, to, data, value } = params;
    const client = getPublicClient(chainId);

    const gas = await client.estimateGas({
        account: from,
        to,
        data,
        value: value ?? BigInt(0),
    });

    const feeData = await client.estimateFeesPerGas().catch(() => null);

    const tx = feeData?.maxFeePerGas && feeData.maxPriorityFeePerGas
        ? {
            to,
            data,
            value,
            gas,
            chainId,
            type: "eip1559" as const,
            maxFeePerGas: feeData.maxFeePerGas,
            maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
        }
        : {
            to,
            data,
            value,
            gas,
            chainId,
            type: "legacy" as const,
            gasPrice: await client.getGasPrice(),
        };

    const { signedTransaction } = await signEvmTransaction({
        evmAccount: from,
        transaction: tx,
    });

    if (!signedTransaction) {
        throw new Error("トランザクションの署名に失敗しました");
    }

    return client.sendRawTransaction({ serializedTransaction: signedTransaction });
}

// Get router address for chain
function getRouterAddress(chainId: number): string | null {
    const address = ROUTER_ADDRESSES[chainId];
    return address || null;
}

export function usePayment() {
    const { evmAddress } = useEvmAddress();
    const { evmAccounts } = useEvmAccounts();
    const { signEvmTransaction } = useSignEvmTransaction();

    const eoaAddress = evmAccounts?.[0]?.address;

    const [isLoadingBalances, setIsLoadingBalances] = useState(false);
    const [chainOptions, setChainOptions] = useState<ChainOption[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);

    // Check balances on all chains and auto-select the best one
    const checkBalances = useCallback(async (requiredAmount: string) => {
        if (!evmAddress) {
            setError("ウォレットが接続されていません");
            return [];
        }

        setIsLoadingBalances(true);
        setError(null);

        try {
            const amount = BigInt(requiredAmount);
            const chainsWithBalance = await getChainsWithSufficientBalance(evmAddress, amount);

            const options: ChainOption[] = ACTIVE_CHAINS.map((chainId) => ({
                chainId,
                chainName: CHAIN_NAMES[chainId] || "Unknown",
                balance: BigInt(0),
                hasEnough: false,
            }));

            // Update with actual balances
            for (const chain of chainsWithBalance) {
                const option = options.find((o) => o.chainId === chain.chainId);
                if (option) {
                    option.balance = chain.balance;
                    option.hasEnough = true;
                }
            }

            setChainOptions(options);
            return options.filter((o) => o.hasEnough);
        } catch (err) {
            setError("残高の確認に失敗しました");
            return [];
        } finally {
            setIsLoadingBalances(false);
        }
    }, [evmAddress]);

    // Auto-select best chain based on balance
    const selectBestChain = useCallback(async (requiredAmount: string): Promise<number | null> => {
        if (!evmAddress) return null;

        try {
            const amount = BigInt(requiredAmount);
            const chainsWithBalance = await getChainsWithSufficientBalance(evmAddress, amount);

            if (chainsWithBalance.length === 0) {
                return null;
            }

            // Priority: Kasplex > Igra (lower fees first)
            const chainPriority = [CHAIN_IDS.KASPLEX, CHAIN_IDS.IGRA];

            for (const preferredChain of chainPriority) {
                const found = chainsWithBalance.find(c => c.chainId === preferredChain);
                if (found) {
                    return found.chainId;
                }
            }

            // Fallback to first available
            return chainsWithBalance[0].chainId;
        } catch (err) {
            console.error("Error selecting best chain:", err);
            return null;
        }
    }, [evmAddress]);

    // Execute payment with native KAS
    const executePayment = useCallback(async (
        params: PaymentParams,
        chainId?: number // Optional - will auto-select if not provided
    ): Promise<{ success: boolean; txHash?: string; error?: string; chainId?: number }> => {
        if (!evmAddress || !eoaAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        setError(null);
        setIsPending(true);
        setIsSuccess(false);

        // Auto-select chain if not provided
        let selectedChainId: number | undefined = chainId;
        if (!selectedChainId) {
            const bestChain = await selectBestChain(params.amount);
            if (!bestChain) {
                setIsPending(false);
                return { success: false, error: "支払いに十分な残高がありません" };
            }
            selectedChainId = bestChain;
        }

        const routerAddress = getRouterAddress(selectedChainId);
        if (!routerAddress) {
            setIsPending(false);
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        try {
            const amount = BigInt(params.amount);
            const payData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "payNative",
                args: [
                    params.paymentId as `0x${string}`,
                    params.merchant as `0x${string}`,
                    amount,
                ],
            });

            const hash = await signAndSendTransaction({
                signEvmTransaction,
                from: eoaAddress as `0x${string}`,
                chainId: selectedChainId,
                to: routerAddress as `0x${string}`,
                data: payData,
                value: amount,
            });

            setTxHash(hash);
            setIsSuccess(true);

            return { success: true, txHash: hash, chainId: selectedChainId };
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "支払いに失敗しました";
            setError(errorMessage);
            return { success: false, error: errorMessage };
        } finally {
            setIsPending(false);
        }
    }, [evmAddress, eoaAddress, signEvmTransaction, selectBestChain]);

    return {
        checkBalances,
        selectBestChain,
        executePayment,
        chainOptions,
        isLoadingBalances,
        isPending,
        isSuccess,
        txHash,
        error,
    };
}

// Hook for refunds (merchant only)
export function useRefund() {
    const { evmAddress } = useEvmAddress();
    const { evmAccounts } = useEvmAccounts();
    const { signEvmTransaction } = useSignEvmTransaction();

    const eoaAddress = evmAccounts?.[0]?.address;

    const [error, setError] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);

    const executeRefund = useCallback(async (
        paymentId: string,
        chainId: number
    ): Promise<{ success: boolean; txHash?: string; error?: string }> => {
        if (!evmAddress || !eoaAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const routerAddress = getRouterAddress(chainId);
        if (!routerAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        setError(null);
        setIsPending(true);

        try {
            const payment = await getPaymentOnChain(paymentId, chainId);
            if (!payment?.exists || !payment.amount || !payment.fee) {
                return { success: false, error: "支払い情報が見つかりません" };
            }

            const isNative = !payment.token || payment.token.toLowerCase() === NATIVE_TOKEN_ADDRESS.toLowerCase();
            const netAmount = payment.amount - payment.fee;

            const refundData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: isNative ? "refundNative" : "refund",
                args: [paymentId as `0x${string}`],
            });

            const hash = await signAndSendTransaction({
                signEvmTransaction,
                from: eoaAddress as `0x${string}`,
                chainId,
                to: routerAddress as `0x${string}`,
                data: refundData,
                value: isNative ? netAmount : BigInt(0),
            });

            setTxHash(hash);
            return { success: true, txHash: hash };
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "返金に失敗しました";
            setError(errorMessage);
            return { success: false, error: errorMessage };
        } finally {
            setIsPending(false);
        }
    }, [evmAddress, eoaAddress, signEvmTransaction]);

    return {
        executeRefund,
        isPending,
        txHash,
        error,
    };
}

// Hook for merchant registration
export function useMerchantRegistration() {
    const { evmAddress } = useEvmAddress();
    const { evmAccounts } = useEvmAccounts();
    const { signEvmTransaction } = useSignEvmTransaction();

    const eoaAddress = evmAccounts?.[0]?.address;

    const [error, setError] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);

    const registerOnChain = useCallback(async (
        chainId: number
    ): Promise<{ success: boolean; txHash?: string; error?: string }> => {
        if (!evmAddress || !eoaAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const routerAddress = getRouterAddress(chainId);
        if (!routerAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        setError(null);
        setIsPending(true);

        try {
            const registerData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "registerMerchant",
                args: [],
            });

            const hash = await signAndSendTransaction({
                signEvmTransaction,
                from: eoaAddress as `0x${string}`,
                chainId,
                to: routerAddress as `0x${string}`,
                data: registerData,
                value: BigInt(0),
            });

            setTxHash(hash);
            return { success: true, txHash: hash };
        } catch (err: unknown) {
            let errorMessage = "店舗登録に失敗しました";

            if (err instanceof Error) {
                if (err.message.includes("insufficient balance")) {
                    errorMessage = "ガス代が不足しています。ウォレットにKASを入金してください。";
                } else if (err.message.includes("user rejected")) {
                    errorMessage = "トランザクションがキャンセルされました";
                } else {
                    errorMessage = err.message;
                }
            }

            setError(errorMessage);
            return { success: false, error: errorMessage };
        } finally {
            setIsPending(false);
        }
    }, [evmAddress, eoaAddress, signEvmTransaction]);

    // Register in both DB and on-chain
    const registerMerchant = useCallback(async (
        name: string,
        icon: string | undefined,
        chainId: number
    ): Promise<{ success: boolean; txHash?: string; error?: string }> => {
        if (!evmAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        try {
            // First register on-chain
            const onChainResult = await registerOnChain(chainId);
            if (!onChainResult.success) {
                return onChainResult;
            }

            // Then register in DB
            const response = await fetch("/api/merchants", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    address: evmAddress,
                    name,
                    icon,
                    chainId,
                }),
            });

            if (!response.ok) {
                const data = await response.json();
                // If already exists, that's fine
                if (response.status !== 409) {
                    return { success: false, error: data.error || "DB登録に失敗しました" };
                }
            }

            return { success: true, txHash: onChainResult.txHash };
        } catch (err: unknown) {
            return { success: false, error: err instanceof Error ? err.message : "店舗登録に失敗しました" };
        }
    }, [evmAddress, registerOnChain]);

    return {
        registerMerchant,
        registerOnChain,
        isPending,
        txHash,
        error,
    };
}

// Hook for on-chain payment request creation (merchant)
export function usePaymentRequest() {
    const { evmAddress } = useEvmAddress();
    const { evmAccounts } = useEvmAccounts();
    const { signEvmTransaction } = useSignEvmTransaction();

    const eoaAddress = evmAccounts?.[0]?.address;

    const [isPending, setIsPending] = useState(false);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const createOnChainRequest = useCallback(async (params: {
        paymentId: string;
        chainId: number;
        amount: bigint;
        expiresAt: number;
        token?: string;
    }): Promise<{ success: boolean; txHash?: string; error?: string }> => {
        if (!evmAddress || !eoaAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const routerAddress = getRouterAddress(params.chainId);
        if (!routerAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        setError(null);
        setIsPending(true);

        try {
            const requestData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "createPaymentRequest",
                args: [
                    params.paymentId as `0x${string}`,
                    (params.token || NATIVE_TOKEN_ADDRESS) as `0x${string}`,
                    params.amount,
                    BigInt(params.expiresAt),
                ],
            });

            const hash = await signAndSendTransaction({
                signEvmTransaction,
                from: eoaAddress as `0x${string}`,
                chainId: params.chainId,
                to: routerAddress as `0x${string}`,
                data: requestData,
                value: BigInt(0),
            });

            setTxHash(hash);
            return { success: true, txHash: hash };
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "オンチェーン発行に失敗しました";
            setError(errorMessage);
            return { success: false, error: errorMessage };
        } finally {
            setIsPending(false);
        }
    }, [evmAddress, eoaAddress, signEvmTransaction]);

    return {
        createOnChainRequest,
        isPending,
        txHash,
        error,
    };
}

// Hook for native KAS transfers (send page)
export function useNativeTransfer() {
    const { evmAddress } = useEvmAddress();
    const { evmAccounts } = useEvmAccounts();
    const { signEvmTransaction } = useSignEvmTransaction();

    const eoaAddress = evmAccounts?.[0]?.address;

    const [isPending, setIsPending] = useState(false);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const send = useCallback(async (params: {
        to: string;
        amount: bigint;
        chainId?: number;
    }): Promise<{ success: boolean; txHash?: string; error?: string }> => {
        if (!evmAddress || !eoaAddress) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const targetChainId = params.chainId || CHAIN_IDS.KASPLEX;

        setError(null);
        setIsPending(true);

        try {
            const hash = await signAndSendTransaction({
                signEvmTransaction,
                from: eoaAddress as `0x${string}`,
                chainId: targetChainId,
                to: params.to as `0x${string}`,
                data: "0x",
                value: params.amount,
            });

            setTxHash(hash);
            return { success: true, txHash: hash };
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "送金に失敗しました";
            setError(errorMessage);
            return { success: false, error: errorMessage };
        } finally {
            setIsPending(false);
        }
    }, [evmAddress, eoaAddress, signEvmTransaction]);

    return {
        send,
        isPending,
        txHash,
        error,
    };
}
