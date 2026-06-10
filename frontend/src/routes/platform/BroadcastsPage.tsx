import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Megaphone, Send, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { MobileHeader } from '@/components/mobile/primitives';
import { Button } from '@/components/ui/Button';
import { Field, inputCls } from '@/components/ui/Modal';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { usePlatformBroadcasts, usePlatformSegments, type SegmentRow } from '@/lib/queries';
import { useSendPlatformBroadcast } from '@/lib/mutations';
import { confirmDialog, toast } from '@/lib/feedback';
import { apiErrorMessage } from '@/lib/errors';
import { shortDate } from '@/lib/format';

function segLabel(s: SegmentRow, lng: string): string {
  return lng.startsWith('ru') ? s.label_ru : s.label_uz;
}

/** Platform → segmented HQ broadcasts. Compose a message, pick the audience
 *  segment (clients / demo owners / lapsed trials / …), optionally attach an
 *  image + inline button, and the bot delivers it in each user's locale. */
export default function PlatformBroadcastsPage() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const list = usePlatformBroadcasts();
  const segs = usePlatformSegments();
  const send = useSendPlatformBroadcast();

  const [segment, setSegment] = useState('owners');
  const [title, setTitle] = useState('');
  const [bodyUz, setBodyUz] = useState('');
  const [bodyRu, setBodyRu] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [btnLabel, setBtnLabel] = useState('');
  const [btnUrl, setBtnUrl] = useState('');

  const reach = (segs.data ?? []).find((s) => s.key === segment)?.count ?? 0;
  // (#422) Block Send while segments are errored: composing against a phantom
  // reach of 0 risks a no-op or wrong-segment send to the whole user base.
  const canSend = title.trim() && bodyUz.trim() && !send.isPending && !segs.isError;

  const submit = async () => {
    if (!title.trim() || !bodyUz.trim()) return;
    // (#653) Branded, danger-styled, Esc-cancellable, focus-trapped confirm —
    // replaces the last unstyled native OS confirmation dialog in the app.
    if (!(await confirmDialog({
      message: t('platformBroadcasts.confirm', { count: reach, defaultValue: `Xabar ${reach} foydalanuvchiga yuborilsinmi?` }),
      danger: true,
      confirmLabel: t('platformBroadcasts.send', 'Yuborish'),
    }))) return;
    try {
      await send.mutateAsync({
        title: title.trim(),
        body_uz: bodyUz.trim(),
        body_ru: bodyRu.trim() || undefined,
        media_url: mediaUrl.trim() || undefined,
        button_label: btnLabel.trim() || undefined,
        button_url: btnUrl.trim() || undefined,
        segment,
      });
      toast.success(t('platformBroadcasts.sent', 'Eʼlon yuborildi'));
      setTitle(''); setBodyUz(''); setBodyRu(''); setMediaUrl(''); setBtnLabel(''); setBtnUrl('');
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  };

  const subtitle = t('platformBroadcasts.subtitle', 'Tanlangan auditoriyaga eʼlon');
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
          <Field label={t('platformBroadcasts.audience', 'Auditoriya')}>
            {segs.isError ? (
              /* (#422) An errored segments call previously looked like an empty
                 dropdown with "~0 oluvchi" — surface it and offer a retry. */
              <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-3 py-2 text-[13px] text-danger">
                {t('platformBroadcasts.segmentsError', 'Segmentlar yuklanmadi')}
                <Button variant="outline" size="sm" onClick={() => segs.refetch()}>
                  {t('common.retry', 'Qayta urinish')}
                </Button>
              </div>
            ) : (
              <select className={inputCls} value={segment} onChange={(e) => setSegment(e.target.value)}>
                {(segs.data ?? []).map((s) => (
                  <option key={s.key} value={s.key}>{segLabel(s, lng)} · {s.count}</option>
                ))}
              </select>
            )}
          </Field>

          <Field label={t('platformBroadcasts.titleLabel', 'Sarlavha')}>
            <input className={inputCls} value={title} maxLength={160}
                   onChange={(e) => setTitle(e.target.value)} placeholder="Muddato yangiligi" />
          </Field>
          <Field label={t('platformBroadcasts.bodyLabel', 'Matn (UZ)')}>
            <textarea className={`${inputCls} min-h-[110px]`} value={bodyUz} maxLength={4000}
                      onChange={(e) => setBodyUz(e.target.value)}
                      placeholder={t('platformBroadcasts.bodyPlaceholder', 'Eʼlon matni…') ?? ''} />
          </Field>
          <Field label={t('platformBroadcasts.bodyRuLabel', 'Matn (RU) — ixtiyoriy')} hint={t('platformBroadcasts.bodyRuHint', 'RU foydalanuvchilarga shu matn yuboriladi') ?? undefined}>
            <textarea className={`${inputCls} min-h-[80px]`} value={bodyRu} maxLength={4000}
                      onChange={(e) => setBodyRu(e.target.value)} placeholder="Текст на русском…" />
          </Field>
          <Field label={t('platformBroadcasts.media', 'Rasm havolasi (ixtiyoriy)')}>
            <input className={inputCls} value={mediaUrl} inputMode="url" maxLength={500}
                   onChange={(e) => setMediaUrl(e.target.value)} placeholder="https://…/banner.jpg" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('platformBroadcasts.btnLabel', 'Tugma matni')}>
              <input className={inputCls} value={btnLabel} maxLength={64}
                     onChange={(e) => setBtnLabel(e.target.value)} placeholder={t('platformBroadcasts.btnLabelPh', 'Batafsil') ?? ''} />
            </Field>
            <Field label={t('platformBroadcasts.btnUrl', 'Tugma havolasi')}>
              <input className={inputCls} value={btnUrl} inputMode="url" maxLength={500}
                     onChange={(e) => setBtnUrl(e.target.value)} placeholder="https://…" />
            </Field>
          </div>

          <p className={`inline-flex items-center gap-1.5 text-[12px] ${segs.isError ? 'text-danger' : 'text-muted'}`}>
            <Users size={13} />
            {segs.isError
              ? t('platformBroadcasts.reachError', "Auditoriyani hisoblab bo'lmadi")
              : t('platformBroadcasts.reach', { count: reach, defaultValue: `~${reach} oluvchi` })}
          </p>
          <div>
            <Button variant="primary" size="md" disabled={!canSend} onClick={submit}>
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
        ) : list.isError ? (
          /* (#422) An errored list previously read as "no broadcasts yet",
             masking delivery problems. */
          <div className="p-4"><ErrorCard onRetry={() => list.refetch()} /></div>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t('platformBroadcasts.empty', "Hali eʼlon yoʻq")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{b.title}</div>
                  <div className="text-[12px] text-muted">
                    {b.created_at ? shortDate(b.created_at) : ''} · {b.segment ?? 'owners'} · {b.status}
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
