import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';

function pad(n: number) { return String(n).padStart(2, '0'); }

/** Device-independent time picker (HH:MM, 24h) — column scrollers for hour and
 *  minute so the UI is identical everywhere instead of the OS time wheel. */
export function TimePicker({
  value, onChange, minuteStep = 5, id, placeholder,
}: {
  value: string;
  onChange: (hhmm: string) => void;
  minuteStep?: number;
  id?: string;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const [hh, mm] = (value || '').split(':');
  const hour = hh ?? '';
  const minute = mm ?? '';

  const hours = Array.from({ length: 24 }, (_, i) => pad(i));
  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => pad(i * minuteStep));

  const setPart = (h: string, m: string) => {
    if (h && m) onChange(`${h}:${m}`);
    else if (h) onChange(`${h}:${minute || '00'}`);
    else if (m) onChange(`${hour || '00'}:${m}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id={id}
        onClick={() => setOpen((v) => !v)}
        className={cn(inputCls, 'flex items-center gap-2 text-left', !value && 'text-muted')}
      >
        <Clock size={15} className="text-muted" />
        {value || placeholder || '--:--'}
      </button>

      {open && (
        <div className="absolute left-0 z-40 mt-2 flex w-40 gap-1 rounded-card border border-line bg-surface p-2 shadow-pop">
          <div className="max-h-52 flex-1 overflow-y-auto">
            <div className="mb-1 text-center text-[10px] uppercase tracking-wider text-muted">{t('common.hour', 'soat')}</div>
            {hours.map((h) => (
              <button key={h} type="button"
                      onClick={() => setPart(h, minute)}
                      className={cn('block w-full rounded-lg py-1.5 text-center text-sm', h === hour ? 'bg-ink text-white' : 'hover:bg-ink/5')}>
                {h}
              </button>
            ))}
          </div>
          <div className="max-h-52 flex-1 overflow-y-auto">
            <div className="mb-1 text-center text-[10px] uppercase tracking-wider text-muted">{t('common.minute', 'daqiqa')}</div>
            {minutes.map((m) => (
              <button key={m} type="button"
                      onClick={() => setPart(hour, m)}
                      className={cn('block w-full rounded-lg py-1.5 text-center text-sm', m === minute ? 'bg-ink text-white' : 'hover:bg-ink/5')}>
                {m}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
