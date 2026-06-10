import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar as CalIcon, ChevronLeft, ChevronRight } from 'lucide-react';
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

function pad(n: number) { return String(n).padStart(2, '0'); }
function toISO(y: number, m: number, d: number) { return `${y}-${pad(m + 1)}-${pad(d)}`; }

/** Custom, device-independent calendar for picking a date (e.g. birthday).
 *  Monday-first grid, localized labels, and a year picker for fast jumps. */
export function DatePicker({
  value, onChange, max, min, placeholder, id = 'date',
}: {
  value: string;
  onChange: (iso: string) => void;
  max?: string;
  min?: string;
  placeholder?: string;
  id?: string;
}) {
  const { i18n, t } = useTranslation();
  const lng = (i18n.language?.startsWith('ru') ? 'ru' : 'uz') as 'uz' | 'ru';
  const [open, setOpen] = useState(false);
  const [yearGrid, setYearGrid] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = value ? new Date(value + 'T00:00:00') : null;
  const today = new Date();
  // Open on the selected date if there is one, otherwise the current month —
  // not an arbitrary 20-years-ago default.
  const [cursor, setCursor] = useState(() => selected ?? new Date(today.getFullYear(), today.getMonth(), 1));

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setYearGrid(false); } };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setYearGrid(false); } };  // (#164) Esc closes
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const maxD = max ? new Date(max + 'T00:00:00') : null;
  const minD = min ? new Date(min + 'T00:00:00') : null;

  // Monday-first offset for the 1st of the month.
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const display = selected
    ? `${selected.getDate()} ${MONTHS[lng][selected.getMonth()]} ${selected.getFullYear()}`
    : '';

  const disabled = (d: number) => {
    const dt = new Date(y, m, d);
    if (maxD && dt > maxD) return true;
    if (minD && dt < minD) return true;
    return false;
  };

  const years = Array.from({ length: 120 }, (_, i) => today.getFullYear() - i);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id={id}
        onClick={() => setOpen((v) => !v)}
        className={cn(inputCls, 'flex items-center gap-2 text-left', !display && 'text-muted')}
      >
        <CalIcon size={15} className="text-muted" />
        {display || placeholder || (lng === 'ru' ? 'Выберите дату' : 'Sanani tanlang')}
      </button>

      {open && (
        <div className="absolute left-0 z-40 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-3 shadow-pop">
          {/* Header */}
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={t('a11y.prevMonth', 'Oldingi oy')}
                    onClick={() => setCursor(new Date(y, m - 1, 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5">
              <ChevronLeft size={16} />
            </button>
            <button type="button" onClick={() => setYearGrid((v) => !v)}
                    className="rounded-lg px-3 py-1 text-sm font-semibold hover:bg-ink/5">
              {MONTHS[lng][m]} {y}
            </button>
            <button type="button" aria-label={t('a11y.nextMonth', 'Keyingi oy')}
                    onClick={() => setCursor(new Date(y, m + 1, 1))}
                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5">
              <ChevronRight size={16} />
            </button>
          </div>

          {yearGrid ? (
            <div className="grid max-h-[15rem] grid-cols-4 gap-1.5 overflow-y-auto">
              {years.map((yr) => (
                <button key={yr} type="button"
                        onClick={() => { setCursor(new Date(yr, m, 1)); setYearGrid(false); }}
                        className={cn('rounded-lg py-2 text-sm hover:bg-ink/5', yr === y && 'bg-ink text-white hover:bg-ink')}>
                  {yr}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
                {WEEKDAYS[lng].map((w) => <span key={w}>{w}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((d, i) => {
                  if (d === null) return <span key={`e${i}`} />;
                  const iso = toISO(y, m, d);
                  const isSel = value === iso;
                  const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
                  const dis = disabled(d);
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={dis}
                      aria-label={`${d} ${MONTHS[lng][m]} ${y}`}
                      onClick={() => { onChange(iso); setOpen(false); }}
                      className={cn(
                        'grid h-9 place-items-center rounded-lg text-sm',
                        dis && 'cursor-not-allowed text-muted/40',
                        !dis && !isSel && 'hover:bg-ink/5',
                        isSel && 'bg-ink text-white',
                        !isSel && isToday && 'ring-1 ring-accent',
                      )}
                    >{d}</button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
