import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Megaphone, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { usePlatformBroadcasts } from '@/lib/queries';
import { useSendPlatformBroadcast } from '@/lib/mutations';
import { toast } from '@/lib/feedback';
import { apiErrorMessage } from '@/lib/errors';
import { shortDate } from '@/lib/format';

/** Platform → all-tenant-owners announcements (#203). The owner composes a
 *  message; it's delivered to every active tenant owner's Telegram by the bot. */
export default function PlatformBroadcastsPage() {
  const { t } = useTranslation();
  const list = usePlatformBroadcasts();
  const send = useSendPlatformBroadcast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const submit = async () => {
    if (!title.trim() || !body.trim()) return;
    try {
      await send.mutateAsync({ title: title.trim(), body_uz: body.trim() });
      toast.success(t('platformBroadcasts.sent', 'Eʼlon yuborildi'));
      setTitle(''); setBody('');
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  };

  const subtitle = t('platformBroadcasts.subtitle', "Barcha faol doʻkon egalariga eʼlon");
  const items = list.data?.items ?? [];

  return (
    <>
      <div className="hidden md:block">
        <PageHeader kicker="PLATFORM · BROADCASTS" title={t('nav.broadcasts', 'Eʼlonlar')} subtitle={subtitle} />
      </div>
      <div className="md:hidden">
        <MobileHeader title={t('nav.broadcasts', 'Eʼlonlar')} subtitle={subtitle} />
      </div>

      {/* Compose */}
      <section className="card mb-5 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Megaphone size={16} className="text-accent" /> {t('platformBroadcasts.composeTitle', 'Yangi eʼlon')}
        </div>
        <div className="grid gap-3">
          <Field label={t('platformBroadcasts.titleLabel', 'Sarlavha')}>
            <input className={inputCls} value={title} maxLength={160}
                   onChange={(e) => setTitle(e.target.value)} placeholder="Muddato yangiligi" />
          </Field>
          <Field label={t('platformBroadcasts.bodyLabel', 'Matn')}>
            <textarea className={`${inputCls} min-h-[120px]`} value={body} maxLength={4000}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder={t('platformBroadcasts.bodyPlaceholder', 'Eʼlon matni…') ?? ''} />
          </Field>
          <p className="text-[12px] text-muted">
            {t('platformBroadcasts.hint', "Xabar barcha faol doʻkon egalarining Telegramiga yuboriladi.")}
          </p>
          <div>
            <Button variant="primary" size="md" disabled={send.isPending || !title.trim() || !body.trim()} onClick={submit}>
              {send.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {t('platformBroadcasts.send', 'Yuborish')}
            </Button>
          </div>
        </div>
      </section>

      {/* Recent */}
      <section className="card overflow-hidden p-0">
        <div className="border-b border-line px-5 py-3 text-sm font-semibold">
          {t('platformBroadcasts.recent', "Soʻnggi eʼlonlar")}
        </div>
        {list.isLoading ? (
          <div className="grid place-items-center p-8"><Loader2 className="animate-spin text-accent" /></div>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t('platformBroadcasts.empty', "Hali eʼlon yoʻq")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{b.title}</div>
                  <div className="text-[12px] text-muted">
                    {b.created_at ? shortDate(b.created_at) : ''} · {b.status}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[12px] tabular-nums">
                  <span className="font-medium text-success">{b.sent_count}</span>
                  <span className="text-muted"> / </span>
                  <span className="text-danger">{b.failed_count}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
