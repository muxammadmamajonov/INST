import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileSpreadsheet, FileText, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { KpiCard } from '@/components/ui/KpiCard';
import { ListError } from '@/components/ui/ListError';
import { Donut } from '@/components/ui/Donut';
import { Spark } from '@/components/ui/Spark';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { money, pct, shortDate } from '@/lib/format';
import {
  downloadReport, sendReportToTelegram,
  useReportAging, useReportCashflow, useReportLtv,
  useReportMargin, useReportProducts, useReportStaff,
  type Granularity,
} from '@/lib/queries';
import { toast } from '@/lib/feedback';
import { apiErrorMessage } from '@/lib/errors';

function ExportRow({ path, params }: { path: string; params?: Record<string, unknown> }) {
  const { t } = useTranslation();
  // (#442) Per-format loading: only the pressed button spins (Button's own
  // loading prop carries the spinner + aria-busy and disables just itself), so
  // exporting CSV doesn't block queueing the PDF of the same report.
  const [loading, setLoading] = useState<'csv' | 'xlsx' | 'pdf' | 'tg' | null>(null);
  const go = async (fmt: 'csv' | 'xlsx' | 'pdf') => {
    setLoading(fmt);
    try { await downloadReport(path, fmt, params); }
    catch (e) { toast.error(apiErrorMessage(e)); }
    finally { setLoading(null); }
  };
  // (#206) Deliver the report to the owner's Telegram via the bot (XLSX — the
  // richest "download everything" format).
  const toTelegram = async () => {
    setLoading('tg');
    try {
      await sendReportToTelegram(path, 'xlsx', params);
      toast.success(t('reports.sentToTelegram', 'Hisobot Telegramga yuborildi'));
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally { setLoading(null); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" loading={loading === 'csv'} onClick={() => go('csv')}>
        <Download size={14} /> CSV
      </Button>
      <Button variant="ghost" size="sm" loading={loading === 'xlsx'} onClick={() => go('xlsx')}>
        <FileSpreadsheet size={14} /> XLSX
      </Button>
      <Button variant="ghost" size="sm" loading={loading === 'pdf'} onClick={() => go('pdf')}>
        <FileText size={14} /> PDF
      </Button>
      <Button variant="ghost" size="sm" loading={loading === 'tg'} onClick={toTelegram}>
        <Send size={14} /> Telegram
      </Button>
    </div>
  );
}

function Card({ title, hint, children, exportPath, exportParams }: {
  title: string; hint?: string; children: React.ReactNode;
  exportPath: string; exportParams?: Record<string, unknown>;
}) {
  return (
    <section className="card p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          {hint && <p className="mt-0.5 text-[12px] text-muted">{hint}</p>}
        </div>
        <ExportRow path={exportPath} params={exportParams} />
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

export default function TenantReportsPage() {
  const { t } = useTranslation();

  const today = new Date();
  const monthAgo = new Date(today.getTime() - 30 * 86400_000);
  const [from, setFrom] = useState(fmtDate(monthAgo));
  const [to, setTo] = useState(fmtDate(today));
  const [granularity, setGranularity] = useState<Granularity>('day');

  const aging = useReportAging();
  const cashflow = useReportCashflow({ from, to, granularity });
  const staff = useReportStaff();
  const products = useReportProducts();
  const ltv = useReportLtv(20);
  const margin = useReportMargin();

  const a = aging.data;
  const agingSlices = [
    { key: 'b0_30',   label: '0–30',  value: a?.buckets.b0_30.count ?? 0,   color: '#2f8a5b' },
    { key: 'b31_60',  label: '31–60', value: a?.buckets.b31_60.count ?? 0,  color: '#d9a441' },
    { key: 'b61_90',  label: '61–90', value: a?.buckets.b61_90.count ?? 0,  color: '#e07347' },
    { key: 'b90_plus', label: '90+',  value: a?.buckets.b90_plus.count ?? 0, color: '#c2492f' },
  ];

  const cf = cashflow.data;
  const series = (cf?.series ?? []).map((s) => ({ x: shortDate(s.period), y: s.amount }));

  return (
    <>
      <div className="hidden md:block">
        <PageHeader
          kicker={t('reports.kicker', 'OWNER · REPORTS')}
          title={t('nav.reports', 'Hisobotlar')}
          subtitle={t('reports.subtitle', 'Biznesingizning to‘liq moliyaviy ko‘rinishi — eksport qiling, tahlil qiling.')}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.reports', 'Hisobotlar')} />
        <div className="mb-3 rounded-card border border-dashed border-line bg-surface px-4 py-2.5 text-[12px] text-muted">
          {t('reports.bestOnDesktop', 'Hisobotlar kompyuterda qulayroq — keng jadvallar va eksport uchun.')}
        </div>
      </div>

      {/* Filter bar */}
      <section className="card mb-6 flex flex-wrap items-end gap-4 p-4">
        <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
          {t('reports.period', 'Davr (dan – gacha)')}
          <DateRangePicker
            from={from} to={to} max={fmtDate(today)}
            onChange={({ from: f, to: tt }) => { setFrom(f); setTo(tt); }}
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-soft">
          {t('reports.granularity', 'Davr')}
          <Select
            value={granularity}
            onChange={(v) => setGranularity(v as Granularity)}
            options={[
              { value: 'day', label: t('reports.gran.day', 'Kun') },
              { value: 'week', label: t('reports.gran.week', 'Hafta') },
              { value: 'month', label: t('reports.gran.month', 'Oy') },
            ]}
          />
        </label>
      </section>

      {/* Top KPIs from margin */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* (#401) On a query error show a dash, not a hard 0 that reads as a real
            zero-revenue business. KpiCard renders a string value verbatim. */}
        <KpiCard label={t('reports.kpiRevenue', 'Tushum')} value={margin.isError ? '—' : (margin.data?.revenue ?? 0)} unit={t('billing.currency')} />
        <KpiCard label={t('reports.kpiGrossProfit', 'Yalpi foyda')} value={margin.isError ? '—' : (margin.data?.gross_profit ?? 0)} unit={t('billing.currency')} tone="success" />
        <KpiCard label={t('reports.kpiMargin', 'Marja')} value={margin.isError ? '—' : pct(margin.data?.margin_pct ?? 0)} tone="accent" formatNumber={false} />
        <KpiCard label={t('reports.kpiOutstanding', 'Qoldiq qarz')} value={aging.isError ? '—' : (a?.total_outstanding ?? 0)} unit={t('billing.currency')} tone="warn" />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Cashflow */}
        <Card title={t('reports.cashflow', 'Pul oqimi')} hint={t('reports.cashflowHint', 'Tasdiqlangan to‘lovlar')}
          exportPath="/tenant/reports/cashflow" exportParams={{ from, to, granularity }}>
          {cashflow.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : cashflow.isError
              ? <ListError onRetry={() => cashflow.refetch()} />
            : series.length === 0
              ? <div className="py-10 text-center text-sm text-muted">{t('reports.empty', 'Maʼlumot yo‘q')}</div>
              : (
                <>
                  <Spark data={series} />
                  <div className="mt-3 text-sm text-ink-soft">
                    {t('reports.total', 'Jami')}: <span className="font-semibold tabular-nums">{money(cf?.total ?? 0)} {t('billing.currency')}</span>
                  </div>
                </>
              )}
        </Card>

        {/* Aging */}
        <Card title={t('reports.aging', 'Qarz yoshi')} hint={t('reports.agingHint', 'Muddati o‘tgan kunlar bo‘yicha')}
          exportPath="/tenant/reports/aging">
          {aging.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : aging.isError
              ? <ListError onRetry={() => aging.refetch()} />
              : <Donut slices={agingSlices} total={a?.total_count ?? 0} totalLabel={t('reports.contracts', 'shartnoma')} />}
        </Card>

        {/* Staff performance */}
        <Card title={t('reports.staff', 'Xodimlar samaradorligi')} hint={t('reports.staffHint', 'Sotuv hajmi va komissiya')}
          exportPath="/tenant/reports/staff-performance">
          {staff.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : staff.isError
              ? <ListError onRetry={() => staff.refetch()} />
            : (staff.data?.staff.length ?? 0) === 0
              ? <div className="py-10 text-center text-sm text-muted">{t('reports.empty', 'Maʼlumot yo‘q')}</div>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 pr-3 font-medium">{t('reports.col.staff', 'Xodim')}</th>
                        <th className="py-2 pr-3 text-right font-medium">{t('reports.col.sales', 'Sotuv')}</th>
                        <th className="py-2 pr-3 text-right font-medium">{t('reports.col.volume', 'Hajm')}</th>
                        <th className="py-2 text-right font-medium">{t('reports.col.commission', 'Komissiya')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff.data!.staff.map((r) => (
                        <tr key={r.user_id ?? r.name} className="border-b border-line last:border-0">
                          <td className="py-2 pr-3 truncate">{r.name}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{r.sales_count}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{money(r.volume)}</td>
                          <td className="py-2 text-right tabular-nums">{money(r.commission)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
        </Card>

        {/* Products */}
        <Card title={t('reports.products', 'Mahsulotlar')} hint={t('reports.productsHint', 'Brend / kategoriya bo‘yicha')}
          exportPath="/tenant/reports/products">
          {products.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : products.isError
              ? <ListError onRetry={() => products.refetch()} />
            : (products.data?.rows.length ?? 0) === 0
              ? <div className="py-10 text-center text-sm text-muted">{t('reports.empty', 'Maʼlumot yo‘q')}</div>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 pr-3 font-medium">{t('reports.col.brand', 'Brend')}</th>
                        <th className="py-2 pr-3 font-medium">{t('reports.col.category', 'Kategoriya')}</th>
                        <th className="py-2 pr-3 text-right font-medium">{t('reports.col.qty', 'Soni')}</th>
                        <th className="py-2 text-right font-medium">{t('reports.col.revenue', 'Tushum')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.data!.rows.map((r, i) => (
                        <tr key={`${r.brand}-${r.category}-${i}`} className="border-b border-line last:border-0">
                          <td className="py-2 pr-3 truncate">{r.brand || '—'}</td>
                          <td className="py-2 pr-3 truncate">{r.category || '—'}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{r.qty}</td>
                          <td className="py-2 text-right tabular-nums">{money(r.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
        </Card>

        {/* LTV — top customers */}
        <Card title={t('reports.ltv', 'Eng qimmatli mijozlar')} hint={t('reports.ltvHint', 'Umrbod qiymat bo‘yicha (top 20)')}
          exportPath="/tenant/reports/ltv" exportParams={{ limit: 20 }}>
          {ltv.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : ltv.isError
              ? <ListError onRetry={() => ltv.refetch()} />
            : (ltv.data?.customers.length ?? 0) === 0
              ? <div className="py-10 text-center text-sm text-muted">{t('reports.empty', 'Maʼlumot yo‘q')}</div>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 pr-3 font-medium">{t('reports.col.customer', 'Mijoz')}</th>
                        <th className="py-2 pr-3 text-right font-medium">{t('reports.col.contracts', 'Shartnoma')}</th>
                        <th className="py-2 pr-3 text-right font-medium">{t('reports.col.ltv', 'LTV')}</th>
                        <th className="py-2 text-right font-medium">{t('reports.col.paid', 'To‘langan')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ltv.data!.customers.map((c) => (
                        <tr key={c.customer_id} className="border-b border-line last:border-0">
                          <td className="py-2 pr-3 truncate">{c.name}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{c.contracts}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{money(c.lifetime_value)}</td>
                          <td className="py-2 text-right tabular-nums">{money(c.paid)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
        </Card>

        {/* Margin */}
        <Card title={t('reports.margin', 'Marja tahlili')} hint={t('reports.marginHint', 'Tannarx maʼlum bo‘lgan tovarlar bo‘yicha')}
          exportPath="/tenant/reports/margin">
          {margin.isLoading
            ? <div className="py-10 text-center text-sm text-muted">{t('common.loading')}</div>
            : margin.isError
              ? <ListError onRetry={() => margin.refetch()} />
            : (
              <dl className="grid grid-cols-2 gap-y-3 text-sm">
                <dt className="text-ink-soft">{t('reports.kpiRevenue', 'Tushum')}</dt>
                <dd className="text-right font-medium tabular-nums">{money(margin.data?.revenue ?? 0)}</dd>
                <dt className="text-ink-soft">{t('reports.costKnown', 'Tannarx (maʼlum)')}</dt>
                <dd className="text-right font-medium tabular-nums">{money(margin.data?.cost_known ?? 0)}</dd>
                <dt className="text-ink-soft">{t('reports.kpiGrossProfit', 'Yalpi foyda')}</dt>
                <dd className="text-right font-medium tabular-nums">{money(margin.data?.gross_profit ?? 0)}</dd>
                <dt className="text-ink-soft">{t('reports.kpiMargin', 'Marja')}</dt>
                <dd className="text-right font-medium tabular-nums">{pct(margin.data?.margin_pct ?? 0)}</dd>
                <dt className="text-ink-soft">{t('reports.coverage', 'Tannarx qamrovi')}</dt>
                <dd className="text-right font-medium tabular-nums">{margin.data?.qty_with_cost ?? 0} / {margin.data?.qty_total ?? 0}</dd>
              </dl>
            )}
        </Card>
      </div>
    </>
  );
}
