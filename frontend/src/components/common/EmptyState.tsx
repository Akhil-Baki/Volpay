import React from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="cf-card flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF0FF] dark:bg-[#635BFF]/15 text-[#635BFF]">
        {icon}
      </div>
      <h4 className="text-base font-semibold text-[#171923] dark:text-white">{title}</h4>
      <p className="mt-1 max-w-sm text-sm text-[#737789] dark:text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SkeletonCard({ className = "h-28" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[12px] bg-slate-200/70 dark:bg-slate-800/70 ${className}`} />;
}
