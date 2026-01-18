"use client";

import { ReactNode } from "react";
import { CDPReactProvider } from "@coinbase/cdp-react";

// CDP Project ID - Must be set in environment variables
const CDP_PROJECT_ID = process.env.NEXT_PUBLIC_CDP_PROJECT_ID;

interface CDPProviderProps {
    children: ReactNode;
}

export function CDPProvider({ children }: CDPProviderProps) {
    // Show error UI instead of throwing during build
    if (!CDP_PROJECT_ID) {
        console.error(
            "[JPYC PAY] NEXT_PUBLIC_CDP_PROJECT_ID is required. " +
            "Get your project ID from https://portal.cdp.coinbase.com and add it to .env"
        );

        // During build or if env var missing, show placeholder
        return (
            <div className="min-h-screen flex items-center justify-center bg-white">
                <div className="text-center p-6">
                    <div className="text-4xl mb-4">⚠️</div>
                    <h1 className="text-xl font-bold text-[#1A1A2E] mb-2">
                        設定エラー
                    </h1>
                    <p className="text-[#6B7280] text-sm max-w-xs">
                        CDP_PROJECT_ID が設定されていません。
                        環境変数を確認してください。
                    </p>
                </div>
            </div>
        );
    }

    return (
        <CDPReactProvider
            config={{
                projectId: CDP_PROJECT_ID,
                ethereum: {
                    // Create Smart Account on login for seamless UX
                    createOnLogin: "smart",
                },
                appName: "JPYC PAY",
            }}
        >
            {children}
        </CDPReactProvider>
    );
}
