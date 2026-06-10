import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';

const MONTHS: Record<string, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};
const WEEKDAYS: Record<string, string[]> = {
  uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
};
const SHORT: Record<string, string[]> = {
  uz: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'],
  ru: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
};

function pad(n: number) { return String(n).padStart(2, '0'); }
function iso(y: number, m: number, d: number) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
function parse(s: string) { return s ? new Date(s + 'T00:00:00') : null; }

/** Single custom date-range picker — one trigger, one calendar. First tap sets
 *  the start, second sets the end (auto-orders). Includes quick presets. */
export function DateRangePicker({
  from, to, onChange, max,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  max?: string;
}) {
  const { i18n, t } = useTranslation();
  const lng = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const today = new Date();
  const [cursor, setCursor] = useState(() => parse(to) ?? today);
  // While picking, hold the in-progress start until the user clicks the end.
  const [pendingStart, setPendingStart] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };  // (#164) Esc closes
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const maxD = max ? parse(max) : null;
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const pick = (d: number) => {
    const v = iso(y, m, d);
    if (!pendingStart) { setPendingStart(v); return; }
    // second click → order the two and commit
    const a = pendingStart <= v ? pendingStart : v;
    const b = pendingStart <= v ? v : pendingStart;
    onChange({ from: a, to: b });
    setPendingStart(null);
    setOpen(false);
  };

  const inRange = (d: number) => {
    const v = iso(y, m, d);
    if (pendingStart) return v === pendingStart;
    return v >= from && v <= to;
  };
  const isEdge = (d: number) => {
    const v = iso(y, m, d);
    return v === from || v === to || v === pendingStart;
  };

  const label = (() => {
    const f = parse(from), tt = parse(to);
    if (!f || !tt) return t('reports.pickRange', 'Sanani tanlang');
    return `${f.getDate()} ${SHORT[lng][f.getMonth()]} – ${tt.getDate()} ${SHORT[lng][tt.getMonth()]}`;
  })();

  const applyPreset = (days: number | 'month') => {
    const end = new Date();
    let start: Date;
    if (days === 'month') start = new Date(end.getFullYear(), end.getMonth(), 1);
    else start = new Date(end.getTime() - days * 86400_000);
    onChange({ from: iso(start.getFullYear(), start.getMonth(), start.getDate()), to: iso(end.getFullYear(), end.getMonth(), end.getDate()) });
    setPendingStart(null);
    setCursor(end);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => { setOpen((v) => !v); setPendingStart(null); }}
              className={cn(inputCls, 'flex items-center gap-2 text-left')}>
        <CalendarRange size={15} className="text-muted" />
        <span className="tabular-nums">{label}</span>
      </button>

      {open && (
        <div className="absolute left-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-3 shadow-pop">
          {/* Presets */}
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Preset label={t('reports.preset7', '7 kun')}   onClick={() => applyPreset(7)} />
            <Preset label={t('reports.preset30', '30 kun')} onClick={() => applyPreset(30)} />
            <Preset label={t('reports.presetMonth', 'Shu oy')} onClick={() => applyPreset('month')} />
            <Preset label={t('reports.preset90', '90 kun')} onClick={() => applyPreset(90)} />
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={t('a11y.prevMonth', 'Oldingi oy')} onClick={() => setCursor(new Date(y, m - 1, 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5"><ChevronLeft size={16} /></button>
            <span className="text-sm font-semibold">{MONTHS[lng][m]} {y}</span>
            <button type="button" aria-label={t('a11y.nextMonth', 'Keyingi oy')} onClick={() => setCursor(new Date(y, m + 1, 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5"><ChevronRight size={16} /></button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
            {WEEKDAYS[lng].map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((d, i) => {
              if (d === null) return <span key={`e${i}`} />;
              const dis = maxD ? new Date(y, m, d) > maxD : false;
              const edge = isEdge(d);
              const within = inRange(d);
              return (
                <button key={iso(y, m, d)} type="button" disabled={dis} aria-label={`${d} ${MONTHS[lng][m]} ${y}`} onClick={() => pick(d)}
                        className={cn(
                          'grid h-9 place-items-center rounded-lg text-sm',
                          dis && 'cursor-not-allowed text-muted/40',
                          edge && 'bg-ink text-white',
                          !edge && within && 'bg-[color:var(--c-accent-soft)] text-ink',
                          !edge && !within && !dis && 'hover:bg-ink/5',
                        )}>
                  {d}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">
            {pendingStart ? t('reports.pickEnd', 'Tugash sanasini tanlang') : t('reports.pickStart', 'Boshlanish sanasini tanlang')}
          </p>
        </div>
      )}
    </div>
  );
}

function Preset({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
            className="rounded-pill border border-line px-3 py-1 text-[12px] font-medium text-ink-soft hover:border-ink/30 hover:text-ink">
      {label}
    </button>
  );
}
