import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2, X } from 'lucide-react';

export type ConfirmVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmVariant;
}

interface ConfirmContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export const useConfirm = (): ((options: ConfirmOptions) => Promise<boolean>) => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used inside ConfirmProvider');
  }
  return ctx.confirm;
};

interface ActiveRequest extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queue, setQueue] = useState<ActiveRequest[]>([]);
  const active = queue[0] || null;
  const resolveRef = useRef<((val: boolean) => void) | null>(null);
  resolveRef.current = active?.resolve || null;

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setQueue((prev) => [...prev, { ...options, resolve }]);
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    setQueue((prev) => {
      const [first, ...rest] = prev;
      if (first) {
        setTimeout(() => first.resolve(result), 0);
      }
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, handleClose]);

  const variant: ConfirmVariant = active?.variant || 'danger';

  const variantStyles = {
    danger: {
      iconBg: 'bg-red-50 text-red-600 border-red-100',
      icon: <Trash2 size={22} className="text-red-600" />,
      btnBg: 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/25'
    },
    warning: {
      iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
      icon: <AlertTriangle size={22} className="text-amber-600" />,
      btnBg: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/25'
    },
    primary: {
      iconBg: 'bg-blue-50 text-blue-600 border-blue-100',
      icon: <Info size={22} className="text-blue-600" />,
      btnBg: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/25'
    }
  }[variant];

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      {children}

      {active && (
        <div
          className="fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => handleClose(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-confirm-title"
        >
          <div
            className="bg-white rounded-3xl w-full max-w-sm shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${variantStyles.iconBg}`}>
                  {variantStyles.icon}
                </div>
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer bg-transparent border-none"
                  aria-label="Close confirmation"
                >
                  <X size={17} />
                </button>
              </div>

              <h3 id="app-confirm-title" className="text-base sm:text-lg font-black text-slate-900 mt-3.5 leading-snug">
                {active.title}
              </h3>

              <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1.5 whitespace-pre-line">
                {active.message}
              </p>

              <div className="flex items-center gap-2.5 mt-6">
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="flex-1 py-2.5 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-extrabold cursor-pointer transition-colors"
                >
                  {active.cancelText || 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => handleClose(true)}
                  className={`flex-1 py-2.5 px-4 rounded-2xl border-none text-xs font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all ${variantStyles.btnBg}`}
                >
                  <CheckCircle2 size={14} />
                  <span>{active.confirmText || 'OK'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
};
