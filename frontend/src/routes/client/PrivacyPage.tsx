import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { toast, confirmDialog } from '@/lib/feedback';

/** (#248) Customer self-service privacy: download my own data (GDPR access) and
 *  request erasure (a request the shop reviews — never an auto-delete). */
export default function PrivacyPage() {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [requested, setRequested] = useState(false);

  const exportData = async () => {
    setExporting(true);
    try {
      const { data } = await api.get('/me/privacy/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-muddato-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t('common.errorLoading'));
    } finally {
      setExporting(false);
    }
  };

  const requestErasure = async () => {
    const ok = await confirmDialog({
      danger: true,
      title: t('clientPrivacy.eraseTitle'),
      message: t('clientPrivacy.eraseConfirm'),
    });
    if (!ok) return;
    setRequesting(true);
    try {
      await api.post('/me/privacy/erasure-request');
      setRequested(true);
      toast.success(t('clientPrivacy.eraseDone'));
    } catch {
      toast.error(t('common.errorLoading'));
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5 p-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="text-accent" size={22} />
        <h1 className="text-xl font-semibold">{t('clientPrivacy.title')}</h1>
      </div>
      <p className="text-sm text-muted">{t('clientPrivacy.subtitle')}</p>

      <section className="space-y-2 rounded-card border border-line p-4">
        <h2 className="font-medium">{t('clientPrivacy.exportTitle')}</h2>
        <p className="text-sm text-muted">{t('clientPrivacy.exportHint')}</p>
        <Button variant="outline" onClick={exportData} disabled={exporting}>
          {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {t('clientPrivacy.exportBtn')}
        </Button>
      </section>

      <section className="space-y-2 rounded-card border border-line p-4">
        <h2 className="font-medium">{t('clientPrivacy.eraseTitle')}</h2>
        <p className="text-sm text-muted">{t('clientPrivacy.eraseHint')}</p>
        {requested ? (
          <p className="text-sm text-success">{t('clientPrivacy.eraseDone')}</p>
        ) : (
          <Button variant="outline" onClick={requestErasure} disabled={requesting}>
            {requesting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            {t('clientPrivacy.eraseBtn')}
          </Button>
        )}
      </section>
    </div>
  );
}
