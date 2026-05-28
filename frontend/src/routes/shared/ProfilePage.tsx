import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bell, Globe, LogOut, Send, ShieldCheck, User } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { useSession } from '@/store/session';
import { setSessionToken } from '@/lib/api';
import { SUPPORT_USERNAME, BOT_USERNAME, isInsideTelegramClient, botDeepLink } from '@/lib/telegram';

export default function ProfilePage() {
  const { t } = useTranslation();
  const me = useSession((s) => s.me);
  const nav = useNavigate();

  const signOut = () => {
    setSessionToken(null);
    nav('/auth/login', { replace: true });
  };

  return (
    <>
      <PageHeader
        kicker={t('profile.kicker')}
        title={t('nav.profile')}
        subtitle={t('profile.subtitle')}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
        {/* ── Left column: account + memberships + preferences ─────────── */}
        <div className="space-y-5">
          <section className="card p-6">
            <h2 className="kicker mb-4">{t('profile.accountSection')}</h2>

            <div className="flex items-center gap-4">
              <Avatar
                name={me?.firstName ?? me?.telegramUsername ?? '?'}
                photoUrl={me?.photoUrl}
                size="lg"
              />
              <div className="min-w-0">
                <div className="truncate text-xl font-semibold">
                  {me?.firstName ?? '—'} {me?.lastName ?? ''}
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

            {(me?.tenants?.length ?? 0) > 0 && (
              <div className="mt-6">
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
              </div>
            )}
          </section>

          {/* Account preferences */}
          <section className="card p-6">
            <h2 className="kicker mb-4">{t('profile.preferencesSection')}</h2>

            <div className="space-y-3">
              <PrefRow
                icon={<Globe size={16} />}
                title={t('profile.languageLabel')}
                hint={t('profile.languageHint')}
                action={<LocaleToggle />}
              />
              <PrefRow
                icon={<Bell size={16} />}
                title={t('profile.notificationsLabel')}
                hint={t('profile.notificationsHint')}
                action={
                  <a
                    href={botDeepLink('settings')}
                    target="_blank" rel="noreferrer"
                    className="text-[12px] font-medium text-accent hover:underline"
                  >{t('profile.openInBot')}</a>
                }
              />
              <PrefRow
                icon={<User size={16} />}
                title={t('profile.editProfileLabel')}
                hint={t('profile.editProfileHint')}
                action={
                  <span className="rounded-pill bg-cream px-2 py-1 text-[11px] uppercase tracking-wider text-muted">
                    {t('profile.viaTelegram')}
                  </span>
                }
              />
            </div>
          </section>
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
                  <Send size={16} className="text-accent" />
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
    </>
  );
}

function PrefRow({
  icon, title, hint, action,
}: { icon: React.ReactNode; title: string; hint?: string; action: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-cream text-ink-soft">{icon}</span>
        <div className="min-w-0">
          <div className="text-sm font-medium truncate">{title}</div>
          {hint && <div className="text-[12px] text-muted truncate">{hint}</div>}
        </div>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}
