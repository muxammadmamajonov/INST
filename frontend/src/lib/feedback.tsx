/* eslint-disable react-refresh/only-export-components -- lib module: the
   module-level toast/confirmDialog API is colocated with its <FeedbackHost/>.
   The rule only guards dev-time Fast Refresh. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import i18n from '@/i18n';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { useFocusTrap } from '@/hooks/useFocusTrap';

/**
 * App-wide branded feedback: toasts + confirm dialog. Module-level stores so
 * any module can call `toast.error(...)` / `await confirmDialog(...)` without
 * threading context — a single <FeedbackHost/> (mounted in App) renders them.
 * Replaces native alert()/confirm() which looked off-brand and unstyled.
 */

// ── Toasts ───────────────────────────────────────────────────────────────────
type ToastKind = 'success' | 'error' | 'info';
type Toast = { id: number; kind: ToastKind; msg: string };
let toasts: Toast[] = [];
const toastSubs = new Set<() => void>();
let seq = 1;
const emitToasts = () => toastSubs.forEach((f) => f());

function push(kind: ToastKind, msg: string) {
  const id = seq++;
  toasts = [...toasts, { id, kind, msg }];
  emitToasts();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emitToasts();
  }, 4200);
}

function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emitToasts();
}

export const toast = {
  success: (m: string) => push('success', m),
  error:   (m: string) => push('error', m),
  info:    (m: string) => push('info', m),
};

// ── Confirm ──────────────────────────────────────────────────────────────────
interface ConfirmOpts {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
interface ConfirmReq extends ConfirmOpts { resolve: (ok: boolean) => void }
let confirmReq: ConfirmReq | null = null;
const confirmSubs = new Set<() => void>();
const emitConfirm = () => confirmSubs.forEach((f) => f());

export function confirmDialog(opts: string | ConfirmOpts): Promise<boolean> {
  const o: ConfirmOpts = typeof opts === 'string' ? { message: opts } : opts;
  return new Promise((resolve) => {
    confirmReq = { ...o, resolve };
    emitConfirm();
  });
}

// ── Host ─────────────────────────────────────────────────────────────────────
export function FeedbackHost() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    toastSubs.add(f);
    confirmSubs.add(f);
    return () => { toastSubs.delete(f); confirmSubs.delete(f); };
  }, []);

  const settle = (ok: boolean) => {
    const req = confirmReq;
    confirmReq = null;
    force((n) => n + 1);
    req?.resolve(ok);
  };

  const req = confirmReq;
  const confirmPanelRef = useRef<HTMLDivElement>(null);
  // (#161) Esc-to-cancel + focus-trap + focus-return on the confirm dialog.
  useFocusTrap(confirmPanelRef, !!req, () => settle(false));

  return createPortal(
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[130] flex flex-col items-center gap-2 px-4 pt-[max(12px,env(safe-area-inset-top))]">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-pop animate-in slide-in-from-top',
              t.kind === 'success' && 'border-success/30 bg-[color:var(--c-success-soft,#e6f4ec)] text-[color:var(--c-success-strong)]',
              t.kind === 'error'   && 'border-danger/30 bg-[color:var(--c-danger-soft)] text-[color:var(--c-danger-strong)]',
              t.kind === 'info'    && 'border-info/30 bg-info-soft text-info-strong',
            )}
          >
            {t.kind === 'success' && <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
            {t.kind === 'error' && <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
            {t.kind === 'info' && <Info size={16} className="mt-0.5 shrink-0" />}
            <span className="min-w-0 flex-1">{t.msg}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Close"
              className="-mr-1 -mt-0.5 grid min-h-6 min-w-6 shrink-0 place-items-center rounded p-0.5 opacity-60 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      {req && (
        <div className="fixed inset-0 z-[130] grid place-items-center px-4" role="dialog" aria-modal="true">
          <button type="button" aria-label={req.cancelLabel ?? i18n.t('common.cancel')} onClick={() => settle(false)} className="absolute inset-0 bg-ink/55 backdrop-blur-sm" />
          <div ref={confirmPanelRef} className="relative w-full max-w-sm rounded-card border border-line bg-surface p-6 shadow-pop">
            {req.title && <h2 className="text-lg font-semibold leading-tight">{req.title}</h2>}
            <p className={cn('text-sm text-ink-soft', req.title && 'mt-2')}>{req.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => settle(false)}>
                {req.cancelLabel ?? i18n.t('common.cancel')}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => settle(true)}
                className={req.danger ? 'bg-danger hover:brightness-110' : undefined}
              >
                {req.confirmLabel ?? i18n.t('common.confirm')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}
