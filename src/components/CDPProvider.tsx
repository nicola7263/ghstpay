"use client";

import { ReactNode, useEffect } from "react";
import { CDPReactProvider } from "@coinbase/cdp-react";

// CDP Project ID - Must be set in environment variables
const CDP_PROJECT_ID = process.env.NEXT_PUBLIC_CDP_PROJECT_ID;

// Validate at build/startup time
if (!CDP_PROJECT_ID) {
    throw new Error(
        "[JPYC PAY] NEXT_PUBLIC_CDP_PROJECT_ID is required. " +
        "Get your project ID from https://portal.cdp.coinbase.com and add it to .env"
    );
}

interface CDPProviderProps {
    children: ReactNode;
}

export function CDPProvider({ children }: CDPProviderProps) {
    return (
        <CDPReactProvider
            config={{
                projectId: CDP_PROJECT_ID!,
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
