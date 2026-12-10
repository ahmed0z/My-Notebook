import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface PendingRequest extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

function useLocalConfirmState() {
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const pendingRef = useRef<PendingRequest | null>(null);
  pendingRef.current = pending;

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (pendingRef.current) {
        pendingRef.current.resolve(false);
      }
      setPending({ ...options, resolve });
    });
  }, []);

  const handleConfirm = useCallback(() => {
    if (!pendingRef.current) return;
    pendingRef.current.resolve(true);
    setPending(null);
  }, []);

  const handleCancel = useCallback(() => {
    if (!pendingRef.current) return;
    pendingRef.current.resolve(false);
    setPending(null);
  }, []);

  const dialog = (
    <ConfirmDialog
      isOpen={Boolean(pending)}
      title={pending?.title ?? ''}
      message={pending?.message ?? ''}
      confirmLabel={pending?.confirmLabel}
      cancelLabel={pending?.cancelLabel}
      tone={pending?.tone}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  );

  return { confirm, dialog };
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { confirm, dialog } = useLocalConfirmState();
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog}
    </ConfirmContext.Provider>
  );
};

/**
 * Returns an async confirm() helper backed by ConfirmProvider when available,
 * or a local ConfirmDialog portal when rendered standalone (e.g. in tests).
 */
export function useConfirmDialog(): {
  confirm: ConfirmFn;
  confirmDialogElement: React.ReactNode;
} {
  const ctxConfirm = useContext(ConfirmContext);
  const local = useLocalConfirmState();

  if (ctxConfirm) {
    return { confirm: ctxConfirm, confirmDialogElement: null };
  }
  return { confirm: local.confirm, confirmDialogElement: local.dialog };
}
