import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputCls } from './Modal';
import { api } from '@/lib/api';
import { toast } from '@/lib/feedback';

/** URL input + "Upload" button. Upload posts the file to the backend, which
 *  stores it on archive.org and returns a permanent public URL. You can also
 *  just paste any URL directly. */
export function ImageUploadField({
  value, onChange, placeholder = 'https://…', round, endpoint = '/catalog/upload-image',
}: {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
  /** Round preview (brand logos) vs square (product images). */
  round?: boolean;
  /** Upload endpoint — '/catalog/upload-image' (platform) or '/tenant/upload-image'. */
  endpoint?: string;
}) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = () => fileRef.current?.click();

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast.error(t('catalogUpload.tooLarge', '5MB dan katta')); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const res = await api.post<{ url: string }>(endpoint, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onChange(res.data.url);
    } catch (ex) {
      const e = ex as { response?: { status?: number; data?: { detail?: string } } };
      const d = e.response?.data?.detail;
      toast.error(
        d === 'media_upload_not_configured'
          ? t('catalogUpload.notConfigured', 'Yuklash sozlanmagan — havolani qo‘ying')
          : d ?? t('common.errorLoading'),
      );
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex items-center gap-2">
      {value.trim() ? (
        <span className={cn('relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden border border-line bg-cream', round ? 'rounded-full' : 'rounded-xl')}>
          <img src={value} alt="" className="h-full w-full object-contain" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
          <button type="button" onClick={() => onChange('')}
                  className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-ink text-white">
            <X size={9} />
          </button>
        </span>
      ) : (
        <span className={cn('grid h-11 w-11 shrink-0 place-items-center border border-dashed border-line text-muted', round ? 'rounded-full' : 'rounded-xl')}>
          <ImagePlus size={16} />
        </span>
      )}
      <input className={inputCls} value={value} inputMode="url"
             onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <button type="button" onClick={pick} disabled={busy}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-medium text-ink-soft hover:bg-ink/5 disabled:opacity-50">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
        {t('catalogUpload.upload', 'Yuklash')}
      </button>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
             className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  );
}
