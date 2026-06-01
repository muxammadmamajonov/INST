import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Upload } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import {
  importPreview, importCommit,
  type ImportPreview, type ImportResult,
} from '@/lib/queries';

type Target = 'products' | 'customers';

const FIELDS: Record<Target, { key: string; required?: boolean }[]> = {
  products: [
    { key: 'name_uz', required: true },
    { key: 'name_ru' },
    { key: 'sku' },
    { key: 'category' },
    { key: 'brand' },
    { key: 'base_price' },
    { key: 'cost_price' },
    { key: 'stock' },
    { key: 'min_stock_level' },
  ],
  customers: [
    { key: 'full_name', required: true },
    { key: 'phone', required: true },
    { key: 'secondary_phone' },
    { key: 'passport_series' },
    { key: 'passport_number' },
    { key: 'address' },
    { key: 'employment_place' },
  ],
};

/** Two-step import wizard: upload → map columns → commit. */
export default function ImportPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [target, setTarget] = useState<Target>('products');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const fields = FIELDS[target];

  /** Best-effort auto-map: same-name column → field. */
  const autoMap = (cols: string[]): Record<string, string> => {
    const lc = cols.map((c) => c.toLowerCase().trim());
    const m: Record<string, string> = {};
    for (const f of fields) {
      const idx = lc.indexOf(f.key);
      if (idx >= 0) m[f.key] = cols[idx]!;
    }
    return m;
  };

  const onUpload = async (f: File) => {
    setFile(f); setErr(null); setResult(null); setBusy(true);
    try {
      const p = await importPreview(f);
      setPreview(p);
      setMapping(autoMap(p.columns));
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? t('common.errorLoading'));
      setPreview(null);
    } finally { setBusy(false); }
  };

  const commit = async () => {
    if (!file) return;
    const missing = fields.filter((f) => f.required && !mapping[f.key]);
    if (missing.length) {
      setErr(t('import.errRequired', { fields: missing.map((f) => t(`import.field.${f.key}`, f.key)).join(', ') }));
      return;
    }
    setErr(null); setBusy(true);
    try {
      const r = await importCommit(target, file, mapping);
      setResult(r);
      await qc.invalidateQueries({ queryKey: ['tenant', target] });
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      setErr(e.response?.data?.detail ?? t('common.errorLoading'));
    } finally { setBusy(false); }
  };

  const reset = () => {
    setFile(null); setPreview(null); setMapping({}); setResult(null); setErr(null);
  };

  const colChoices = useMemo(() => [{ label: t('import.skipColumn', '— tanlanmagan —'), value: '' },
    ...(preview?.columns ?? []).map((c) => ({ label: c, value: c }))], [preview, t]);

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={`BUSINESS · ${t('import.title', 'IMPORT').toUpperCase()}`}
          title={t('import.title', 'Excel / CSV import')}
          subtitle={t('import.subtitle', '.xlsx yoki .csv yuklang — ustunlarni moslang — saqlang.')}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('import.title', 'Excel / CSV import')} />
        <div className="mb-3 rounded-card border border-dashed border-line bg-surface px-4 py-2.5 text-[12px] text-muted">
          {t('import.bestOnDesktop', 'Import kompyuterda qulayroq — fayl yuklash va ustunlarni moslash uchun.')}
        </div>
      </div>

      {/* Step 1: target + upload */}
      {!preview && !result && (
        <div className="card p-6">
          <div className="mb-4 flex gap-2">
            {(['products', 'customers'] as const).map((tg) => (
              <button key={tg} onClick={() => { setTarget(tg); reset(); }}
                      className={`rounded-pill border px-4 py-1.5 text-sm ${
                        target === tg ? 'border-accent bg-cream font-semibold text-accent' : 'border-line text-muted'
                      }`}>
                {t(`import.target.${tg}`, tg)}
              </button>
            ))}
          </div>

          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-cream/40 px-6 py-12 text-center cursor-pointer hover:border-accent">
            <FileUp size={28} className="text-muted" />
            <div className="text-sm">{t('import.dropHint', 'Faylni tanlash uchun bosing')}</div>
            <div className="text-[12px] text-muted">.xlsx · .csv · max 5MB</div>
            <input type="file"
                   accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                   className="hidden"
                   onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); }} />
          </label>
          {busy && <div className="mt-3 flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" /> {t('common.loading')}</div>}
          {err && <div className="mt-3 text-sm text-danger">{err}</div>}
        </div>
      )}

      {/* Step 2: map */}
      {preview && !result && (
        <div className="grid gap-4">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-muted">{file?.name}</div>
                <div className="text-sm">{t('import.foundRows', { count: preview.total_rows })}</div>
              </div>
              <Button variant="ghost" size="sm" onClick={reset}>{t('common.cancel')}</Button>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-muted">
              {t('import.mapTitle', 'Ustunlarni moslang')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((f) => (
                <Field key={f.key} label={`${t(`import.field.${f.key}`, f.key)}${f.required ? ' *' : ''}`}>
                  <Select
                    value={mapping[f.key] ?? ''}
                    onChange={(v) => setMapping((p) => ({ ...p, [f.key]: v }))}
                    options={colChoices.map((c) => ({ value: c.value, label: c.label }))}
                  />
                </Field>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-muted">
              {t('import.preview', 'Namuna')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    {preview.columns.map((c) => <th key={c} className="px-2 py-1">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {preview.sample.map((row, i) => (
                    <tr key={i} className="border-b border-line/50">
                      {preview.columns.map((c) => <td key={c} className="px-2 py-1">{row[c] ?? ''}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {err && <div className="text-sm text-danger">{err}</div>}
          <div className="flex justify-end">
            <Button variant="primary" size="md" onClick={commit} disabled={busy}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {t('import.commit', 'Import qilish')}
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: result */}
      {result && (() => {
        const rejected = result.ok === false || (result.created === 0 && result.errors.length > 0);
        return (
          <div className="card overflow-hidden">
            <div className="flex flex-col items-center gap-2 px-6 pt-10 pb-6 text-center">
              {rejected ? (
                <>
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-[color:var(--c-danger-soft)]">
                    <AlertTriangle size={24} className="text-danger" />
                  </span>
                  <h3 className="text-lg font-semibold">{t('import.rejectedTitle', 'Import bekor qilindi')}</h3>
                  <p className="max-w-md text-sm text-muted">
                    {t('import.rejectedBody', {
                      count: result.errors.length,
                      defaultValue: "Hech narsa qo'shilmadi. {{count}} ta qatorda xatolik bor — to'g'rilab, qaytadan yuklang.",
                    })}
                  </p>
                </>
              ) : (
                <>
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-[color:var(--c-success-soft)]">
                    <CheckCircle2 size={24} className="text-success" />
                  </span>
                  <h3 className="text-lg font-semibold">{t('import.done', 'Tugadi')}</h3>
                  <p className="text-sm text-muted">
                    {t('import.successBody', { created: result.created, defaultValue: '{{created}} ta yozuv qo\'shildi' })}
                  </p>
                </>
              )}
            </div>

            {result.errors.length > 0 && (
              <div className="border-t border-line">
                <div className="border-b border-line bg-cream/60 px-5 py-2 text-[11px] font-medium uppercase tracking-wider text-muted">
                  {t('import.errorsTitle', { count: result.errors.length, defaultValue: 'Xatoliklar ({{count}})' })}
                </div>
                <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                  {result.errors.map((e, i) => (
                    <li key={i} className="flex items-start gap-3 px-5 py-2.5 text-sm">
                      <span className="mt-0.5 shrink-0 rounded-md bg-[color:var(--c-danger-soft)] px-1.5 py-0.5 font-mono text-[11px] text-danger">
                        {t('import.rowLabel', 'qator')} {e.row}
                      </span>
                      <span className="min-w-0 text-ink-soft">{e.error}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-center gap-2 border-t border-line px-6 py-4">
              <Button variant="primary" size="md" onClick={reset}>
                {rejected ? t('import.fixRetry', 'Tuzatib qaytadan') : t('import.again', 'Yana import')}
              </Button>
            </div>
          </div>
        );
      })()}
    </>
  );
}
