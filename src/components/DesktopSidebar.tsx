"use client";

import Link from "next/link";

const navItems = [
    { key: "dashboard", label: "Dashboard", href: "/" },
    { key: "history", label: "Activity", href: "/history" },
    { key: "merchant", label: "Merchant", href: "/merchant" },
    { key: "settings", label: "Settings", href: "/settings" },
];

interface DesktopSidebarProps {
    active?: string;
}

export function DesktopSidebar({ active }: DesktopSidebarProps) {
    return (
        <aside className="hidden lg:flex lg:flex-col lg:justify-between lg:rounded-[24px] lg:bg-white lg:border lg:border-[#E6E8F0] lg:p-5 lg:shadow-sm">
            <div>
                <div className="flex items-center gap-2 px-2 py-2">
                    <div className="w-8 h-8 rounded-[10px] bg-[#d8ff6a] flex items-center justify-center">
                        <img src="/icons/ghostpay2.svg" alt="GhstPay" className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-semibold text-[#0F172A]">ghst pay</div>
                </div>

                <nav className="mt-6 space-y-1">
                    {navItems.map((item) => {
                        const isActive = active === item.key;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition ${
                                    isActive
                                        ? "bg-[#F1F3F8] text-[#0F172A]"
                                        : "text-[#6B7280] hover:bg-[#F1F3F8] hover:text-[#0F172A]"
                                }`}
                            >
                                <span className="inline-block w-2 h-2 rounded-full bg-current opacity-60" />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
            </div>

            <div className="border-t border-[#E6E8F0] pt-4">
                <Link
                    href="/settings"
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium text-[#6B7280] hover:bg-[#F1F3F8] hover:text-[#0F172A]"
                >
                    <span>Account</span>
                    <span className="text-xs text-[#98A2B3]">Settings</span>
                </Link>
            </div>
        </aside>
    );
}
