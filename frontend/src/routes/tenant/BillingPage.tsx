import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, FileText, Sparkles, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { Button } from '@/components/ui/Button';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { money, shortDate } from '@/lib/format';
import {
  changeTenantPlan, downloadInvoicePdf, usePublicPlans,
  useTenantBilling, useTenantInvoices, useTenantTopupInfo,
  type InvoiceRow, type PublicPlan,
} from '@/lib/queries';
import { TopUpModal } from './_modals/TopUpModal';

const INVOICE_TONE: Record<InvoiceRow['status'], BadgeTone> = {
  open: 'warn', paid: 'success', overdue: 'danger', void: 'neutral',
};

const PLAN_NAME: Record<string, string> = {
  trial: 'Trial', lite: 'Lite', pro: 'Pro', custom: 'Custom',
};

export default function BillingPage() {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const lng = (locale ?? i18n.language ?? 'uz') as 'uz' | 'ru';
  const planName = (p: { name_uz: string; name_ru?: string | null }) => (lng === 'ru' && p.name_ru) ? p.name_ru : p.name_uz;
  const qc = useQueryClient();
  const billing = useTenantBilling();
  const invoices = useTenantInvoices();
  const plans = usePublicPlans();
  const topupInfo = useTenantTopupInfo();

  const [picking, setPicking] = useState<PublicPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [dlId, setDlId] = useState<string | null>(null);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const [topupOpen, setTopupOpen] = useState(false);

  const b = billing.data;
  const selectable = (plans.data ?? []).filter((p) => p.code !== 'trial');

  const confirmChange = async () => {
    if (!picking || picking.code === 'trial') return;
    setBusy(true); setPlanErr(null);
    try {
      await changeTenantPlan(picking.code);
      await qc.invalidateQueries({ queryKey: ['tenant', 'billing'] });
      await qc.invalidateQueries({ queryKey: ['me'] });
      setPicking(null);
    } catch (ex) {
      const e = ex as { response?: { status?: number; data?: { detail?: { error?: string; balance?: number; required?: number } | string } } };
      const detail = e.response?.data?.detail;
      if (e.response?.status === 402 && typeof detail === 'object' && detail?.error === 'insufficient_balance') {
        setPlanErr(t('billing.insufficient', {
          balance: money(detail.balance ?? 0), required: money(detail.required ?? 0),
          defaultValue: `Balans yetarli emas. Hozir: ${money(detail.balance ?? 0)} so'm, kerak: ${money(detail.required ?? 0)} so'm. Balansni to'ldirish uchun @MuddatoSupport bilan bog'laning.`,
        }));
      } else {
        setPlanErr(typeof detail === 'string' ? detail : t('common.errorLoading'));
      }
    } finally {
      setBusy(false);
    }
  };

  const download = async (id: string) => {
    setDlId(id);
    try { await downloadInvoicePdf(id); }
    finally { setDlId(null); }
  };

  return (
    <div>
      <div className="hidden md:block">
        <PageHeader
          kicker={t('billing.kicker', 'Hisob-kitob')}
          title={t('billing.title', 'Tarif va to’lovlar')}
          subtitle={t('billing.subtitle', 'Joriy tarifingiz, foydalanish va hisob-fakturalar tarixi.')}
        />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('billing.title', 'Tarif va to’lovlar')} subtitle={t('billing.kicker', 'Hisob-kitob')} />
      </div>

      {/* (#403) Gate the plan/usage + balance summary behind billing/topup
          load+error so it never renders "Trial / 0 so'm" from an errored or
          in-flight query. */}
      {billing.isError || topupInfo.isError ? (
        <ErrorCard onRetry={() => { void billing.refetch(); void topupInfo.refetch(); }} />
      ) : billing.isLoading || topupInfo.isLoading ? (
        <section className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-28 animate-pulse bg-line/30" />)}
        </section>
      ) : (<>
      {/* current plan + usage */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <div className="kicker mb-2">{t('billing.currentPlan', 'Joriy tarif')}</div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-semibold tracking-tight">
              {PLAN_NAME[b?.plan_code ?? 'trial'] ?? b?.plan_code}
            </span>
            {b && <Badge tone={b.status === 'active' ? 'success' : 'warn'}>{t(`status.${b.status}`, b.status)}</Badge>}
          </div>
          {b?.trial_ends_at && (
            <p className="mt-2 text-[12px] text-muted">
              {t('billing.trialEnds', 'Sinov tugaydi')}: {shortDate(b.trial_ends_at)}
            </p>
          )}
        </div>

        <div className="card p-5">
          <div className="kicker mb-2">{t('billing.activeCredits', 'Faol bo’lib-to’lovlar')}</div>
          <div className="text-2xl font-semibold tracking-tight">{b?.active_installments ?? '—'}</div>
        </div>

        <div className="card p-5">
          <div className="kicker mb-2">{t('billing.projected', 'Joriy oy uchun')}</div>
          <div className="text-2xl font-semibold tracking-tight">
            {b?.projected ? money(b.projected.amount) : '—'}
            {b?.projected && <span className="ml-1 text-sm text-muted">{t('common.sum', 'so’m')}</span>}
          </div>
        </div>
      </section>

      {/* prepaid balance + top-up */}
      <section className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-center gap-3">
          <Wallet className="text-accent" size={20} />
          <div>
            <div className="kicker">{t('billing.balance', 'Balans')}</div>
            <div className="text-2xl font-semibold tabular-nums tracking-tight">
              {money(topupInfo.data?.balance ?? 0)} <span className="text-sm text-muted">{t('billing.currency')}</span>
            </div>
          </div>
        </div>
        <Button onClick={() => setTopupOpen(true)}>
          <Wallet size={15} /> {t('topup.title', 'Balansni to‘ldirish')}
        </Button>
      </section>
      </>)}

      {/* Overage / Flex estimate breakdown */}
      {b?.projected && (b.projected.contract_overage_price != null || (b.projected.included_contracts ?? 0) === 0) && (
        <section className="card mt-4 p-5">
          <div className="kicker mb-2">{t('billing.estimate', 'Joriy oy taxminiy hisobi')}</div>
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink-soft">
            <span className="font-mono">{money(b.base_price)} {t('billing.currency')}</span>
            {b.projected.contract_overage_price != null && (b.projected.included_contracts ?? 0) === 0 ? (
              <span>
                + {b.projected.active_count} × {money(b.projected.contract_overage_price)} {t('billing.currency')}
              </span>
            ) : b.projected.contract_overage_price != null && b.projected.active_count > (b.projected.included_contracts ?? 0) ? (
              <span>
                + {b.projected.active_count - (b.projected.included_contracts ?? 0)} {t('billing.overContracts', 'qoʻshimcha shartnoma')} × {money(b.projected.contract_overage_price)}
              </span>
            ) : null}
            <span className="font-semibold text-ink">= {money(b.projected.amount)} {t('billing.currency')}</span>
          </div>
        </section>
      )}

      {/* Upgrade recommendation */}
      {b?.suggestion && (
        <section className="card mt-4 flex flex-wrap items-center justify-between gap-3 border-accent/30 bg-[color:var(--c-accent-soft)] p-5">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 text-accent" size={18} />
            <div>
              <p className="font-semibold">{b.suggestion.message}</p>
              <p className="mt-0.5 text-[13px] text-ink-soft">
                {t('billing.suggestCompare', 'Hozirgi taxмин: {{cur}} → {{plan}}: {{price}}', {
                  cur: `${money(b.suggestion.current_projected)} ${t('billing.currency')}`,
                  plan: b.suggestion.to_plan_name,
                  price: `${money(b.suggestion.plan_price)} ${t('billing.currency')}`,
                })}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => setPicking(selectable.find((p) => p.code === b.suggestion!.to_plan) ?? null)}>
            {b.suggestion.to_plan_name} <ArrowUpRight size={14} />
          </Button>
        </section>
      )}

      {/* plan picker */}
      <section className="mt-6">
        <h3 className="mb-3 text-base font-semibold">{t('billing.choosePlan', 'Tarifni o’zgartirish')}</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {selectable.map((p) => {
            const isCurrent = p.code === b?.plan_code;
            return (
              <div key={p.code} className="card flex flex-col p-5">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold">{planName(p)}</span>
                  {p.badge === 'most_popular' && <Badge tone="accent">{t('billing.popular', 'Mashhur')}</Badge>}
                </div>
                <div className="mt-2 text-2xl font-semibold tracking-tight">
                  {p.is_contact_sales
                    ? (lng === 'ru' ? 'Договорная' : 'Kelishiladi')
                    : p.code === 'custom' && p.price_per_installment != null
                      ? <>{money(p.price_per_installment)}<span className="text-sm text-muted">/{t('billing.perCredit', 'bo’lib-to’lov')}</span></>
                      : <>{money(p.price_monthly)}<span className="text-sm text-muted">/{t('billing.perMonth', 'oy')}</span></>}
                </div>
                {(() => { const d = lng === 'ru' ? (p.description_ru ?? p.description_uz) : p.description_uz; return d ? <p className="mt-2 text-[13px] text-ink-soft">{d}</p> : null; })()}
                <div className="mt-4 pt-2">
                  {p.is_contact_sales ? (
                    <a href="https://t.me/MuddatoSupport" target="_blank" rel="noreferrer" className="block">
                      <Button block variant="primary">
                        {lng === 'ru' ? 'Связаться' : 'Bogʻlanish'}
                      </Button>
                    </a>
                  ) : (
                    <Button
                      block
                      variant={isCurrent ? 'soft' : 'primary'}
                      disabled={isCurrent}
                      onClick={() => setPicking(p)}
                    >
                      {isCurrent ? t('billing.current', 'Joriy tarif') : t('billing.select', 'Tanlash')}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* invoice history */}
      <section className="mt-8">
        <h3 className="mb-3 text-base font-semibold">{t('billing.invoices', 'Hisob-fakturalar')}</h3>
        <div className="card overflow-x-auto p-0">
          {invoices.isError ? (
            <div className="px-5 py-10"><ErrorCard onRetry={() => { void invoices.refetch(); }} /></div>
          ) : invoices.data && invoices.data.length > 0 ? (
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">{t('billing.period', 'Davr')}</th>
                  <th className="px-5 py-3">{t('billing.amount', 'Summa')}</th>
                  <th className="px-5 py-3">{t('billing.status', 'Holat')}</th>
                  <th className="px-5 py-3">{t('billing.due', 'Muddat')}</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {invoices.data.map((inv) => (
                  <tr key={inv.id} className="border-b border-line/60 last:border-0">
                    <td className="px-5 py-3">{shortDate(inv.period_start)} – {shortDate(inv.period_end)}</td>
                    <td className="px-5 py-3 font-medium">{money(inv.amount)}</td>
                    <td className="px-5 py-3"><Badge tone={INVOICE_TONE[inv.status]}>{t(`status.${inv.status}`, inv.status)}</Badge></td>
                    <td className="px-5 py-3 text-muted">{inv.due_at ? shortDate(inv.due_at) : '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <Button variant="ghost" size="sm" disabled={dlId === inv.id} onClick={() => download(inv.id)}>
                        <FileText size={14} /> PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="px-5 py-10 text-center text-sm text-muted">
              {t('billing.noInvoices', 'Hozircha hisob-faktura yo’q.')}
            </div>
          )}
        </div>
      </section>

      {/* confirm modal */}
      <Modal
        open={picking !== null}
        title={t('billing.confirmTitle', 'Tarifni o’zgartirish')}
        subtitle={picking ? `${PLAN_NAME[b?.plan_code ?? ''] ?? b?.plan_code} → ${planName(picking)}` : undefined}
        onClose={() => { if (!busy) { setPicking(null); setPlanErr(null); } }}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setPicking(null)}>
              {t('common.cancel', 'Bekor qilish')}
            </Button>
            <Button disabled={busy} onClick={confirmChange}>
              {busy ? t('common.saving', 'Saqlanmoqda…') : t('billing.confirm', 'Tasdiqlash')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-soft">
          {t('billing.confirmBody', 'Tarif darhol o’zgaradi. Keyingi hisob-faktura yangi tarif bo’yicha shakllantiriladi.')}
        </p>
        {picking && picking.price_monthly ? (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-cream px-3 py-2 text-sm">
            <span className="text-muted">{t('billing.willCharge', 'Balansdan yechiladi')}</span>
            <span className="font-semibold tabular-nums">{money(picking.price_monthly)} {t('billing.currency')}</span>
          </div>
        ) : null}
        {planErr && (
          <div className="mt-3 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-sm text-danger">
            {planErr}
            <Button size="sm" variant="outline" className="mt-2"
                    onClick={() => { setPicking(null); setPlanErr(null); setTopupOpen(true); }}>
              <Wallet size={14} /> {t('topup.title', 'Balansni to‘ldirish')}
            </Button>
          </div>
        )}
      </Modal>

      <TopUpModal open={topupOpen} onClose={() => { setTopupOpen(false); qc.invalidateQueries({ queryKey: ['tenant', 'topup-info'] }); }} />
    </div>
  );
}
