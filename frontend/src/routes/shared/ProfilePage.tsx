import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2, ChevronRight, Globe, HelpCircle, Loader2, LogOut, Mail, Phone,
  Send, ShieldCheck, User as UserIcon, ArrowLeft, Check,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Field, inputCls } from '@/components/ui/Modal';
import { PhoneInput, EmailInput } from '@/components/ui/FormFields';
import { Select } from '@/components/ui/Select';
import { DatePicker } from '@/components/ui/DatePicker';
import { toast } from '@/lib/feedback';
import { useSession } from '@/store/session';
import type { MeResponse } from '@/types';
import { setSessionToken } from '@/lib/api';
import { useUpdateProfile } from '@/lib/mutations';
import { phoneOrEmpty } from '@/lib/phone';
import { SUPPORT_USERNAME, CHANNEL_USERNAME, isInsideTelegramClient } from '@/lib/telegram';

type View = 'menu' | 'details' | 'language' | 'help';

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const me = useSession((s) => s.me);
  const nav = useNavigate();
  const update = useUpdateProfile();
  const [view, setView] = useState<View>('menu');
  const [saved, setSaved] = useState(false);

  const [form, setForm] = useState({
    first_name: '', last_name: '', phone: '', email: '',
    birthdate: '', gender: '' as '' | 'male' | 'female',
  });

  useEffect(() => {
    if (!me) return;
    setForm({
      first_name: me.firstName ?? '',
      last_name: me.lastName ?? '',
      phone: me.phone ?? '',
      email: me.email ?? '',
      birthdate: me.birthdate ?? '',
      gender: (me.gender ?? '') as '' | 'male' | 'female',
    });
  }, [me]);

  const signOut = () => { setSessionToken(null); nav('/auth/login', { replace: true }); };

  const saveDetails = async () => {
    try {
      await update.mutateAsync({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: phoneOrEmpty(form.phone),
        email: form.email.trim(),
        birthdate: form.birthdate,
        gender: form.gender,
        locale: (me?.locale ?? 'uz') as 'uz' | 'ru',
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setView('menu');
    } catch (ex) {
      const e = ex as { response?: { data?: { detail?: string } } };
      toast.error(e.response?.data?.detail ?? t('common.errorLoading'));
    }
  };

  const pickLanguage = async (locale: 'uz' | 'ru') => {
    if (locale !== i18n.language) i18n.changeLanguage(locale);
    try {
      await update.mutateAsync({ locale });
      toast.success(t('common.saved', 'Saqlandi'));
    } catch { /* language already switched client-side */ }
    setView('menu');
  };

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker={t('profile.kicker')} title={t('nav.profile')} subtitle={t('profile.subtitle')} />
      </div>

      <div className="mx-auto w-full max-w-lg">
        {view === 'menu' && (
          <Menu
            me={me}
            onPick={setView}
            onSignOut={signOut}
            t={t}
          />
        )}
        {view === 'details' && (
          <DetailsView
            form={form} setForm={setForm} onBack={() => setView('menu')}
            onSave={saveDetails} saving={update.isPending} saved={saved} t={t}
          />
        )}
        {view === 'language' && (
          <LanguageView current={(me?.locale ?? 'uz') as 'uz' | 'ru'} onPick={pickLanguage} onBack={() => setView('menu')} t={t} />
        )}
        {view === 'help' && (
          <HelpView phone={me?.phone ?? ''} onBack={() => setView('menu')} t={t} />
        )}
      </div>
    </>
  );
}

// ── Sub-views ────────────────────────────────────────────────────────────────

type TFn = TFunction;

function SubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <button onClick={onBack} className="grid h-9 w-9 place-items-center rounded-xl border border-line text-ink-soft hover:text-ink hover:bg-ink/5">
        <ArrowLeft size={16} />
      </button>
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
  );
}

