import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, CreditCard, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, Field, inputCls } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { luhn, mask, groups, onlyDigits } from '@/lib/card';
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

          {/* Middle: card number — whitespace-nowrap + a tighter clamp so the
              last group never wraps to a 2nd line on narrow phones (#204). */}
          <div className="font-mono text-[clamp(13px,4.4vw,20px)] tabular-nums tracking-[0.08em] whitespace-nowrap">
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
  const [detail, setDetail] = useState<PayoutCard | null>(null);

  const digits = onlyDigits(num);
  // Reject a card whose full PAN is already saved (no duplicate cards).
  const isDup = digits.length >= 16 && cards.some((c) => onlyDigits(c.number) === digits);
  const panOk = digits.length >= 16 && digits.length <= 19;
  const luhnOk = luhn(digits);                 // (#204) reject mistyped/invalid PANs
  const holderOk = !!holder.trim();
  // (#204) Ask for ONLY the number + holder; bank + scheme are auto-detected.
  // Reject the card if it fails the Luhn check.
  const canAdd = panOk && luhnOk && !isDup && holderOk;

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

      {/* (#204) Compact masked list (9860****4455 + holder) — tap a row for the
          full detail. Replaces the wall of full-size card tiles. */}
      {shown.length > 0 && (
        <ul className="space-y-2">
          {shown.map((c) => {
            const s = SCHEMES[c.scheme ?? ''] ?? SCHEMES.default;
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                <button type="button" onClick={() => setDetail(c)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="grid h-9 w-12 shrink-0 place-items-center overflow-hidden rounded-md" style={{ background: s.bg }}>
                    {s.logo
                      ? <img src={s.logo} alt={c.scheme ?? ''} className="max-h-4 max-w-[40px] object-contain" draggable={false} />
                      : <CreditCard size={16} className="text-white/80" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-[14px] tabular-nums tracking-wide">{mask(onlyDigits(c.number))}</span>
                    <span className="block truncate text-[12px] text-muted">{c.holder || c.bank || t('cards.tapDetail', 'Tafsilotlar')}</span>
                  </span>
                  <ChevronRight size={16} className="ml-auto shrink-0 text-muted" />
                </button>
                <button type="button" onClick={() => remove(c.id)} title={t('common.delete', "O'chirish")}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-danger hover:bg-[color:var(--c-danger-soft)]">
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Card detail — the full card tile (copyable) + the data we collect.
          No expiry / linked phone (never collected). */}
      {detail && (
        <Modal open onClose={() => setDetail(null)} size="sm" title={t('cards.detailTitle', 'Karta tafsilotlari')}>
          <div className="space-y-4">
            <BankCard card={detail} />
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted">{t('cards.holder', 'Karta egasi')}</dt>
              <dd className="col-span-2 font-medium">{detail.holder || '—'}</dd>
              <dt className="text-muted">{t('cards.bank', 'Bank')}</dt>
              <dd className="col-span-2 font-medium">{detail.bank || '—'}</dd>
              <dt className="text-muted">{t('cards.network', 'Tarmoq')}</dt>
              <dd className="col-span-2 font-medium uppercase">{detail.scheme || '—'}</dd>
            </dl>
          </div>
        </Modal>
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
          {/* Bank + network are auto-detected (binlist / local prefix) — shown
              read-only while typing, never asked for (#204). */}
          {(bank || scheme) && (
            <p className="text-[12px] text-muted">
              {t('cards.detected', 'Aniqlandi')}: <span className="font-medium text-ink">{[bank, scheme?.toUpperCase()].filter(Boolean).join(' · ')}</span>
            </p>
          )}
          {isDup && (
            <p className="text-[12px] font-medium text-danger">
              {t('cards.duplicate', 'Bu karta allaqachon qo‘shilgan')}
            </p>
          )}
          {panOk && !luhnOk && (
            <p className="text-[12px] font-medium text-danger">{t('cards.invalid', "Karta raqami noto'g'ri")}</p>
          )}
          {panOk && luhnOk && !isDup && !holderOk && (
            <p className="text-[12px] text-muted">{t('cards.fillHolder', "Karta egasining F.I.Sh ni kiriting")}</p>
          )}
          <Button variant="outline" size="md" className="w-full" type="button" disabled={!canAdd} onClick={add}>
            <Plus size={14} /> {t('cards.add', "Karta qo'shish")}
          </Button>
        </div>
      </div>
    </div>
  );
}
