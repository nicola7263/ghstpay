"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useIsSignedIn, useSignOut, useEvmAddress, useIsInitialized, useSignInWithOAuth } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";

// Session cookie configuration
const SESSION_COOKIE_NAME = "ghstpay_session";
const SESSION_DURATION_DAYS = 7; // Coinbase limit: 7 days max

function LoginContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const mode = searchParams.get("mode") || "login";

    const { isInitialized } = useIsInitialized();
    const { isSignedIn } = useIsSignedIn();
    const { evmAddress } = useEvmAddress();
    const { signOut } = useSignOut();
    const { signInWithOAuth } = useSignInWithOAuth();

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Set session cookie when signed in
    useEffect(() => {
        if (isSignedIn && evmAddress) {
            // Set session cookie
            Cookies.set(
                SESSION_COOKIE_NAME,
                JSON.stringify({
                    address: evmAddress,
                    signedInAt: Date.now(),
                }),
                {
                    expires: SESSION_DURATION_DAYS,
                    sameSite: "strict",
                    secure: process.env.NODE_ENV === "production",
                }
            );

            // Redirect to home
            router.push("/");
        }
    }, [isSignedIn, evmAddress, router]);

    // Check existing session
    useEffect(() => {
        const session = Cookies.get(SESSION_COOKIE_NAME);
        if (session && isSignedIn) {
            router.push("/");
        }
    }, [isSignedIn, router]);

    const handleGoogleLogin = async () => {
        setIsLoading(true);
        setError(null);
        try {
            await signInWithOAuth("google");
        } catch (err) {
            setError("Googleログインに失敗しました。もう一度お試しください。");
            setIsLoading(false);
        }
    };

    const handleAppleLogin = async () => {
        setIsLoading(true);
        setError(null);
        try {
            await signInWithOAuth("apple");
        } catch (err) {
            setError("Appleログインに失敗しました。もう一度お試しください。");
            setIsLoading(false);
        }
    };

    // Loading state
    if (!isInitialized) {
        return (
            <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
            </div>
        );
    }

    const isRegisterMode = mode === "register";

    return (
        <div className="min-h-screen bg-[#F5F6FA]">
            <div className="min-h-screen lg:grid lg:grid-cols-2">
                <div className="hidden lg:flex items-center justify-center p-12">
                    <div className="ghst-card-dark w-full max-w-md p-10">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                                <img src="/icons/ghostpay2.svg" alt="GhstPay" className="w-7 h-7" />
                            </div>
                            <div className="text-white text-lg font-semibold">GhstPay</div>
                        </div>
                        <p className="mt-6 text-white/70 text-sm leading-relaxed">
                            Kaspa L2で軽快に決済。
                            <br />
                            シンプルで速い新しい支払い体験。
                        </p>
                        <div className="mt-8 flex gap-3">
                            <div className="px-4 py-2 rounded-xl bg-white/10 text-white/70 text-xs">KAS Native</div>
                            <div className="px-4 py-2 rounded-xl bg-white/10 text-white/70 text-xs">Kasplex / Igra</div>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col justify-center px-6 py-10">
                    <div className="flex items-center mb-6 lg:hidden">
                        <button onClick={() => router.push("/onboarding")} className="p-2 -ml-2">
                            <svg className="w-6 h-6 text-[#0F172A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                    </div>

                    <div className="ghst-card p-8">
                        <div className="flex items-center gap-2 mb-6 lg:hidden">
                            <div className="w-8 h-8 rounded-xl bg-[#0F172A] flex items-center justify-center">
                                <img src="/icons/ghostpay2.svg" alt="GhstPay" className="w-5 h-5" />
                            </div>
                            <span className="text-sm font-semibold text-[#0F172A]">GhstPay</span>
                        </div>

                        <h1 className="text-2xl font-bold text-[#0F172A] mb-2">
                            {isRegisterMode ? "新規登録" : "おかえりなさい"}
                        </h1>
                        <p className="text-[#6B7280] text-sm mb-8">
                            {isRegisterMode
                                ? "アカウントを作成してGhstPayを始めましょう"
                                : "ログインしてGhstPayを続けましょう"}
                        </p>

                        {error && (
                            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
                                <p className="text-sm text-red-600">{error}</p>
                            </div>
                        )}

                        <div className="space-y-3">
                            <button
                                onClick={handleGoogleLogin}
                                disabled={isLoading}
                                className="w-full py-3 bg-white border border-[#E6E8F0] rounded-xl font-medium
                       flex items-center justify-center gap-3
                       hover:bg-[#F1F3F8] active:scale-[0.98] transition-all
                       disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                        <svg className="w-5 h-5" viewBox="0 0 24 24">
                            <path
                                fill="#4285F4"
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                                fill="#34A853"
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                                fill="#FBBC05"
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            />
                            <path
                                fill="#EA4335"
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            />
                        </svg>
                        <span className="text-[#0F172A]">
                            {isLoading ? "接続中..." : "Googleで続ける"}
                        </span>
                    </button>

                    {/* Apple */}
                    <button
                        onClick={handleAppleLogin}
                        disabled={isLoading}
                        className="w-full py-3 bg-[#0F172A] text-white rounded-xl font-medium
                       flex items-center justify-center gap-3
                       hover:bg-[#111827] active:scale-[0.98] transition-all
                       disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="white">
                            <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                        </svg>
                        <span>{isLoading ? "接続中..." : "Appleで続ける"}</span>
                    </button>
                        </div>

                        <p className="mt-6 text-xs text-[#98A2B3] text-center leading-relaxed">
                            続行することで、
                            <a href="#" className="ghst-link">
                                利用規約
                            </a>
                            および
                            <a href="#" className="ghst-link">
                                プライバシーポリシー
                            </a>
                            に同意したことになります。
                        </p>

                        <div className="mt-6 text-center">
                            {isRegisterMode ? (
                                <p className="text-sm text-[#6B7280]">
                                    すでにアカウントをお持ちですか？
                                    <button
                                        onClick={() => router.push("/login?mode=login")}
                                        className="ghst-link ml-1"
                                    >
                                        ログイン
                                    </button>
                                </p>
                            ) : (
                                <p className="text-sm text-[#6B7280]">
                                    アカウントをお持ちでないですか？
                                    <button
                                        onClick={() => router.push("/login?mode=register")}
                                        className="ghst-link ml-1"
                                    >
                                        新規登録
                                    </button>
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
                    <div className="animate-spin w-8 h-8 border-4 border-[#0F172A] border-t-transparent rounded-full" />
                </div>
            }
        >
            <LoginContent />
        </Suspense>
    );
}
