import { useTranslation } from 'react-i18next';
import { Settings, ShieldCheck, Database, Bot } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { DesktopActionBar } from '@/components/layout/TopBar';
import { usePlatformSettings } from '@/lib/queries';

export default function PlatformSettingsPage() {
  const { t } = useTranslation();
  const q = usePlatformSettings();

  return (
    <>
      <PageHeader
        kicker={`PLATFORM · ${t('nav.settings').toUpperCase()}`}
        title={t('nav.settings')}
        subtitle="Platforma darajasidagi sozlamalar va kalitlar"
        actions={<DesktopActionBar />}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SettingCard icon={<Bot size={18} />} title="MuddatoBot" hint="Bot username, webhook va menyu tugmasi backend orqali boshqariladi">
          <KV k="Bot username" v="@MuddatoBot" />
          <KV k="Webhook" v="POST /api/bot/webhook" />
          <KV k="Menu URL" v="muddato.pages.dev" />
        </SettingCard>

        <SettingCard icon={<Database size={18} />} title="Ma'lumotlar bazasi" hint="Supabase Postgres · ap-northeast-1 (Tokyo)">
          <KV k="Schema" v="21 jadval · 12 enum" />
          <KV k="Alembic" v="head" />
          <KV k="Connection" v="pgbouncer pooler" />
        </SettingCard>

        <SettingCard icon={<ShieldCheck size={18} />} title="Xavfsizlik" hint="JWT, OAuth, audit log">
          <KV k="JWT TTL" v="14 kun · HS256" />
          <KV k="Login Widget" v="data-telegram-login=MuddatoBot" />
          <KV k="OIDC client" v="8820628022" />
        </SettingCard>

        <SettingCard icon={<Settings size={18} />} title="Kalit/qiymat" hint="Custom platforma sozlamalari">
          {q.isLoading && <div className="text-sm text-muted">Yuklanmoqda…</div>}
          {!q.isLoading && (q.data?.length ?? 0) === 0 && (
            <div className="text-sm text-muted">Hozircha custom sozlamalar yo'q.</div>
          )}
          {q.data?.map((s) => (
            <KV key={s.key} k={s.key} v={JSON.stringify(s.value).slice(0, 40)} />
          ))}
        </SettingCard>
      </div>
    </>
  );
}

function SettingCard({
  icon, title, hint, children,
}: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color:var(--c-accent-soft)] text-accent">{icon}</span>
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          {hint && <p className="text-[12px] text-muted">{hint}</p>}
        </div>
      </div>
      <dl className="mt-5 space-y-2.5">{children}</dl>
    </section>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="text-muted">{k}</dt>
      <dd className="truncate font-mono text-[12px] text-ink-soft">{v}</dd>
    </div>
  );
}
