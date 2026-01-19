"use client";

import { useState, useCallback } from "react";
import { useSendUserOperation, useEvmAddress, useEvmSmartAccounts, useWaitForUserOperation } from "@coinbase/cdp-hooks";
import { encodeFunctionData, parseUnits } from "viem";
import { JPYC_ADDRESSES, ROUTER_ADDRESSES, CHAIN_IDS } from "@/lib/constants";
import { ROUTER_ABI, ERC20_ABI } from "@/lib/abi";
import { getJPYCAllowance, getChainsWithSufficientBalance, getAllJPYCBalances } from "@/lib/onchain";

// Initial approval amount (30,000 JPYC) - to avoid repeated approvals
const INITIAL_APPROVE_AMOUNT = parseUnits("30000", 18);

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

// Map chainId to network name for CDP
// CDP supports: ethereum, polygon, base, base-sepolia, ethereum-sepolia, polygon-amoy
function getNetworkName(chainId: number): string {
    switch (chainId) {
        case CHAIN_IDS.ETHEREUM:
            return "ethereum";
        case CHAIN_IDS.POLYGON:
            return "polygon";
        case CHAIN_IDS.AMOY:
            return "polygon-amoy";
        case CHAIN_IDS.SEPOLIA:
        default:
            return "ethereum-sepolia";
    }
}

// Get router address for chain
function getRouterAddress(chainId: number): string | null {
    const address = ROUTER_ADDRESSES[chainId];
    return address || null;
}

// Get JPYC address for chain
function getJPYCAddress(chainId: number): string | null {
    const address = JPYC_ADDRESSES[chainId];
    return address || null;
}

