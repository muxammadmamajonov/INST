import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Camera, CheckCircle2, FileText, Loader2, Upload, X,
} from 'lucide-react';
import { useMyInstallment } from '@/lib/queries';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { formatMoney, MONEY_MAX } from '@/components/ui/FormFields';

/** /me/installments/:id/receipt
 *
 *  Cash flow: customer pays at the shop in cash, snaps a photo of the
 *  receipt the tenant prints, uploads it here. We POST multipart to
 *  /me/payments/upload-receipt; the tenant gets a Telegram notification
 *  with an "Approve" link.
 */
export default function ClientReceiptUploadPage() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const nav = useNavigate();
  const inst = useMyInstallment(id);

  const [amount, setAmount] = useState<string>(params.get('amount') ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const onFile = (f: File | null) => {
    setErr(null);
    if (!f) { setFile(null); setPreviewUrl(null); return; }
    if (f.size > 6 * 1024 * 1024) {
      setErr(t('client.receiptTooLarge', 'Rasm 6 MB dan kichik bo\'lishi kerak'));
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'].includes(f.type)) {
      setErr(t('client.receiptNotImage', 'Faqat rasm yuborish mumkin'));
      return;
    }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const submit = async () => {
    if (!file || !id || !amount) return;
    setUploading(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('installment_id', id);
      fd.append('amount', amount);
      fd.append('file', file);
      await api.post('/me/payments/upload-receipt', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDone(true);
    } catch (e) {
      const ex = e as { response?: { data?: { detail?: string } }; message?: string };
      setErr(ex.response?.data?.detail ?? ex.message ?? 'failed');
    } finally {
      setUploading(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto w-full max-w-[420px]">
        <div className="rounded-card border border-success/30 bg-success/10 p-6 text-center">
          <CheckCircle2 className="mx-auto text-success" size={40} />
          <div className="mt-3 text-base font-semibold">
            {t('client.receiptSent', 'Chek yuborildi')}
          </div>
          <p className="mt-1 text-[12px] text-ink-soft">
            {t('client.receiptPendingApproval',
               'Do\'kon egasi chekni tekshirib tasdiqlaydi. Tasdiqlangach, qarz qoldiq yangilanadi.')}
          </p>
          <button
            onClick={() => nav(`/${locale}/me/installments/${id}`)}
            className="mt-4 inline-flex items-center gap-1 rounded-pill bg-ink px-4 py-2 text-[13px] font-medium text-white"
          >
            {t('client.back', 'Orqaga')}
          </button>
        </div>
      </div>
    );
  }

  if (inst.isLoading) {
    return <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-accent" /></div>;
  }
  const i = inst.data;
  if (!i) return null;

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-[12px] text-muted">
        <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
      </button>

      <header className="mb-4">
        <div className="text-[11px] uppercase tracking-wider text-muted">{i.tenant.name}</div>
        <h1 className="text-lg font-semibold">{t('client.uploadReceiptTitle', 'Chek foto yuborish')}</h1>
        <p className="mt-1 text-[12px] text-muted">
          {t('client.uploadReceiptHint',
             'Do\'konda naqd to\'laganingizda olingan chek rasmini yuboring. Do\'kon egasi tasdiqlagach, qarz qoldiq yangilanadi.')}
        </p>
      </header>

      {/* Amount */}
      <div className="mb-4 rounded-card border border-line bg-surface p-4">
        <div className="text-[11px] uppercase tracking-wider text-muted">{t('client.amount', 'Summa')}</div>
        <div className="mt-1 flex items-baseline gap-2">
          <input
            inputMode="numeric"
            value={amount ? formatMoney(Number(amount)) : ''}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, '').slice(0, 12);
              setAmount(d ? String(Math.min(Number(d), (Number(i.remaining) || MONEY_MAX), MONEY_MAX)) : d);
            }}
            placeholder={money(i.monthly_amount)}
            className="w-full bg-transparent text-[28px] font-semibold tabular-nums leading-none outline-none"
          />
          <span className="text-sm">{t('billing.currency')}</span>
        </div>
        <button type="button" onClick={() => setAmount(String(i.monthly_amount))}
                className="mt-2 rounded-pill bg-cream px-3 py-1 text-[12px] font-medium text-ink-soft hover:bg-ink/5">
          {t('client.amountMonthly', 'Oylik')}: {money(i.monthly_amount)}
        </button>
      </div>

      {/* File picker */}
      {!previewUrl ? (
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <button
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line bg-surface px-4 py-12 text-sm"
          >
            <Camera size={28} className="text-accent" />
            <span className="font-medium">{t('client.tapToCapture', 'Chek rasmini olish')}</span>
            <span className="text-[11px] text-muted">JPEG / PNG / PDF · max 6 MB</span>
          </button>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-card border border-line">
          {file?.type === 'application/pdf' ? (
            <div className="flex items-center gap-3 bg-cream px-4 py-6">
              <FileText size={28} className="text-accent" />
              <span className="truncate text-[13px] font-medium">{file.name}</span>
            </div>
          ) : (
            <img src={previewUrl} alt="" className="w-full max-h-[420px] object-contain bg-cream" />
          )}
          <button
            onClick={() => onFile(null)}
            className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-ink shadow"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {err && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-[12px] text-danger">
          <AlertTriangle size={14} /> {err}
        </div>
      )}

      <button
        disabled={!file || !amount || Number(amount) <= 0 || uploading}
        onClick={submit}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-pill bg-ink px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
        {t('client.sendReceipt', 'Chekni yuborish')}
      </button>
    </div>
  );
}
