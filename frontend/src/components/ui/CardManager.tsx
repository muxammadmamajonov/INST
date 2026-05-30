import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreditCard, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { inputCls } from '@/components/ui/Modal';

export interface PayoutCard {
  id: string;
  number: string;          // digits only, full PAN (receiving card, shown to payers)
  holder?: string;
  expiry?: string;         // "MM/YY"
  scheme?: string;         // uzcard | humo | visa | mastercard | ...
  bank?: string;
}

const onlyDigits = (s: string) => s.replace(/\D/g, '');
const groups = (digits: string) => digits.replace(/(.{4})/g, '$1 ').trim();
const rid = () => Math.random().toString(36).slice(2, 10);

// Uzbek national schemes aren't in binlist; detect them locally by prefix.
function localScheme(digits: string): string | null {
  if (digits.startsWith('8600') || digits.startsWith('5614')) return 'uzcard';
  if (digits.startsWith('9860')) return 'humo';
  if (digits.startsWith('4')) return 'visa';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  return null;
}

async function lookupBin(digits: string): Promise<{ scheme?: string; bank?: string }> {
  const local = localScheme(digits);
  // For UZCARD/HUMO, binlist has nothing useful — return the local scheme only.
  if (local === 'uzcard' || local === 'humo') return { scheme: local };
  try {
    const res = await fetch(`https://lookup.binlist.net/${digits.slice(0, 8)}`, {
      headers: { 'Accept-Version': '3' },
    });
    if (!res.ok) return { scheme: local ?? undefined };
    const j = (await res.json()) as { scheme?: string; bank?: { name?: string } };
    return { scheme: j.scheme || local || undefined, bank: j.bank?.name };
  } catch {
    return { scheme: local ?? undefined };
  }
}

const SCHEME_STYLE: Record<string, string> = {
  uzcard: 'bg-[#1e3a8a] text-white',
  humo:   'bg-[#0d9488] text-white',
  visa:   'bg-[#1a1f71] text-white',
  mastercard: 'bg-[#eb001b] text-white',
};

function SchemeChip({ scheme }: { scheme?: string }) {
  if (!scheme) return null;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${SCHEME_STYLE[scheme] ?? 'bg-ink text-white'}`}>
      {scheme}
    </span>
  );
}

interface Props {
  cards: PayoutCard[];
  onChange: (cards: PayoutCard[]) => void;
  /** Heading shown above the list (optional). */
  title?: string;
}

/** Reusable receiving-card manager: list saved cards (scheme + bank auto-detected
 *  via local prefix + binlist.net), add a new one, delete existing. Used for both
 *  the platform's billing cards and a tenant's customer-facing payout cards. */
export function CardManager({ cards, onChange, title }: Props) {
  const { t } = useTranslation();
  const [num, setNum] = useState('');
  const [holder, setHolder] = useState('');
  const [expiry, setExpiry] = useState('');
  const [scheme, setScheme] = useState<string | undefined>();
  const [bank, setBank] = useState<string | undefined>();
  const [looking, setLooking] = useState(false);

  const digits = onlyDigits(num);
  const canAdd = digits.length >= 16 && digits.length <= 19;

  const onNum = async (v: string) => {
    const d = onlyDigits(v).slice(0, 19);
    setNum(groups(d));
    if (d.length >= 6) {
      setLooking(true);
      const info = await lookupBin(d);
      setScheme(info.scheme);
      setBank(info.bank);
      setLooking(false);
    } else {
      setScheme(undefined); setBank(undefined);
    }
  };

  const onExpiry = (v: string) => {
    const d = onlyDigits(v).slice(0, 4);
    setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  };

  const add = () => {
    if (!canAdd) return;
    onChange([...cards, { id: rid(), number: digits, holder: holder.trim() || undefined, expiry: expiry || undefined, scheme, bank }]);
    setNum(''); setHolder(''); setExpiry(''); setScheme(undefined); setBank(undefined);
  };

  const remove = (id: string) => onChange(cards.filter((c) => c.id !== id));

  return (
    <div className="space-y-3">
      {title && <div className="text-[11px] uppercase tracking-wider text-muted">{title}</div>}

      {cards.length > 0 && (
        <ul className="space-y-2">
          {cards.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3">
              <CreditCard size={18} className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[14px] tabular-nums tracking-wide">{groups(c.number)}</span>
                  <SchemeChip scheme={c.scheme} />
                </div>
                <div className="mt-0.5 truncate text-[12px] text-muted">
                  {[c.holder, c.bank, c.expiry].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
              <button type="button" onClick={() => remove(c.id)} title={t('common.delete', "O'chirish")}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-danger/40 text-danger hover:bg-[color:var(--c-danger-soft)]">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Add new card */}
      <div className="rounded-card border border-dashed border-line p-3">
        <div className="relative">
          <input
            value={num} onChange={(e) => onNum(e.target.value)}
            className={inputCls} inputMode="numeric" autoComplete="off"
            placeholder="0000 0000 0000 0000"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {looking ? <Loader2 size={14} className="animate-spin text-muted" /> : <SchemeChip scheme={scheme} />}
          </div>
        </div>
        {bank && <div className="mt-1 px-1 text-[12px] text-muted">{bank}</div>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())}
                 className={inputCls} placeholder={t('cards.holder', 'Karta egasi')} autoComplete="off" />
          <input value={expiry} onChange={(e) => onExpiry(e.target.value)}
                 className={inputCls} inputMode="numeric" placeholder={t('cards.expiry', 'OO/YY')} />
        </div>
        <Button variant="outline" size="md" className="mt-2 w-full" type="button" disabled={!canAdd} onClick={add}>
          <Plus size={14} /> {t('cards.add', "Karta qo'shish")}
        </Button>
      </div>
    </div>
  );
}
