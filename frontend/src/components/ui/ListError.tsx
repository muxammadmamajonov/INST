import { useTranslation } from 'react-i18next';

/** Shared error state for list pages — distinguishes a fetch FAILURE from a
 *  genuinely empty list (#157), so a network/server error no longer reads as
 *  "no data". Offers a retry. */
export function ListError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="card px-6 py-12 text-center text-sm">
      <p className="text-danger">{t('common.loadError', "Ma'lumotlarni yuklab bo'lmadi")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center rounded-pill bg-ink px-4 py-1.5 text-[13px] font-medium text-white hover:brightness-110"
      >
        {t('common.retry', 'Qayta urinish')}
      </button>
    </div>
  );
}
