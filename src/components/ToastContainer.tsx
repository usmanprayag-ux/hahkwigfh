import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { SPRING_MODAL } from '../utils/motion';

export function ToastContainer() {
  const toasts = useTaskFlowStore((s) => s.toasts);
  const dismissToast = useTaskFlowStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const icon =
            toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
            ) : toast.type === 'warning' ? (
              <TriangleAlert className="w-4 h-4 text-[#F59E0B] shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-[#111113] dark:text-zinc-100 shrink-0" />
            );

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, x: 24, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.95 }}
              transition={SPRING_MODAL}
              className="pointer-events-auto flex items-start gap-3 glass-card rounded-2xl px-4 py-3 shadow-xl shadow-zinc-900/10 dark:shadow-black/40"
            >
              <div className="mt-0.5">{icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#111113] dark:text-zinc-100 leading-snug">
                  {toast.message}
                </p>
                {toast.detail && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    {toast.detail}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
