import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { inputCls } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';

export interface PayoutCard {
  id: string;
  number: string;          // digits only, full PAN (receiving card, shown to payers)
  holder?: string;
  scheme?: string;         // uzcard | humo | visa | mastercard | ...
  bank?: string;           // issuing bank name (Aloqabank, TBC, …)
}

const onlyDigits = (s: string) => s.replace(/\D/g, '');
const groups = (digits: string) => digits.replace(/(.{4})/g, '$1 ').trim();
const rid = () => Math.random().toString(36).slice(2, 10);

// Local prefix detection — used only as an offline fallback for the scheme.
function localScheme(digits: string): string | null {
  if (digits.startsWith('8600') || digits.startsWith('5614')) return 'uzcard';
  if (digits.startsWith('9860')) return 'humo';
  if (digits.startsWith('4')) return 'visa';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  return null;
}

// binlist returns scheme names like "humocard"/"uzcard"/"visa" — normalise to
// the keys our gradients/labels use.
function normScheme(s?: string): string | undefined {
  if (!s) return undefined;
  const v = s.toLowerCase();
  if (v.startsWith('humo')) return 'humo';
  if (v.startsWith('uzcard')) return 'uzcard';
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

const SCHEME_GRAD: Record<string, string> = {
  uzcard:     'from-[#1e3a8a] to-[#3b82f6]',
  humo:       'from-[#0f766e] to-[#14b8a6]',
  visa:       'from-[#1a1f71] to-[#3b4cca]',
  mastercard: 'from-[#b91c1c] to-[#f59e0b]',
  default:    'from-ink to-[#3a3f47]',
};
const schemeLabel = (s?: string) => (s ? s.toUpperCase() : '');

/** A realistic bank-card tile. Tap anywhere on it to copy the card number. */
export function BankCard({ card, onDelete }: { card: PayoutCard; onDelete?: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const grad = SCHEME_GRAD[card.scheme ?? ''] ?? SCHEME_GRAD.default;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(card.number);
      setCopied(true); setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked — no-op */ }
  };

  return (
    <div className="relative">
      <button type="button" onClick={copy}
              className={cn('block w-full overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-left text-white shadow-card transition active:scale-[0.99]', grad)}>
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-sm font-semibold">{card.bank || ' '}</span>
          <span className="shrink-0 text-[12px] font-bold uppercase tracking-[0.2em]">{schemeLabel(card.scheme)}</span>
        </div>
        <div className="mt-6 font-mono text-[17px] tabular-nums tracking-[0.18em] sm:text-[19px]">
          {groups(card.number) || '0000 0000 0000 0000'}
        </div>
        <div className="mt-4 flex items-end justify-between gap-2">
          <span className="truncate text-[12px] uppercase tracking-wide text-white/80">{card.holder || ''}</span>
          <span className="inline-flex items-center gap-1 text-[11px] text-white/70">
            {copied ? <><Check size={12} /> {t('common.copied', 'Nusxalandi')}</> : t('cards.tapCopy', 'Nusxalash uchun bosing')}
          </span>
        </div>
      </button>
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
  const canAdd = digits.length >= 16 && digits.length <= 19;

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

  return (
    <div className="space-y-4">
      {title && <div className="text-[11px] uppercase tracking-wider text-muted">{title}</div>}

      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {cards.map((c) => <BankCard key={c.id} card={c} onDelete={() => remove(c.id)} />)}
        </div>
      )}

      {/* Add new card — live preview + inputs */}
      <div className="rounded-card border border-dashed border-line p-3">
        <BankCard card={{ id: 'preview', number: digits, holder, bank, scheme }} />
        <div className="mt-3 space-y-2">
          <div className="relative">
            <input value={num} onChange={(e) => onNum(e.target.value)}
                   className={inputCls} inputMode="numeric" autoComplete="off"
                   placeholder="0000 0000 0000 0000" />
            {looking && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted" />}
          </div>
          <input value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())}
                 className={inputCls} placeholder={t('cards.holder', 'Karta egasi')} autoComplete="off" />
          <Button variant="outline" size="md" className="w-full" type="button" disabled={!canAdd} onClick={add}>
            <Plus size={14} /> {t('cards.add', "Karta qo'shish")}
          </Button>
        </div>
      </div>
    </div>
  );
}
