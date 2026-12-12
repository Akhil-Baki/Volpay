import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastType = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismiss = (id: number) => setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-2.5 rounded-[12px] border border-[#E8EAF0] dark:border-slate-700 bg-white dark:bg-[#131622] px-4 py-3 shadow-card text-sm text-[#171923] dark:text-slate-100"
          >
            {item.type === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />}
            {item.type === "error" && <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />}
            {item.type === "info" && <Info className="h-4 w-4 text-[#635BFF] mt-0.5 shrink-0" />}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button onClick={() => dismiss(item.id)} className="text-[#737789] hover:text-[#171923]">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