function Menu({ me, onPick, onSignOut, t }: {
  me: MeResponse | null;
  onPick: (v: View) => void; onSignOut: () => void; t: TFn;
}) {
  const rows: Array<{ key: View; icon: typeof UserIcon; label: string; sub: string }> = [
    { key: 'details',  icon: UserIcon,   label: t('profile.menuDetails', 'Shaxsiy maʼlumotlar'), sub: t('profile.menuDetailsSub', 'Ism, telefon, sana') },
    { key: 'language', icon: Globe,      label: t('profile.menuLanguage', 'Til'),                sub: me?.locale === 'ru' ? 'Русский' : "O'zbekcha" },
    { key: 'help',     icon: HelpCircle, label: t('profile.menuHelp', 'Yordam'),                 sub: t('profile.menuHelpSub', 'Qo‘llab-quvvatlash bilan bog‘lanish') },
  ];
  return (
    <div className="space-y-5">
      <section className="card p-6">
        <div className="flex items-center gap-4">
          <Avatar name={me?.firstName ?? me?.telegramUsername ?? '?'} photoUrl={me?.photoUrl} size="lg" />
          <div className="min-w-0">
            <div className="truncate text-xl font-semibold">
              {[me?.firstName, me?.lastName].filter(Boolean).join(' ') || '—'}
            </div>
            {me?.telegramUsername && (
              <a href={`https://t.me/${me.telegramUsername}`} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
                @{me.telegramUsername}
              </a>
            )}
          </div>
        </div>
        {me?.platformRole && (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-line bg-cream px-4 py-3 text-sm">
            <ShieldCheck size={16} className="text-accent" />
            <span className="font-medium">{t('profile.platformRole')}:</span>
            <Badge tone="accent">{me.platformRole.replace('_', ' ').toUpperCase()}</Badge>
          </div>
        )}
      </section>

      <section className="card overflow-hidden p-0">
        <ul className="divide-y divide-line">
          {rows.map(({ key, icon: Icon, label, sub }) => (
            <li key={key}>
              <button onClick={() => onPick(key)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-ink/5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent"><Icon size={17} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{label}</span>
                  <span className="block truncate text-[12px] text-muted">{sub}</span>
                </span>
                <ChevronRight size={16} className="text-muted" />
              </button>
            </li>
          ))}
        </ul>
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

      {!isInsideTelegramClient() && (
        <Button variant="outline" size="md" onClick={onSignOut} className="w-full">
          <LogOut size={16} /> {t('common.logout')}
        </Button>
      )}
    </div>
  );
}

function DetailsView({ form, setForm, onBack, onSave, saving, saved, t }: {
  form: { first_name: string; last_name: string; phone: string; email: string; birthdate: string; gender: '' | 'male' | 'female' };
  setForm: React.Dispatch<React.SetStateAction<typeof form>>;
  onBack: () => void; onSave: () => void; saving: boolean; saved: boolean; t: TFn;
}) {
  return (
    <section className="card p-6">
      <SubHeader title={t('profile.menuDetails', 'Shaxsiy maʼlumotlar')} onBack={onBack} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('profile.firstName', 'Ism')}>
          <input className={inputCls} maxLength={64} value={form.first_name}
                 onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} placeholder={t('profile.firstName', 'Ism')} />
        </Field>
        <Field label={t('profile.lastName', 'Familiya')}>
          <input className={inputCls} maxLength={64} value={form.last_name}
                 onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} placeholder={t('profile.lastName', 'Familiya')} />
        </Field>
        <Field label={t('profile.phone', 'Telefon')}>
          <PhoneInput value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} />
        </Field>
        <Field label={t('profile.email', 'E-pochta')}>
          <EmailInput value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} />
        </Field>
        <Field label={t('profile.birthdate', 'Tug‘ilgan sana')}>
          <DatePicker value={form.birthdate} max={new Date().toISOString().slice(0, 10)}
                      onChange={(iso) => setForm((f) => ({ ...f, birthdate: iso }))} />
        </Field>
        <Field label={t('profile.gender', 'Jins')}>
          <Select
            value={form.gender}
            onChange={(v) => setForm((f) => ({ ...f, gender: v as '' | 'male' | 'female' }))}
            options={[
              { value: '', label: t('profile.genderUnset', 'Tanlanmagan') },
              { value: 'male', label: t('profile.male', 'Erkak') },
              { value: 'female', label: t('profile.female', 'Ayol') },
            ]}
          />
        </Field>
      </div>
      <p className="mt-4 text-[12px] text-muted">
        {t('profile.detailsNote', 'Ism, familiya va rasm Telegram’dan ham yangilanishi mumkin. Eslatmalar Telegram bot orqali keladi.')}
      </p>
      <Button variant="primary" size="md" onClick={onSave} disabled={saving} className="mt-5 w-full">
        {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {saved ? t('common.saved', 'Saqlandi') : t('common.save')}
      </Button>
    </section>
  );
}

function LanguageView({ current, onPick, onBack, t }: {
  current: 'uz' | 'ru'; onPick: (l: 'uz' | 'ru') => void; onBack: () => void; t: TFn;
}) {
  const opts: Array<{ code: 'uz' | 'ru'; label: string; native: string }> = [
    { code: 'uz', label: "O'zbekcha", native: 'Uzbek' },
    { code: 'ru', label: 'Русский', native: 'Russian' },
  ];
  return (
    <section className="card p-6">
      <SubHeader title={t('profile.menuLanguage', 'Til')} onBack={onBack} />
      <ul className="space-y-2.5">
        {opts.map((o) => (
          <li key={o.code}>
            <button onClick={() => onPick(o.code)}
                    className="flex w-full items-center justify-between rounded-xl border border-line px-4 py-4 text-left hover:bg-ink/5">
              <span>
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-[12px] text-muted">{o.native}</span>
              </span>
              {current === o.code && <Check size={18} className="text-accent" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HelpView({ phone, onBack, t }: { phone: string; onBack: () => void; t: TFn }) {
  const items = [
    { icon: Send, title: `@${SUPPORT_USERNAME}`, sub: t('profile.supportTg', 'Qo‘llab-quvvatlash xizmati'), href: `https://t.me/${SUPPORT_USERNAME}` },
    { icon: Send, title: `@${CHANNEL_USERNAME}`, sub: t('profile.channel', 'Rasmiy kanal · yangiliklar'), href: `https://t.me/${CHANNEL_USERNAME}` },
    { icon: Mail, title: 'support@muddato.uz', sub: t('profile.supportEmail', 'E-pochta orqali yozing'), href: 'mailto:support@muddato.uz' },
  ];
  return (
    <section className="card p-6">
      <SubHeader title={t('profile.menuHelp', 'Yordam')} onBack={onBack} />
      <ul className="space-y-2.5">
        {items.map((it) => (
          <li key={it.title}>
            <a href={it.href} target="_blank" rel="noreferrer"
               className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-ink/20">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent"><it.icon size={16} /></span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{it.title}</span>
                <span className="block truncate text-[12px] text-muted">{it.sub}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {phone && (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-cream px-4 py-3">
          <Phone size={16} className="text-muted" />
          <div className="min-w-0">
            <div className="text-[12px] text-muted">{t('profile.myPhone', 'Mening telefonim')}</div>
            <div className="truncate text-sm font-medium tabular-nums">{phone}</div>
          </div>
        </div>
      )}
    </section>
  );
}
