import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronDown, Loader2 } from 'lucide-react';
import { api, setSessionToken } from '@/lib/api';
import { apiErrorMessage } from '@/lib/errors';
import { getTelegramWebApp, isInsideTelegramClient } from '@/lib/telegram';
import { Logo } from '@/components/layout/Logo';
import { LoadingSplash } from '@/components/ui/LoadingSplash';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { PassportInput } from '@/components/ui/FormFields';
import { Select } from '@/components/ui/Select';
import { DatePicker } from '@/components/ui/DatePicker';

interface InviteContext {
  kind: 'customer' | 'staff' | 'platform_admin';
  tenant_name: string;
  tenant_slug: string;
  tenant_logo: string | null;
  role: string | null;
  preset: Record<string, unknown>;
  custom_fields: Array<{
    key: string; label: string;
    type: 'text' | 'phone' | 'date' | 'file' | 'select' | 'number';
    required: boolean; options?: string[];
  }>;
}

/**
 * Public Mini-App invite handler at /m/:slug/i/:token.
 *
 *   1. Fetch invitation context → know kind/role/custom fields
 *   2. Capture Telegram initData (required for tg_id catch)
 *   3. Render the right form (customer / staff)
 *   4. Submit → backend creates the record and ties it to the user
 */
export default function JoinPage() {
  // The canonical /i/:token form carries no slug — the backend resolves the
  // tenant from the token. (Legacy /m/:slug/i/:token still routes here.)
  const { token } = useParams<{ slug?: string; token: string }>();
  const { t } = useTranslation();
  const [ctx, setCtx]     = useState<InviteContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone]   = useState(false);
  const insideTg = isInsideTelegramClient();

  // Form state (works for both kinds; only relevant fields submitted)
  const [fullName, setFullName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone]   = useState('');
  const [passport, setPassport] = useState('');
  const [jshshir, setJshshir] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [address, setAddress] = useState('');
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [showMore, setShowMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) { setError('no_token'); setLoading(false); return; }
    const tg = getTelegramWebApp();
    try { tg?.ready(); (tg as { expand?: () => void } | undefined)?.expand?.(); } catch { /* ignore */ }
    api.get<InviteContext>(`/inv/${token}`)
      .then((r) => {
        setCtx(r.data);
        // Pre-fill names from Telegram if available
        const u = (tg as { initDataUnsafe?: { user?: { first_name?: string; last_name?: string } } } | undefined)?.initDataUnsafe?.user;
        if (u?.first_name) {
          setFirstName(u.first_name);
          if (r.data.kind === 'customer')
            setFullName(`${u.first_name} ${u.last_name ?? ''}`.trim());
        }
        if (u?.last_name) setLastName(u.last_name);
      })
      .catch((ex) => setError(apiErrorMessage(ex)))
      .finally(() => setLoading(false));
  }, [token]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const tg = getTelegramWebApp();
      const initData = tg?.initData ?? '';
      if (!initData) {
        throw new Error(t('join.openInTelegramFirst'));
      }
      const payload = ctx?.kind === 'customer'
        ? {
            init_data: initData, full_name: fullName, phone,
            passport_series: passport.slice(0, 2) || null, passport_number: passport.slice(2) || null,
            jshshir: jshshir || null, birthdate: birthdate || null,
            address: address || null, locale: 'uz', extra,
          }
        : { init_data: initData, first_name: firstName, last_name: lastName || null, phone, locale: 'uz' };
      const res = await api.post<{ token?: string }>(`/inv/${token}/claim`, payload);
      // Log the joiner straight in and send them to their dashboard — a full
      // reload re-bootstraps the session and the app routes them by persona, so
      // there's no second login and no "link expired" if they reload.
      if (res.data?.token) {
        setSessionToken(res.data.token);
        setDone(true);
        setTimeout(() => { window.location.replace('/'); }, 1200);
        return;
      }
      setDone(true);
    } catch (ex) {
      // A locally-thrown Error (e.g. "open in Telegram first") carries a ready
      // localized message and no axios response — keep it; map API errors via
      // the shared helper so backend snake_case codes are localized.
      const e = ex as { response?: unknown; message?: string };
      setError(e?.response ? apiErrorMessage(ex) : (e?.message ?? apiErrorMessage(ex)));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSplash label={t('join.loading')} />;

  if (error && !ctx) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream px-6">
        <div className="card w-full max-w-md p-8 text-center">
          <Logo className="mx-auto mb-4" />
          <h1 className="mt-2 text-lg font-semibold">{t('join.errTitle')}</h1>
          <p className="mt-2 text-sm text-ink-soft">{error}</p>
        </div>
      </main>
    );
  }

  if (done) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream px-6">
        <div className="card w-full max-w-md p-8 text-center">
          <CheckCircle2 size={36} className="mx-auto text-success" />
          <h1 className="mt-3 text-xl font-semibold">{t('join.doneTitle')}</h1>
          <p className="mt-2 text-sm text-ink-soft">
            {ctx?.kind === 'customer'
              ? t('join.doneCustomer')
              : ctx?.kind === 'platform_admin'
                ? t('join.doneAdmin', 'Siz platforma admini sifatida qo‘shildingiz.')
                : t('join.doneStaff')}
          </p>
          <div className="mt-4 inline-flex items-center gap-2 text-[13px] text-muted">
            <Loader2 size={15} className="animate-spin" /> {t('join.redirecting', 'Panelga yo‘naltirilmoqda…')}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-start bg-cream px-4 py-8 sm:px-6">
      <div className="card mx-auto w-full max-w-md p-6">
        {/* Tenant brand */}
        <header className="mb-5 flex items-center gap-3">
          {ctx?.tenant_logo
            ? <img src={ctx.tenant_logo} alt="" className="h-10 w-10 rounded-xl object-cover" />
            : <div className="h-10 w-10 rounded-xl bg-ink/10" />}
          <div className="min-w-0">
            <div className="truncate font-semibold">{ctx?.tenant_name}</div>
            <div className="text-[11px] uppercase tracking-wider text-muted">
              {ctx?.kind === 'customer'
                ? t('join.kindCustomer')
                : ctx?.kind === 'platform_admin'
                  ? t('join.kindAdmin', 'Platforma admini')
                  : t('join.kindStaff')}
              {ctx?.role && ` · ${ctx.role}`}
            </div>
          </div>
        </header>

        {!insideTg && (
          <div className="mb-4 rounded-xl border border-warn/30 bg-[color:var(--c-warn-soft,#fff7e6)] px-3 py-2 text-[12px] text-ink">
            {t('join.openInTelegramHint')}
          </div>
        )}

        <form onSubmit={onSubmit} className="grid gap-4">
          {ctx?.kind === 'customer' ? (
            <>
              <Field label={t('join.fullName')} required>
                <input className={inputCls} value={fullName} required onChange={(e) => setFullName(e.target.value)} />
              </Field>
              <Field label={t('join.phone')} required>
                <input className={inputCls} value={phone} required inputMode="tel"
                       onChange={(e) => setPhone(e.target.value)} placeholder="+998901234567" />
              </Field>

              {/* Passport / JSHSHIR / birthdate / address are not needed to join —
                  the shop collects them later at sale time. Keep onboarding to
                  name + phone; surface the rest behind an opt-in disclosure so a
                  customer can still pre-fill them if they want. */}
              <button type="button" onClick={() => setShowMore((v) => !v)}
                      className="flex items-center justify-between rounded-xl border border-line bg-cream px-4 py-3 text-sm font-medium text-ink-soft hover:bg-ink/5">
                <span>{t('join.moreDetails', "Qo'shimcha ma'lumotlar (ixtiyoriy)")}</span>
                <ChevronDown size={16} className={showMore ? 'rotate-180 transition' : 'transition'} />
              </button>
              {showMore && (
                <div className="grid gap-4">
                  <Field label={t('join.passport', 'Pasport (AA1234567)')}>
                    <PassportInput value={passport} onChange={setPassport} />
                  </Field>
                  <Field label={t('join.jshshir')} hint="14 digit">
                    <input className={inputCls} maxLength={14} value={jshshir} inputMode="numeric"
                           onChange={(e) => setJshshir(e.target.value.replace(/\D/g, '').slice(0, 14))} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('join.birthdate')}>
                      <DatePicker value={birthdate} onChange={(iso) => setBirthdate(iso)} />
                    </Field>
                    <Field label={t('join.address')}>
                      <input className={inputCls} value={address}
                             onChange={(e) => setAddress(e.target.value)} />
                    </Field>
                  </div>
                </div>
              )}

              {/* Tenant-defined extra fields */}
              {(ctx?.custom_fields ?? []).map((f) => (
                <Field key={f.key} label={f.label} required={f.required}>
                  {f.type === 'select' ? (
                    <Select
                      value={extra[f.key] ?? ''}
                      onChange={(v) => setExtra({ ...extra, [f.key]: v })}
                      placeholder="—"
                      options={(f.options ?? []).map((o) => ({ value: o, label: o }))}
                    />
                  ) : f.type === 'date' ? (
                    <DatePicker
                      value={extra[f.key] ?? ''}
                      onChange={(iso) => setExtra({ ...extra, [f.key]: iso })}
                    />
                  ) : (
                    <input className={inputCls} type={f.type === 'number' ? 'number' : 'text'}
                           required={f.required} value={extra[f.key] ?? ''}
                           onChange={(e) => setExtra({ ...extra, [f.key]: e.target.value })} />
                  )}
                </Field>
              ))}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('join.firstName')} required>
                  <input className={inputCls} value={firstName} required
                         onChange={(e) => setFirstName(e.target.value)} />
                </Field>
                <Field label={t('join.lastName')}>
                  <input className={inputCls} value={lastName}
                         onChange={(e) => setLastName(e.target.value)} />
                </Field>
              </div>
              <Field label={t('join.phone')} required>
                <input className={inputCls} value={phone} required inputMode="tel"
                       onChange={(e) => setPhone(e.target.value)} placeholder="+998901234567" />
              </Field>
            </>
          )}

          {error && (
            <div className="rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
              {error}
            </div>
          )}

          <Button variant="primary" size="lg" type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 size={16} className="animate-spin" />}
            {t('join.submit')}
          </Button>
        </form>
      </div>
    </main>
  );
}
