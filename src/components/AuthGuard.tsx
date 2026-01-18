"use client";

import { useEffect, ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useIsSignedIn, useIsInitialized } from "@coinbase/cdp-hooks";
import Cookies from "js-cookie";

const SESSION_COOKIE_NAME = "jpyc_pay_session";

// Pages that don't require authentication
const PUBLIC_PATHS = ["/onboarding", "/login"];

interface AuthGuardProps {
    children: ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
    const router = useRouter();
    const pathname = usePathname();
    const { isSignedIn } = useIsSignedIn();
    const { isInitialized } = useIsInitialized();

    useEffect(() => {
        if (!isInitialized) return;

        const isPublicPath = PUBLIC_PATHS.some((path) => pathname.startsWith(path));

        // CDP's isSignedIn is the source of truth
        // Cookie is only used as a fallback hint, not for authentication
        if (!isSignedIn && !isPublicPath) {
            // Clear any stale session cookie
            Cookies.remove(SESSION_COOKIE_NAME);
            // Redirect to onboarding
            router.push("/onboarding");
        }
    }, [isSignedIn, isInitialized, pathname, router]);

    // Show loading while CDP is initializing
    if (!isInitialized && !PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-[#0033FF] border-t-transparent rounded-full" />
            </div>
        );
    }

    return <>{children}</>;
}
