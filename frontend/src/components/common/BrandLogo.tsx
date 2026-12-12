import { cn } from "@/lib/utils";

export function BrandLogo({ className, showWordmark = true }: { className?: string; showWordmark?: boolean }) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#635BFF] text-white shadow-sm">
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2.4">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h10M4 12h16M4 17h12" />
          <circle cx="18" cy="7" r="2" fill="currentColor" stroke="none" />
        </svg>
      </div>
      {showWordmark && (
        <span className="text-[17px] font-semibold tracking-tight text-[#171923] dark:text-white">
          ClientFlow
        </span>
      )}
    </div>
  );
}
