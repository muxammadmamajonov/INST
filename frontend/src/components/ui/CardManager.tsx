import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import humoLogo from '@/assets/card-schemes/humo.png';
import uzcardLogo from '@/assets/card-schemes/uzcard.png';
import visaLogo from '@/assets/card-schemes/visa.png';
import unionpayLogo from '@/assets/card-schemes/unionpay.png';
import mastercardLogo from '@/assets/card-schemes/mastercard.png';
import mirLogo from '@/assets/card-schemes/mir.png';
import maestroLogo from '@/assets/card-schemes/maestro.png';

export interface PayoutCard {
  id: string;
  number: string;          // digits only, full PAN (receiving card, shown to payers)
  holder?: string;
  scheme?: string;         // uzcard | humo | visa | mastercard | unionpay | ...
  bank?: string;           // issuing bank name (Aloqabank, TBC, …)
}

const onlyDigits = (s: string) => s.replace(/\D/g, '');
const groups = (digits: string) => digits.replace(/(.{4})/g, '$1 ').trim();
const rid = () => Math.random().toString(36).slice(2, 10);

/** Drop cards with a duplicate full PAN (keep the first). (#45) */
const dedupeCards = (list: PayoutCard[]): PayoutCard[] => {
  const seen = new Set<string>();
  return list.filter((c) => {
    const key = onlyDigits(c.number);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Local prefix detection — used only as an offline fallback for the scheme.
function localScheme(digits: string): string | null {
  if (digits.startsWith('8600') || digits.startsWith('5614')) return 'uzcard';
  if (digits.startsWith('9860')) return 'humo';
  if (digits.startsWith('62') || digits.startsWith('81')) return 'unionpay';
  if (/^220[0-4]/.test(digits)) return 'mir';
  if (/^(5018|5020|5038|5893|6304|6759|676[0-3])/.test(digits)) return 'maestro';
  if (digits.startsWith('4')) return 'visa';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  return null;
}

// binlist returns scheme names like "humocard"/"uzcard"/"unionpay" — normalise
// to the keys our card designs use.
function normScheme(s?: string): string | undefined {
  if (!s) return undefined;
  const v = s.toLowerCase();
  if (v.startsWith('humo')) return 'humo';
  if (v.startsWith('uzcard')) return 'uzcard';
  if (v.includes('union')) return 'unionpay';
  if (v.includes('maestro')) return 'maestro';
  if (v.startsWith('mir')) return 'mir';
  if (v.includes('visa')) return 'visa';
  if (v.includes('master')) return 'mastercard';
  return v;
}

// Cache BIN lookups by 8-digit prefix so retyping a card doesn't re-hit binlist.
const binCache = new Map<string, { scheme?: string; bank?: string }>();

/** Scheme + issuing-bank lookup via binlist. binlist DOES cover the Uzbek
 *  schemes (UZCARD → e.g. "Nbu", HUMO → e.g. "Ipoteka Bank"), so we always
 *  query it; local prefix detection is only an offline scheme fallback. We
 *  never invent a bank name — if binlist has none, bank stays empty. */
async function lookupBin(digits: string): Promise<{ scheme?: string; bank?: string }> {
  const bin = digits.slice(0, 8);
  const cached = binCache.get(bin);
  if (cached) return cached;
  const local = localScheme(digits);
  try {
    const res = await fetch(`https://lookup.binlist.net/${bin}`, {
      headers: { 'Accept-Version': '3' },
    });
    if (!res.ok) return { scheme: local ?? undefined };
    const j = (await res.json()) as { scheme?: string; bank?: { name?: string } };
    const out = { scheme: normScheme(j.scheme) || local || undefined, bank: j.bank?.name };
    binCache.set(bin, out);
    return out;
  } catch {
    return { scheme: local ?? undefined };
  }
}

interface SchemeStyle {
  bg: string;        // card background (CSS gradient)
  light?: boolean;   // light card → use dark text
  logo?: string;     // network logo, bundled internally
  logoH: number;     // rendered logo height in px
}

// Each scheme gets a distinct, brand-appropriate card whose background is chosen
// to make its (internally bundled) logo read clearly — the logo sits directly on
// the card like a real one, no white chips.
const SCHEMES: Record<string, SchemeStyle> = {
  uzcard:     { bg: 'linear-gradient(135deg,#eef1f7 0%,#cfd8ea 55%,#aebbd8 100%)', light: true, logo: uzcardLogo, logoH: 40 },
  humo:       { bg: 'linear-gradient(135deg,#0fa192 0%,#0a6c64 55%,#063f3a 100%)', logo: humoLogo, logoH: 26 },
  visa:       { bg: 'linear-gradient(135deg,#243b8f 0%,#16265f 55%,#0a1640 100%)', logo: visaLogo, logoH: 26 },
  mastercard: { bg: 'linear-gradient(135deg,#34353b 0%,#1a1b1f 60%,#050507 100%)', logo: mastercardLogo, logoH: 30 },
  unionpay:   { bg: 'linear-gradient(135deg,#2a416f 0%,#1a2a50 55%,#0d1730 100%)', logo: unionpayLogo, logoH: 26 },
  mir:        { bg: 'linear-gradient(135deg,#33414f 0%,#1d2733 55%,#0e151e 100%)', logo: mirLogo, logoH: 22 },
  maestro:    { bg: 'linear-gradient(135deg,#2c3340 0%,#181c24 60%,#0a0d12 100%)', logo: maestroLogo, logoH: 30 },
  default:    { bg: 'linear-gradient(135deg,#3a3f47 0%,#23262b 100%)', logoH: 26 },
};

// (EMV chip graphic removed per design — the receiving-card preview shows
//  bank · number · holder · scheme logo, nothing else.)

/** A realistic bank-card tile at true ID-1 proportions (85.6×54mm ≈ 1.586:1).
 *  Tap anywhere to copy the card number. */
export function BankCard({ card, onDelete }: { card: PayoutCard; onDelete?: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const s = SCHEMES[card.scheme ?? ''] ?? SCHEMES.default;
  const dark = !s.light;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(card.number);
      setCopied(true); setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked — no-op */ }
  };

  return (
    <div className="relative">
      <button
        type="button" onClick={copy} style={{ background: s.bg }}
        className={cn(
          'block w-full overflow-hidden rounded-2xl text-left shadow-card transition active:scale-[0.99]',
          'aspect-[1.586/1] p-[5.5%]',
          dark ? 'text-white' : 'text-[#1b2436]',
        )}
      >
        <div className="flex h-full flex-col justify-between">
          {/* Top: bank name (left) + scheme logo (right) */}
          <div className="flex items-start justify-between gap-2">
            <span className={cn('truncate text-[13px] font-semibold uppercase tracking-wide sm:text-sm',
                                 dark ? 'text-white/90' : 'text-[#1b2436]/80')}>
              {card.bank || ' '}
            </span>
            {s.logo
              ? <img src={s.logo} alt={card.scheme ?? ''} style={{ maxHeight: Math.min(s.logoH, 26) }}
                     className="h-auto w-auto max-w-[64px] shrink-0 object-contain drop-shadow-sm" draggable={false} />
              : null}
          </div>

          {/* Middle: card number */}
          <div className="font-mono text-[clamp(15px,5.2vw,21px)] tabular-nums tracking-[0.16em]">
            {groups(card.number) || '•••• •••• •••• ••••'}
          </div>

          {/* Bottom: holder name */}
          <span className={cn('block min-w-0 truncate text-[11px] uppercase tracking-wide sm:text-[12px]',
                               dark ? 'text-white/75' : 'text-[#1b2436]/65')}>
            {card.holder || (copied
              ? t('common.copied', 'Nusxalandi')
              : t('cards.tapCopy', 'Nusxalash uchun bosing'))}
          </span>
        </div>
      </button>

      {copied && (
        <span className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
          <Check size={11} className="mr-1 inline" />{t('common.copied', 'Nusxalandi')}
        </span>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} title={t('common.delete', "O'chirish")}
                className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-lg bg-black/25 text-white backdrop-blur-sm hover:bg-black/45">
          <Trash2 size={13} />
        </button>
      )}
    </div>
  );
}

interface Props {
  cards: PayoutCard[];
  onChange: (cards: PayoutCard[]) => void;
  title?: string;
}

/** Receiving-card manager: shows saved cards as real bank-card tiles, with a
 *  live preview while adding. Scheme is auto-detected; bank is auto-filled when
 *  binlist knows it, otherwise typed. No expiry — these are payout cards. */
export function CardManager({ cards, onChange, title }: Props) {
  const { t } = useTranslation();
  const [num, setNum] = useState('');
  const [holder, setHolder] = useState('');
  const [bank, setBank] = useState<string | undefined>();   // auto from binlist only
  const [scheme, setScheme] = useState<string | undefined>();
  const [looking, setLooking] = useState(false);

  const digits = onlyDigits(num);
  // Reject a card whose full PAN is already saved (no duplicate cards).
  const isDup = digits.length >= 16 && cards.some((c) => onlyDigits(c.number) === digits);
  const panOk = digits.length >= 16 && digits.length <= 19;
  const holderOk = !!holder.trim();
  const bankOk = !!(bank ?? '').trim();
  // Holder + bank are REQUIRED so the card tile always shows the bank name and
  // the owner's full name (never a blank card).
  const canAdd = panOk && !isDup && holderOk && bankOk;

  const onNum = async (v: string) => {
    const d = onlyDigits(v).slice(0, 19);
    setNum(groups(d));
    if (d.length >= 8) {
      setLooking(true);
      const info = await lookupBin(d);          // scheme + issuing bank, both auto
      setScheme(info.scheme);
      setBank(info.bank);
      setLooking(false);
    } else if (d.length >= 1) {
      setScheme(localScheme(d) ?? undefined);   // instant scheme from prefix; bank waits for BIN
      setBank(undefined);
    } else {
      setScheme(undefined); setBank(undefined);
    }
  };

  const add = () => {
    if (!canAdd) return;
    onChange([...cards, {
      id: rid(), number: digits,
      holder: holder.trim() || undefined,
      bank: bank || undefined,
      scheme,
    }]);
    setNum(''); setHolder(''); setBank(undefined); setScheme(undefined);
  };

  const remove = (id: string) => onChange(cards.filter((c) => c.id !== id));

  // #45: clean out any duplicate cards (same PAN) saved before dedup existed, so
  // the list never shows a card twice. Converges (no-op once deduped).
  useEffect(() => {
    const d = dedupeCards(cards);
    if (d.length !== cards.length) onChange(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);
  const shown = dedupeCards(cards);

  return (
    <div className="space-y-4">
      {title && <div className="text-[11px] uppercase tracking-wider text-muted">{title}</div>}

      {shown.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {shown.map((c) => <BankCard key={c.id} card={c} onDelete={() => remove(c.id)} />)}
        </div>
      )}

      {/* Add new card — live preview + inputs */}
      <div className="rounded-card border border-dashed border-line p-3">
        <div className="mx-auto max-w-[340px]">
          <BankCard card={{ id: 'preview', number: digits, holder, bank, scheme }} />
        </div>
        <div className="mt-3 space-y-3">
          <Field label={t('cards.number', 'Karta raqami')} required>
            <div className="relative">
              <input value={num} onChange={(e) => onNum(e.target.value)}
                     className={inputCls} inputMode="numeric" autoComplete="off"
                     placeholder="0000 0000 0000 0000" />
              {looking && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted" />}
            </div>
          </Field>
          <Field label={t('cards.holder', 'Karta egasi (F.I.Sh)')} required>
            <input value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())}
                   className={inputCls} placeholder="ALISHER VALIYEV" autoComplete="off" />
          </Field>
          {/* Bank is auto-filled from the BIN lookup when known, but always
              editable + required — binlist often has no Uzbek-bank record. */}
          <Field label={t('cards.bank', 'Bank nomi')} required hint={t('cards.bankHint', "Avtomatik aniqlanadi yoki o'zingiz yozing")}>
            <input value={bank ?? ''} onChange={(e) => setBank(e.target.value)}
                   className={inputCls} placeholder="Aloqabank" autoComplete="off" />
          </Field>
          {isDup && (
            <p className="text-[12px] font-medium text-danger">
              {t('cards.duplicate', 'Bu karta allaqachon qo‘shilgan')}
            </p>
          )}
          {panOk && !isDup && (!holderOk || !bankOk) && (
            <p className="text-[12px] text-muted">{t('cards.fillAll', "Karta egasi va bank nomini ham to'ldiring")}</p>
          )}
          <Button variant="outline" size="md" className="w-full" type="button" disabled={!canAdd} onClick={add}>
            <Plus size={14} /> {t('cards.add', "Karta qo'shish")}
          </Button>
        </div>
      </div>
    </div>
  );
}
