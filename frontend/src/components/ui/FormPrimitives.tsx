import React, { forwardRef, useState } from "react";
import { Eye, EyeOff, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function FormLabel({
  children,
  htmlFor,
  className,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        "block text-xs font-semibold uppercase tracking-wide text-[#737789] dark:text-slate-400 mb-1.5",
        className
      )}
    >
      {children}
    </label>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{message}</p>;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  action,
  children,
}: {
  label?: string;
  htmlFor?: string;
  error?: string | null;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      {(label || action) && (
        <div className="flex items-center justify-between mb-1.5">
          {label ? (
            <label
              htmlFor={htmlFor}
              className="block text-xs font-semibold uppercase tracking-wide text-[#737789] dark:text-slate-400"
            >
              {label}
            </label>
          ) : (
            <span />
          )}
          {action}
        </div>
      )}
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-[#737789] dark:text-slate-400">{hint}</p>}
      <FormError message={error} />
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  wrapperClassName?: string;
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { leftIcon, rightElement, className, wrapperClassName, hasError, ...props },
  ref
) {
  return (
    <div className={cn("relative flex items-center w-full", wrapperClassName)}>
      {leftIcon && (
        <span className="pointer-events-none absolute left-3.5 flex items-center justify-center text-[#737789] dark:text-slate-400">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        className={cn(
          "w-full h-11 rounded-[10px] border bg-white dark:bg-[#0F121D] text-sm text-[#171923] dark:text-slate-100 placeholder:text-[#737789] dark:placeholder:text-slate-500 transition",
          "focus:outline-none focus:ring-2",
          hasError
            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
            : "border-[#E8EAF0] dark:border-slate-700 focus:border-[#635BFF] focus:ring-[#635BFF]/15",
          leftIcon ? "pl-10" : "pl-3.5",
          rightElement ? "pr-10" : "pr-3.5",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
        {...props}
      />
      {rightElement && (
        <span className="absolute right-2.5 flex items-center justify-center">{rightElement}</span>
      )}
    </div>
  );
});

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, "type" | "rightElement">>(
  function PasswordInput(props, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <Input
        ref={ref}
        type={visible ? "text" : "password"}
        rightElement={
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setVisible((v) => !v)}
            className="rounded-md p-1 text-[#737789] hover:text-[#171923] dark:hover:text-white transition"
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
        {...props}
      />
    );
  }
);

export interface SearchInputProps extends Omit<InputProps, "type" | "leftIcon" | "rightElement"> {
  onClear?: () => void;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onClear, className, wrapperClassName, ...props },
  ref
) {
  const hasValue = typeof value === "string" ? value.length > 0 : Boolean(value);
  return (
    <Input
      ref={ref}
      type="search"
      value={value}
      wrapperClassName={wrapperClassName}
      className={cn("[&::-webkit-search-cancel-button]:hidden", className)}
      leftIcon={<Search className="h-4 w-4" />}
      rightElement={
        hasValue && onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="rounded-md p-1 text-[#737789] hover:text-[#171923] dark:hover:text-white transition"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : undefined
      }
      {...props}
    />
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
>(function Select({ className, hasError, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        "w-full h-11 rounded-[10px] border bg-white dark:bg-[#0F121D] px-3.5 text-sm text-[#171923] dark:text-slate-100 transition",
        "focus:outline-none focus:ring-2",
        hasError
          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
          : "border-[#E8EAF0] dark:border-slate-700 focus:border-[#635BFF] focus:ring-[#635BFF]/15",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(function Textarea({ className, hasError, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-[10px] border bg-white dark:bg-[#0F121D] px-3.5 py-2.5 text-sm text-[#171923] dark:text-slate-100 placeholder:text-[#737789] dark:placeholder:text-slate-500 transition",
        "focus:outline-none focus:ring-2",
        hasError
          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/15"
          : "border-[#E8EAF0] dark:border-slate-700 focus:border-[#635BFF] focus:ring-[#635BFF]/15",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
});
