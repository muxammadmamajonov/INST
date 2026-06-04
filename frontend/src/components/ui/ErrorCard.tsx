import { useTranslation } from 'react-i18next';
import { RotateCw } from 'lucide-react';

/**
 * Shared "fetch failed" state with an optional retry button. Mirrors the error
 * branch baked into DataTable so admin list pages that build their own list
 * markup (RowCard lists, ItemList, …) render a *failure* state instead of the
 * empty state — otherwise a 401/5xx looks like "there's no data here" and
 * misleads admins. Reuses the existing common.loadFailed / common.retry keys.
 */
export function ErrorCard({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
      <p className="text-sm text-danger">{message ?? t('common.loadFailed', "Ma'lumot olinmadi.")}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-soft hover:bg-ink/5"
        >
          <RotateCw size={14} /> {t('common.retry', 'Qayta urinish')}
        </button>
      )}
    </div>
  );
}
