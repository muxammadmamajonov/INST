import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { LogOut, Send, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { useSession } from '@/store/session';
import { setSessionToken } from '@/lib/api';
import { SUPPORT_USERNAME, BOT_USERNAME, isInsideTelegramClient, botDeepLink } from '@/lib/telegram';

export default function ProfilePage() {
  const { t } = useTranslation();
  const me = useSession((s) => s.me);
  const { locale } = useParams<{ locale?: string }>();
  const nav = useNavigate();
  const lng = (locale ?? 'uz');

  const signOut = () => {
    setSessionToken(null);
    nav('/auth/login', { replace: true });
  };

  return (
    <>
      <PageHeader
        kicker={`PROFILE`}
        title={t('nav.profile')}
        subtitle={lng === 'ru' ? 'Аккаунт, язык, выход' : "Hisob, til, chiqish"}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_360px]">
        <section className="card p-6">
          <h2 className="kicker mb-4">{lng === 'ru' ? 'АККАУНТ' : 'HISOB'}</h2>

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
              <span className="font-medium">{lng === 'ru' ? 'Роль платформы' : 'Platforma roli'}:</span>
              <span>{me.platformRole}</span>
            </div>
          )}

          {(me?.tenants?.length ?? 0) > 0 && (
            <div className="mt-6">
              <div className="kicker mb-3">{lng === 'ru' ? 'БИЗНЕСЫ' : 'BIZNESLAR'}</div>
              <ul className="space-y-2">
                {me!.tenants.map((tn) => (
                  <li key={tn.id} className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{tn.name}</div>
                      <div className="text-[12px] text-muted">{tn.role} · {tn.status}</div>
                    </div>
                    <span className="text-[11px] font-mono tracking-wider text-muted">{tn.planCode.toUpperCase()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-5">
          <div className="card p-6">
            <h3 className="kicker mb-3">{lng === 'ru' ? 'ЯЗЫК' : 'TIL'}</h3>
            <p className="mb-4 text-sm text-ink-soft">
              {lng === 'ru' ? 'Интерфейс панели и e-mail.' : "Panel interfeysi va e-pochta."}
            </p>
            <LocaleToggle />
          </div>

          <div className="card p-6">
            <h3 className="kicker mb-3">{lng === 'ru' ? 'ПОДДЕРЖКА' : 'YORDAM'}</h3>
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
                    <div className="text-[12px] text-muted">{lng === 'ru' ? 'Поддержка в Telegram' : "Telegram'da yordam"}</div>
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
                    <div className="text-[12px] text-muted">{lng === 'ru' ? 'Открыть бота' : "Botni ochish"}</div>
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
