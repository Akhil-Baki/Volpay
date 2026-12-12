import React from "react";
import { Link } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { useTheme } from "@/contexts/ThemeContext";

interface AuthLayoutProps {
  children: React.ReactNode;
  topSlot?: React.ReactNode;
  maxWidthClass?: string;
}

export function AuthLayout({ children, topSlot, maxWidthClass = "max-w-[440px]" }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen relative bg-[#F8F9FC] dark:bg-[#0B0D14] flex flex-col items-center justify-center px-4 py-10 overflow-hidden">
      {/* Subtle restrained ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#EEF0FF]/70 via-[#F8F9FC]/40 to-transparent dark:from-[#635BFF]/10 dark:via-transparent"
      />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle color theme"
        className="fixed top-4 right-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E8EAF0] dark:border-slate-800 bg-white dark:bg-[#131622] text-[#737789] hover:text-[#171923] dark:hover:text-white shadow-soft transition"
      >
        {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>

      <div className="relative z-10 mb-7">
        <Link to="/" aria-label="ClientFlow Home">
          <BrandLogo />
        </Link>
      </div>

      <div className={`relative z-10 w-full ${maxWidthClass}`}>
        {topSlot}
        {children}
      </div>

      <p className="relative z-10 mt-8 text-xs text-[#737789] dark:text-slate-500">
        Your clients. Your projects. Under control.
      </p>
    </div>
  );
}
