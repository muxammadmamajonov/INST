import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Camera, CheckCircle2, FileText, Loader2, Upload, X,
} from 'lucide-react';
import { useMyInstallment } from '@/lib/queries';
import { api } from '@/lib/api';
import { CardInstructions } from '@/components/ui/CardInstructions';
import { apiErrorMessage } from '@/lib/errors';
import { money } from '@/lib/format';
import { formatMoney, MONEY_MAX } from '@/components/ui/FormFields';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';
import { downscaleImage, isAllowedImage, IMAGE_MAX_BYTES, IMAGE_MAX_MB } from '@/lib/image';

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

  // (#369) The tenant's card/transfer details — fetched here too (not passed
  // via URL) so a direct Telegram deep link to this page still shows where to
  // pay before asking for the receipt photo. Non-blocking enhancement.
  const [cardInstructions, setCardInstructions] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    api.get<{ card_instructions: string | null }>(`/me/installments/${id}/payment-methods`)
      .then((r) => setCardInstructions(r.data.card_instructions))
      .catch(() => { /* panel is optional — upload still works without it */ });
  }, [id]);

  const [amount, setAmount] = useState<string>(params.get('amount') ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const { pending: uploading, run: runUpload } = useSubmitGuard();
  const [preparing, setPreparing] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Revoke the last object URL when it's replaced or on unmount — the preview
  // blob otherwise leaks for the page's lifetime.
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  // PDFs are a valid receipt here in addition to raster images.
  const isAcceptedReceipt = (f: File) => isAllowedImage(f) || f.type === 'application/pdf';

  const onFile = async (f: File | null) => {
    setErr(null);
    if (!f) { setFile(null); setPreviewUrl(null); return; }
    // Validate MIME by type (not just the picker's accept attr).
    if (!isAcceptedReceipt(f)) {
      setErr(t('client.receiptNotImage', 'Faqat rasm yuborish mumkin'));
      return;
    }
    // Downscale large phone photos client-side before enforcing the cap, so an
    // 8–12 MB camera JPEG sails through; PDFs/HEIC pass through untouched.
    setPreparing(true);
    let prepared = f;
    try {
      prepared = await downscaleImage(f);
    } finally {
      setPreparing(false);
    }
    if (prepared.size > IMAGE_MAX_BYTES) {
      setErr(t('client.receiptTooLarge', { mb: IMAGE_MAX_MB, defaultValue: `Rasm ${IMAGE_MAX_MB} MB dan kichik bo'lishi kerak` }));
      return;
    }
    setFile(prepared);
    setPreviewUrl(URL.createObjectURL(prepared));
  };

  const submit = () => {
    if (!file || !id || !amount) return;
    setErr(null);
    // Synchronous one-shot guard — a double-tap can't upload two receipts.
    void runUpload(async () => {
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
        setErr(apiErrorMessage(e));
      }
    });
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
  // (#410) A bad/stale :id or a failed fetch used to `return null` — a blank
  // white trap state inside the Mini-App with no way back. Match the sibling
  // InstallmentDetailPage error card instead.
  if (inst.isError || !i) {
    return (
      <div className="mx-auto w-full max-w-[440px] py-12 text-center">
        <AlertTriangle className="mx-auto text-danger" size={28} />
        <div className="mt-2 text-sm">{t('client.notFound', 'Kredit topilmadi')}</div>
        <button
          onClick={() => nav(`/${locale}/me`)}
          className="mt-4 inline-flex items-center gap-1 text-[13px] text-accent hover:underline"
        >
          <ArrowLeft size={14} /> {t('client.back', 'Orqaga')}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <button onClick={() => nav(-1)} className="mb-2 -ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-2.5 text-[12px] text-muted hover:bg-ink/5">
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

      {/* (#369) Where/how to pay — before the proof-of-payment ask. */}
      {cardInstructions && (
        <div className="mb-4">
          <CardInstructions text={cardInstructions} />
        </div>
      )}

      {/* Amount */}
      <div className="mb-4 rounded-card border border-line bg-surface p-4">
        <label htmlFor="receipt-amount" className="block text-[11px] uppercase tracking-wider text-muted">{t('client.amount', 'Summa')}</label>
        <div className="mt-1 flex items-baseline gap-2">
          <input
            id="receipt-amount"
            aria-label={t('client.amount', 'Summa')}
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
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={preparing}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line bg-surface px-4 py-12 text-sm disabled:opacity-60"
          >
            {preparing ? <Loader2 size={28} className="animate-spin text-accent" /> : <Camera size={28} className="text-accent" />}
            <span className="font-medium">{preparing ? t('client.receiptPreparing', 'Tayyorlanmoqda…') : t('client.tapToCapture', 'Chek rasmini olish')}</span>
            <span className="text-[11px] text-muted">JPEG / PNG / PDF · max {IMAGE_MAX_MB} MB</span>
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
        disabled={!file || !amount || Number(amount) <= 0 || uploading || preparing}
        onClick={submit}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-pill bg-ink px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
        {t('client.sendReceipt', 'Chekni yuborish')}
      </button>
    </div>
  );
}
