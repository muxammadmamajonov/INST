import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2, Loader2, LogOut, Mail, Phone, Send, ShieldCheck, User as UserIcon,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Field, inputCls } from '@/components/ui/Modal';
import { toast } from '@/lib/feedback';
import { useSession } from '@/store/session';
import { setSessionToken } from '@/lib/api';
import { useUpdateProfile } from '@/lib/mutations';
import { SUPPORT_USERNAME, BOT_USERNAME, isInsideTelegramClient, botDeepLink } from '@/lib/telegram';

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const me = useSession((s) => s.me);
  const nav = useNavigate();
  const update = useUpdateProfile();
  const [saved, setSaved] = useState(false);

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    birthdate: '',
    gender: '' as '' | 'male' | 'female',
    locale: 'uz' as 'uz' | 'ru',
  });

  // Hydrate the form from the session once me is available.
  useEffect(() => {
    if (!me) return;
    setForm({
      first_name: me.firstName ?? '',
      last_name: me.lastName ?? '',
      phone: me.phone ?? '',
      email: me.email ?? '',
      birthdate: me.birthdate ?? '',
      gender: (me.gender ?? '') as '' | 'male' | 'female',
      locale: (me.locale ?? 'uz') as 'uz' | 'ru',
    });
  }, [me]);

  const signOut = () => {
    setSessionToken(null);
    nav('/auth/login', { replace: true });
  };

  const save = async () => {
    try {
      await update.mutateAsync({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        birthdate: form.birthdate,
        gender: form.gender,
        locale: form.locale,
      });
      if (form.locale !== i18n.language) i18n.changeLanguage(form.locale);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const SaveBtn = (
    <Button variant="primary" size="md" onClick={save} disabled={update.isPending}>
      {update.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
      {saved ? t('common.saved', 'Saqlandi') : t('common.save')}
    </Button>
  );

  return (
    <>
      <PageHeader
        kicker={t('profile.kicker')}
        title={t('nav.profile')}
        subtitle={t('profile.subtitle')}
        actions={<DesktopActionBar>{SaveBtn}</DesktopActionBar>}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
        {/* ── Left column: identity card + editable form + memberships ─── */}
        <div className="space-y-5">
          {/* Identity header (read-only — name/photo come from Telegram) */}
          <section className="card p-6">
            <div className="flex items-center gap-4">
              <Avatar
                name={me?.firstName ?? me?.telegramUsername ?? '?'}
                photoUrl={me?.photoUrl}
                size="lg"
              />
              <div className="min-w-0">
                <div className="truncate text-xl font-semibold">
                  {[me?.firstName, me?.lastName].filter(Boolean).join(' ') || '—'}
                </div>
                {me?.telegramUsername && (
                  <a
                    href={`https://t.me/${me.telegramUsername}`}
                    target="_blank" rel="noreferrer"
                    className="text-sm text-accent hover:underline"
                  >@{me.telegramUsername}</a>
                )}
                <div className="mt-1 text-[12px] text-muted font-mono">
                  Telegram ID: {me?.telegramId ?? '—'}
                </div>
              </div>
            </div>

            {me?.platformRole && (
              <div className="mt-6 flex items-center gap-2 rounded-xl border border-line bg-cream px-4 py-3 text-sm">
                <ShieldCheck size={16} className="text-accent" />
                <span className="font-medium">{t('profile.platformRole')}:</span>
                <Badge tone="accent">{me.platformRole.replace('_', ' ').toUpperCase()}</Badge>
              </div>
            )}
          </section>

          {/* Editable personal details — cash-app style single form */}
          <section className="card p-6">
            <h2 className="kicker mb-4">{t('profile.detailsSection', 'SHAXSIY MA’LUMOTLAR')}</h2>

            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t('profile.firstName', 'Ism')}>
                <input
                  className={inputCls} maxLength={64}
                  value={form.first_name}
                  onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                  placeholder={t('profile.firstName', 'Ism')}
                />
              </Field>
              <Field label={t('profile.lastName', 'Familiya')}>
                <input
                  className={inputCls} maxLength={64}
                  value={form.last_name}
                  onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                  placeholder={t('profile.lastName', 'Familiya')}
                />
              </Field>
              <Field label={t('profile.phone', 'Telefon')}>
                <div className="relative">
                  <Phone size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    className={`${inputCls} pl-9`} maxLength={32} inputMode="tel"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+998 90 123 45 67"
                  />
                </div>
              </Field>
              <Field label={t('profile.email', 'E-pochta')}>
                <div className="relative">
                  <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    type="email" className={`${inputCls} pl-9`} maxLength={255}
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="salom@example.com"
                  />
                </div>
              </Field>
              <Field label={t('profile.birthdate', 'Tug’ilgan sana')}>
                <input
                  type="date" className={inputCls}
                  value={form.birthdate}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setForm((f) => ({ ...f, birthdate: e.target.value }))}
                />
              </Field>
              <Field label={t('profile.gender', 'Jins')}>
                <select
                  className={inputCls}
                  value={form.gender}
                  onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value as '' | 'male' | 'female' }))}
                >
                  <option value="">{t('profile.genderUnset', 'Tanlanmagan')}</option>
                  <option value="male">{t('profile.male', 'Erkak')}</option>
                  <option value="female">{t('profile.female', 'Ayol')}</option>
                </select>
              </Field>
              <Field label={t('profile.languageLabel')} hint={t('profile.languageHint')}>
                <select
                  className={inputCls}
                  value={form.locale}
                  onChange={(e) => setForm((f) => ({ ...f, locale: e.target.value as 'uz' | 'ru' }))}
                >
                  <option value="uz">O'zbekcha</option>
                  <option value="ru">Русский</option>
                </select>
              </Field>
            </div>

            <p className="mt-4 text-[12px] text-muted">
              {t('profile.detailsNote', 'Ism, familiya va rasm Telegram’dan ham yangilanishi mumkin. Eslatmalar Telegram bot orqali keladi.')}
            </p>
          </section>

          {(me?.tenants?.length ?? 0) > 0 && (
            <section className="card p-6">
              <div className="kicker mb-3">{t('profile.businessesSection')}</div>
              <ul className="space-y-2">
                {me!.tenants.map((tn) => (
                  <li key={tn.id} className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{tn.name}</div>
                      <div className="text-[12px] text-muted">{tn.role} · {t(`status.${tn.status}`, tn.status)}</div>
                    </div>
                    <span className="text-[11px] font-mono tracking-wider text-muted">{tn.planCode.toUpperCase()}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* ── Right column: support + bot link + logout ───────────────── */}
        <aside className="flex flex-col gap-5">
          <div className="card p-6">
            <h3 className="kicker mb-3">{t('profile.supportSection')}</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href={`https://t.me/${SUPPORT_USERNAME}`}
                  target="_blank" rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-ink/20"
                >
                  <Send size={16} className="text-accent" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">@{SUPPORT_USERNAME}</div>
                    <div className="text-[12px] text-muted">{t('profile.supportTg')}</div>
                  </div>
                </a>
              </li>
              <li>
                <a
                  href={`https://t.me/${BOT_USERNAME}`}
                  target="_blank" rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-ink/20"
                >
                  <UserIcon size={16} className="text-accent" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">@{BOT_USERNAME}</div>
                    <div className="text-[12px] text-muted">{t('profile.openBot')}</div>
                  </div>
                </a>
              </li>
            </ul>
          </div>

          {isInsideTelegramClient() ? (
            <a
              href={botDeepLink()}
              target="_blank" rel="noreferrer"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink-soft hover:bg-ink/5"
            >
              <Send size={16} /> @{BOT_USERNAME}
            </a>
          ) : (
            <Button variant="outline" size="md" onClick={signOut} className="self-stretch">
              <LogOut size={16} /> {t('common.logout')}
            </Button>
          )}
        </aside>
      </div>

      {/* Single save — also reachable on mobile where the header bar is hidden. */}
      <div className="mt-6 flex justify-end">{SaveBtn}</div>
    </>
  );
}
