"use client";

import { useRef, useCallback } from "react";

export interface NumPadProps {
    value: string;
    onChange: (value: string) => void;
    maxLength?: number;
    onConfirm?: () => void;
    confirmText?: string;
}

export default function NumPad({
    value,
    onChange,
    maxLength = 9,
    onConfirm,
    confirmText = "確定"
}: NumPadProps) {
    const longPressTimer = useRef<NodeJS.Timeout | null>(null);
    const isLongPress = useRef(false);

    const handleInput = useCallback(
        (digit: string) => {
            if (value.length >= maxLength) return;

            // Don't allow leading zeros (except for "00" button which adds two zeros if value exists)
            if (value === "0" && digit === "0") return;
            if (value === "" && digit === "00") return;

            const newValue = value === "0" ? digit : value + digit;
            onChange(newValue);
        },
        [value, onChange, maxLength]
    );

    const handleDelete = useCallback(() => {
        if (value.length <= 1) {
            onChange("");
        } else {
            onChange(value.slice(0, -1));
        }
    }, [value, onChange]);

    const handleClear = useCallback(() => {
        onChange("");
    }, [onChange]);

    // Long press handlers for clear
    const handleDeleteStart = useCallback(() => {
        isLongPress.current = false;
        longPressTimer.current = setTimeout(() => {
            isLongPress.current = true;
            handleClear();
        }, 500);
    }, [handleClear]);

    const handleDeleteEnd = useCallback(() => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
            longPressTimer.current = null;
        }
        if (!isLongPress.current) {
            handleDelete();
        }
    }, [handleDelete]);

    const buttons = [
        ["7", "8", "9"],
        ["4", "5", "6"],
        ["1", "2", "3"],
        ["0", "00", "×"],
    ];

    return (
        <div className="w-full space-y-3">
            <div className="grid grid-cols-3 gap-2">
                {buttons.flat().map((btn) => (
                    <button
                        key={btn}
                        type="button"
                        className={`
                            h-16 rounded-xl text-2xl font-medium
                            transition-all active:scale-95
                            ${btn === "×"
                                ? "bg-[#F5F7FA] text-[#6B7280]"
                                : "bg-[#F5F7FA] text-[#1A1A2E] hover:bg-[#E5E7EB]"
                            }
                        `}
                        onClick={() => {
                            if (btn !== "×") handleInput(btn);
                        }}
                        onMouseDown={() => {
                            if (btn === "×") handleDeleteStart();
                        }}
                        onMouseUp={() => {
                            if (btn === "×") handleDeleteEnd();
                        }}
                        onMouseLeave={() => {
                            if (btn === "×" && longPressTimer.current) {
                                clearTimeout(longPressTimer.current);
                                longPressTimer.current = null;
                            }
                        }}
                        onTouchStart={() => {
                            if (btn === "×") handleDeleteStart();
                        }}
                        onTouchEnd={() => {
                            if (btn === "×") handleDeleteEnd();
                        }}
                    >
                        {btn}
                    </button>
                ))}
            </div>

            {onConfirm && (
                <button
                    type="button"
                    onClick={onConfirm}
                    disabled={!value || value === "0"}
                    className="w-full h-14 bg-[#0033FF] text-white rounded-xl text-lg font-semibold
                             disabled:opacity-50 disabled:cursor-not-allowed
                             active:scale-[0.98] transition-all"
                >
                    {confirmText}
                </button>
            )}
        </div>
    );
}

