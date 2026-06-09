import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Upload } from 'lucide-react';
import { Modal, Field } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { BankCard } from '@/components/ui/CardManager';
import { MoneyInput } from '@/components/ui/FormFields';
import { useTenantTopupInfo, createTopup } from '@/lib/queries';
import { apiErrorMessage } from '@/lib/errors';
import { money } from '@/lib/format';
import { toast } from '@/lib/feedback';
import { openExternalLink } from '@/lib/telegram';
import { useSubmitGuard } from '@/hooks/useSubmitGuard';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { downscaleImage, isAllowedImage, IMAGE_MAX_BYTES, IMAGE_MAX_MB } from '@/lib/image';

interface Props { open: boolean; onClose: () => void }

type Method = 'card' | 'payme' | 'click';

/** Tenant balance top-up: pay online (Payme/Click) or transfer to a platform
 *  card and upload the receipt for manual approval. */
export function TopUpModal({ open, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language ?? 'uz') as 'uz' | 'ru';
  const qc = useQueryClient();
  const info = useTenantTopupInfo();
  const d = info.data;

  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<Method>('card');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [cardId, setCardId] = useState<string>('');
  const { pending: busy, run: runSubmit } = useSubmitGuard();
  // (#547) Prompt before discarding an entered amount/receipt/method on
  // Esc/backdrop/Cancel. cardId is excluded — it auto-defaults to the first card
  // and isn't user-entered work. Successful submit closes via onClose directly.
  const requestClose = useUnsavedGuard(open, JSON.stringify({ amount, method, receipt: receipt?.name ?? null }), onClose);

  const amt = amount;
  const terms = lng === 'ru' ? d?.terms.ru : d?.terms.uz;

  // Validate MIME + downscale the transfer-receipt photo before it's attached.
  const onReceipt = async (f: File | null) => {
    if (!f) { setReceipt(null); return; }
    if (!isAllowedImage(f)) { toast.error(t('topup.receiptNotImage', 'Faqat rasm yuborish mumkin')); return; }
    const prepared = await downscaleImage(f);
    if (prepared.size > IMAGE_MAX_BYTES) {
      toast.error(t('topup.receiptTooLarge', { mb: IMAGE_MAX_MB, defaultValue: `Rasm ${IMAGE_MAX_MB} MB dan kichik bo‘lsin` }));
      return;
    }
    setReceipt(prepared);
  };

  // Default the destination card to the first available one once cards load.
  useEffect(() => {
    const cards = d?.cards ?? [];
    if (!cardId && cards.length > 0) setCardId(cards[0].id);
  }, [d?.cards, cardId]);

  const methods: { key: Method; label: string; show: boolean }[] = [
    { key: 'card', label: t('topup.card', 'Karta o‘tkazmasi'), show: true },
    { key: 'payme', label: 'Payme', show: !!d?.providers.payme },
    { key: 'click', label: 'Click', show: !!d?.providers.click },
  ];

  const submit = () => {
    if (!amt) { toast.error(t('topup.enterAmount', 'Summani kiriting')); return; }
    if (method === 'card' && !receipt) { toast.error(t('topup.receiptRequired', 'Chek rasmini yuklang')); return; }
    if (method === 'card' && !cardId) { toast.error(t('topup.cardRequired', 'Kartani tanlang')); return; }
    // Synchronous one-shot guard — a double-tap can't submit two top-ups.
    void runSubmit(async () => {
      try {
        const r = await createTopup({ amount: amt, method, receipt: receipt ?? undefined, card_id: method === 'card' ? cardId : undefined });
        await qc.invalidateQueries({ queryKey: ['tenant', 'topups'] });
        if (r.checkout_url) {
          openExternalLink(r.checkout_url);
          toast.success(t('topup.redirecting', 'To‘lov sahifasi ochildi'));
        } else {
          toast.success(t('topup.submitted', 'So‘rov yuborildi — tasdiqlanishini kuting'));
        }
        onClose();
        setAmount(0); setReceipt(null); setMethod('card'); setCardId('');
      } catch (ex) {
        const det = (ex as { response?: { data?: { detail?: string } } }).response?.data?.detail;
        toast.error(det === 'provider_not_configured'
          ? t('topup.providerOff', 'Bu to‘lov usuli hali sozlanmagan.')
          : apiErrorMessage(ex));
      }
    });
  };

  return (
    <Modal open={open} onClose={requestClose}
           title={t('topup.title', 'Balansni to‘ldirish')}
           subtitle={d ? `${t('topup.current', 'Joriy balans')}: ${money(d.balance)} ${t('billing.currency')}` : undefined}
           size="md"
           footer={
             <>
               <Button variant="outline" size="md" type="button" onClick={requestClose}>{t('common.cancel', 'Bekor qilish')}</Button>
               <Button variant="primary" size="md" type="button"
                       disabled={busy || !amt || (method === 'card' && (!receipt || !cardId))}
                       onClick={submit}>
                 {busy && <Loader2 size={14} className="animate-spin" />}
                 {method === 'card' ? t('topup.send', 'Yuborish') : t('topup.pay', 'To‘lash')}
               </Button>
             </>
           }>
      <div className="space-y-4">
        <Field label={t('topup.amount', 'Summa')} hint={t('billing.currency')}>
          <MoneyInput value={amount} onChange={setAmount} />
        </Field>

        <div>
          <div className="mb-1.5 text-[11px] uppercase tracking-wider text-muted">{t('topup.method', 'To‘lov usuli')}</div>
          <div className="grid grid-cols-3 gap-2">
            {methods.filter((m) => m.show).map((m) => (
              <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                      className={`h-10 rounded-xl border text-sm font-medium transition ${
                        method === m.key ? 'border-ink bg-ink text-white' : 'border-line bg-cream text-ink-soft hover:border-ink/30'
                      }`}>{m.label}</button>
            ))}
          </div>
        </div>

        {method === 'card' && (
          <div className="space-y-3">
            {(d?.cards?.length ?? 0) > 0 ? (
              <div>
                <div className="mb-2 text-[11px] uppercase tracking-wider text-muted">{t('topup.transferTo', 'Quyidagi kartaga o‘tkazing')}</div>
                <div className="grid gap-3">
                  {d!.cards.map((c) => (
                    <button key={c.id} type="button" onClick={() => setCardId(c.id)}
                            aria-pressed={cardId === c.id}
                            className={`block w-full rounded-2xl text-left transition ${
                              cardId === c.id ? 'ring-2 ring-ink' : 'ring-0'
                            }`}>
                      <BankCard card={c} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-cream px-3 py-2 text-[12px] text-muted">
                {t('topup.noCards', 'Hali qabul qiluvchi karta sozlanmagan. @MuddatoSupport bilan bog‘laning.')}
              </p>
            )}

            <Field label={t('topup.receipt', 'Chek rasmi')} hint={t('topup.receiptHint', 'O‘tkazma tasdig‘i')}>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-ink-soft hover:border-ink/30">
                <Upload size={15} />
                <span className="truncate">{receipt ? receipt.name : t('topup.choose', 'Rasm tanlash')}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden"
                       onChange={(e) => void onReceipt(e.target.files?.[0] ?? null)} />
              </label>
            </Field>
          </div>
        )}

        {method !== 'card' && (
          <p className="rounded-xl border border-line bg-cream px-3 py-2 text-[12px] text-muted">
            {t('topup.onlineNote', 'Tugmani bossangiz to‘lov sahifasi ochiladi. To‘lov tasdiqlangach balans avtomatik to‘ldiriladi.')}
          </p>
        )}

        {terms && (
          <details className="rounded-xl border border-line px-3 py-2 text-[12px]">
            <summary className="cursor-pointer text-muted">{t('topup.terms', 'To‘lov shartlari')}</summary>
            <p className="mt-2 whitespace-pre-wrap text-ink-soft">{terms}</p>
          </details>
        )}
      </div>
    </Modal>
  );
}
