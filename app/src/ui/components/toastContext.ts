import { createContext, useContext } from 'react';

export interface ToastOptions {
  message: string;
  /** Optional action, e.g. "Undo". The toast closes after the action runs. */
  actionLabel?: string;
  onAction?: () => void;
  /** Auto-dismiss delay in ms (default 4000). Task 9's undo toast uses 5000. */
  duration?: number;
}

export interface ToastApi {
  show: (opts: ToastOptions) => number;
  dismiss: (id?: number) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}