export function usePayment() {
    const { evmAddress } = useEvmAddress();
    const { evmSmartAccounts } = useEvmSmartAccounts();
    const { sendUserOperation, status } = useSendUserOperation();

    const [isLoadingBalances, setIsLoadingBalances] = useState(false);
    const [chainOptions, setChainOptions] = useState<ChainOption[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [txHash, setTxHash] = useState<string | null>(null);
    const [userOpHash, setUserOpHash] = useState<string | null>(null);

    const isPending = status === "pending";
    const isSuccess = status === "success";

    // Get the first smart account
    const smartAccount = evmSmartAccounts?.[0];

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

            const options: ChainOption[] = [
                { chainId: CHAIN_IDS.ETHEREUM, chainName: "Ethereum", balance: BigInt(0), hasEnough: false },
                { chainId: CHAIN_IDS.POLYGON, chainName: "Polygon", balance: BigInt(0), hasEnough: false },
            ];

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

            // Priority: Polygon > Ethereum > Sepolia (lower gas fees first)
            const chainPriority = [CHAIN_IDS.POLYGON, CHAIN_IDS.ETHEREUM, CHAIN_IDS.SEPOLIA];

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

    // Execute payment with batched approve + pay (if needed)
    const executePayment = useCallback(async (
        params: PaymentParams,
        chainId?: number // Optional - will auto-select if not provided
    ): Promise<{ success: boolean; txHash?: string; userOpHash?: string; error?: string; chainId?: number }> => {
        if (!evmAddress || !smartAccount) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        setError(null);

        // Auto-select chain if not provided
        let selectedChainId: number | undefined = chainId;
        if (!selectedChainId) {
            const bestChain = await selectBestChain(params.amount);
            if (!bestChain) {
                return { success: false, error: "支払いに十分な残高がありません" };
            }
            selectedChainId = bestChain;
        }

        const routerAddress = getRouterAddress(selectedChainId);
        const jpycAddress = getJPYCAddress(selectedChainId);
        if (!routerAddress || !jpycAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        try {
            const amount = BigInt(params.amount);
            const network = getNetworkName(selectedChainId);

            // Check current allowance
            const allowance = await getJPYCAllowance(evmAddress, selectedChainId);

            // Build batch of calls
            const calls: { to: `0x${string}`; data: `0x${string}`; value: bigint }[] = [];

            // If allowance is 0, approve INITIAL_APPROVE_AMOUNT (30,000 JPYC) for future payments
            // If allowance exists but insufficient, approve just the needed amount
            if (allowance === BigInt(0)) {
                // First time: approve 30,000 JPYC
                const approveData = encodeFunctionData({
                    abi: ERC20_ABI,
                    functionName: "approve",
                    args: [routerAddress as `0x${string}`, INITIAL_APPROVE_AMOUNT],
                });
                calls.push({
                    to: jpycAddress as `0x${string}`,
                    data: approveData,
                    value: BigInt(0),
                });
            } else if (allowance < amount) {
                // Existing allowance but insufficient: approve exact amount needed
                const approveData = encodeFunctionData({
                    abi: ERC20_ABI,
                    functionName: "approve",
                    args: [routerAddress as `0x${string}`, amount],
                });
                calls.push({
                    to: jpycAddress as `0x${string}`,
                    data: approveData,
                    value: BigInt(0),
                });
            }

            // Add pay call
            const payData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "pay",
                args: [
                    params.paymentId as `0x${string}`,
                    jpycAddress as `0x${string}`,
                    params.merchant as `0x${string}`,
                    amount,
                ],
            });
            calls.push({
                to: routerAddress as `0x${string}`,
                data: payData,
                value: BigInt(0),
            });

            // Send batched user operation (approve + pay in single UserOp!)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const result = await sendUserOperation({
                evmSmartAccount: smartAccount.address as `0x${string}`,
                network: network as any,
                calls, // Batched calls!
            });

            if (result?.userOperationHash) {
                setUserOpHash(result.userOperationHash);
                // Note: userOperationHash != txHash
                // We store userOpHash and later resolve to actual txHash
                return {
                    success: true,
                    userOpHash: result.userOperationHash,
                    chainId: selectedChainId,
                };
            }

            return { success: false, error: "トランザクションの送信に失敗しました" };
        } catch (err: unknown) {
            let errorMessage = "支払いに失敗しました";

            if (err instanceof Error) {
                if (err.message.includes("insufficient balance")) {
                    errorMessage = "ガス代が不足しています。ウォレットにSepolia ETHを入金してください。";
                } else if (err.message.includes("user rejected")) {
                    errorMessage = "トランザクションがキャンセルされました";
                } else {
                    errorMessage = err.message;
                }
            }

            setError(errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [evmAddress, smartAccount, sendUserOperation, selectBestChain]);

    return {
        checkBalances,
        selectBestChain,
        executePayment,
        chainOptions,
        isLoadingBalances,
        isPending,
        isSuccess,
        txHash,
        userOpHash,
        error,
    };
}

// Hook for refunds (merchant only)
export function useRefund() {
    const { evmAddress } = useEvmAddress();
    const { evmSmartAccounts } = useEvmSmartAccounts();
    const { sendUserOperation, status } = useSendUserOperation();

    const [error, setError] = useState<string | null>(null);
    const [userOpHash, setUserOpHash] = useState<string | null>(null);

    const isPending = status === "pending";
    const smartAccount = evmSmartAccounts?.[0];

    const executeRefund = useCallback(async (
        paymentId: string,
        chainId: number
    ): Promise<{ success: boolean; userOpHash?: string; error?: string }> => {
        if (!evmAddress || !smartAccount) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const routerAddress = getRouterAddress(chainId);
        if (!routerAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        setError(null);

        try {
            const network = getNetworkName(chainId);

            // For refund, merchant needs to approve the net amount first
            // Get payment details to calculate net amount
            // Note: This is simplified - in production, fetch from on-chain

            // Encode refund call
            const refundData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "refund",
                args: [paymentId as `0x${string}`],
            });

            // Send refund transaction
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const result = await sendUserOperation({
                evmSmartAccount: smartAccount.address as `0x${string}`,
                network: network as any,
                calls: [{
                    to: routerAddress as `0x${string}`,
                    data: refundData,
                    value: BigInt(0),
                }],
            });

            if (result?.userOperationHash) {
                setUserOpHash(result.userOperationHash);
                return { success: true, userOpHash: result.userOperationHash };
            }

            return { success: false, error: "返金トランザクションの送信に失敗しました" };
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "返金に失敗しました";
            setError(errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [evmAddress, smartAccount, sendUserOperation]);

    return {
        executeRefund,
        isPending,
        userOpHash,
        error,
    };
}

// Hook for merchant registration
export function useMerchantRegistration() {
    const { evmAddress } = useEvmAddress();
    const { evmSmartAccounts } = useEvmSmartAccounts();
    const { sendUserOperation, status } = useSendUserOperation();

    const [error, setError] = useState<string | null>(null);
    const [userOpHash, setUserOpHash] = useState<string | null>(null);

    const isPending = status === "pending";
    const smartAccount = evmSmartAccounts?.[0];

    const registerOnChain = useCallback(async (
        chainId: number
    ): Promise<{ success: boolean; userOpHash?: string; error?: string }> => {
        if (!evmAddress || !smartAccount) {
            return { success: false, error: "ウォレットが接続されていません" };
        }

        const routerAddress = getRouterAddress(chainId);
        if (!routerAddress) {
            return { success: false, error: "このチェーンではまだサポートされていません" };
        }

        setError(null);

        try {
            const network = getNetworkName(chainId);

            // Encode registerMerchant call
            const registerData = encodeFunctionData({
                abi: ROUTER_ABI,
                functionName: "registerMerchant",
                args: [],
            });

            // Send registration transaction
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const result = await sendUserOperation({
                evmSmartAccount: smartAccount.address as `0x${string}`,
                network: network as any,
                calls: [{
                    to: routerAddress as `0x${string}`,
                    data: registerData,
                    value: BigInt(0),
                }],
            });

            if (result?.userOperationHash) {
                setUserOpHash(result.userOperationHash);
                return { success: true, userOpHash: result.userOperationHash };
            }

            return { success: false, error: "登録トランザクションの送信に失敗しました" };
        } catch (err: unknown) {
            let errorMessage = "店舗登録に失敗しました";

            if (err instanceof Error) {
                // Check for common errors and provide user-friendly messages
                if (err.message.includes("insufficient balance")) {
                    errorMessage = "ガス代が不足しています。ウォレットにSepolia ETHを入金してください。";
                } else if (err.message.includes("user rejected")) {
                    errorMessage = "トランザクションがキャンセルされました";
                } else {
                    errorMessage = err.message;
                }
            }

            setError(errorMessage);
            return { success: false, error: errorMessage };
        }
    }, [evmAddress, smartAccount, sendUserOperation]);

    // Register in both DB and on-chain
    const registerMerchant = useCallback(async (
        name: string,
        icon: string | undefined,
        chainId: number
    ): Promise<{ success: boolean; userOpHash?: string; error?: string }> => {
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

            return { success: true, userOpHash: onChainResult.userOpHash };
        } catch (err: unknown) {
            return { success: false, error: err instanceof Error ? err.message : "店舗登録に失敗しました" };
        }
    }, [evmAddress, registerOnChain]);

    return {
        registerMerchant,
        registerOnChain,
        isPending,
        userOpHash,
        error,
    };
}
