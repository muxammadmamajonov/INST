import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle, Building2, CheckCircle2, Headphones, Loader2, Mail, MapPin,
  Megaphone, Phone, Send,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Button } from '@/components/ui/Button';
import { PublicShell } from '@/components/marketing/PublicLayout';
import { SmartContact, isValidEmail, isValidPhone } from '@/components/ui/SmartContact';
import { api } from '@/lib/api';
import { CHANNEL_USERNAME, SUPPORT_USERNAME } from '@/lib/telegram';

// Office coordinates (Sharof Rashidov 93A, Yunusobod, Tashkent)
const OFFICE_LAT = 41.329990;
const OFFICE_LNG = 69.276130;

export default function ContactPage() {
  const { locale } = useParams<{ locale?: string }>();
  const lng = (locale ?? 'uz') as 'uz' | 'ru';
  const t = COPY[lng];

  return (
    <PublicShell>
      <section className="border-b border-line py-16">
        <Container>
          <div className="kicker text-accent">{t.kicker}</div>
          <h1 className="mt-2 text-[40px] sm:text-[56px] font-semibold tracking-tight leading-[1.05]">{t.title}</h1>
          <p className="mt-4 max-w-2xl text-ink-soft text-[17px]">{t.sub}</p>
        </Container>
      </section>

      <section className="py-12">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1.4fr_1fr]">
          <ContactForm lng={lng} />
          <ContactDetails lng={lng} />
        </Container>
      </section>
    </PublicShell>
  );
}

function ContactForm({ lng }: { lng: 'uz' | 'ru' }) {
  const t = COPY[lng];
  const [title, setTitle] = useState('');
  const [contact, setContact] = useState('');
  const [contactValid, setContactValid] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const isPhone = isValidPhone(contact);
    const isEmail = isValidEmail(contact);
    if (!isPhone && !isEmail) { setErr(t.errContact); setStatus('error'); return; }
    setBusy(true); setErr(null);
    try {
      await api.post('/contact/submit', {
        title, contact,
        contact_kind: isPhone ? 'phone' : 'email',
        message, locale: lng,
      });
      setStatus('ok');
      setTitle(''); setContact(''); setMessage('');
    } catch (e2) {
      const ex = e2 as { response?: { data?: { detail?: string } }; message?: string };
      setErr(ex.response?.data?.detail ?? ex.message ?? t.errSend);
      setStatus('error');
    } finally { setBusy(false); }
  };

  if (status === 'ok') {
    return (
      <div className="card flex flex-col items-center gap-3 p-10 text-center">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-[color:var(--c-success-soft)] text-success">
          <CheckCircle2 size={28} />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">{t.thanksTitle}</h2>
        <p className="max-w-md text-sm text-ink-soft">{t.thanksBody}</p>
        <button onClick={() => setStatus('idle')} className="mt-3 text-sm text-accent hover:underline">
          {t.sendAgain}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card flex flex-col gap-5 p-6 sm:p-8">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>{t.fields.title} <span className="text-accent">*</span></span>
        <input
          required minLength={2} maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="h-11 w-full rounded-xl border border-line bg-cream px-3 text-base placeholder:text-muted focus:border-ink/30 focus:outline-none focus:bg-white"
          placeholder={t.fields.titlePlaceholder}
        />
      </label>

      <SmartContact
        required
        label={t.fields.contact}
        value={contact}
        onChange={setContact}
        onMetaChange={(m) => setContactValid(m.valid)}
      />

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>{t.fields.message}</span>
        <textarea
          rows={5}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-xl border border-line bg-cream px-3 py-2.5 text-base placeholder:text-muted focus:border-ink/30 focus:outline-none focus:bg-white resize-y"
          placeholder={t.fields.messagePlaceholder}
        />
      </label>

      {status === 'error' && err && (
        <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-[color:var(--c-danger-soft)] px-4 py-3 text-sm text-danger">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{err}</span>
        </div>
      )}

      <Button type="submit" variant="primary" size="lg" disabled={busy || !title || !contactValid}>
        {busy
          ? (<><Loader2 size={18} className="animate-spin" /> {t.sending}</>)
          : (<><Send size={18} /> {t.submit}</>)}
      </Button>
      <p className="text-[12px] text-muted">{t.disclaimer}</p>
    </form>
  );
}

function ContactDetails({ lng }: { lng: 'uz' | 'ru' }) {
  const t = COPY[lng];
  return (
    <aside className="flex flex-col gap-5">
      <div className="card p-6">
        <h3 className="text-base font-semibold">{t.directLinks}</h3>
        <ul className="mt-4 space-y-3 text-sm">
          <li>
            <a
              href={`https://t.me/${CHANNEL_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-line bg-cream px-3 py-3 hover:border-ink/20"
            >
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-[color:var(--c-accent-soft)] text-accent">
                <Megaphone size={16} />
              </span>
              <span className="flex-1">
                <div className="font-medium">@{CHANNEL_USERNAME}</div>
                <div className="text-[12px] text-muted">{t.channelDesc}</div>
              </span>
            </a>
          </li>
          <li>
            <a
              href={`https://t.me/${SUPPORT_USERNAME}`}
              target="_blank" rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-line bg-cream px-3 py-3 hover:border-ink/20"
            >
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-[color:var(--c-success-soft)] text-success">
                <Headphones size={16} />
              </span>
              <span className="flex-1">
                <div className="font-medium">@{SUPPORT_USERNAME}</div>
                <div className="text-[12px] text-muted">{t.supportDesc}</div>
              </span>
            </a>
          </li>
          <li className="flex items-center gap-3 rounded-xl border border-line bg-cream px-3 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-ink/5 text-ink-soft"><Phone size={16} /></span>
            <span className="flex-1">
              <div className="font-medium">+998 78 100 00 00</div>
              <div className="text-[12px] text-muted">{t.phoneDesc}</div>
            </span>
          </li>
          <li className="flex items-center gap-3 rounded-xl border border-line bg-cream px-3 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-ink/5 text-ink-soft"><Mail size={16} /></span>
            <span className="flex-1">
              <div className="font-medium">hello@muddato.uz</div>
              <div className="text-[12px] text-muted">{t.emailDesc}</div>
            </span>
          </li>
        </ul>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="px-6 py-5 border-b border-line">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Building2 size={16} className="text-accent" />
            {t.officeTitle}
          </h3>
          <p className="mt-1 text-sm text-ink-soft">
            <MapPin size={14} className="inline -mt-0.5 mr-1" />
            Sharof Rashidov 93A · Yunusobod · Toshkent
          </p>
        </div>
        <a
          href={`https://yandex.uz/maps/?ll=${OFFICE_LNG}%2C${OFFICE_LAT}&z=17&pt=${OFFICE_LNG}%2C${OFFICE_LAT}`}
          target="_blank" rel="noreferrer"
          className="block aspect-[16/10] relative bg-cream"
          aria-label={t.openInYandex}
        >
          <iframe
            title="Muddato office on Yandex Maps"
            className="absolute inset-0 h-full w-full border-0 pointer-events-none"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            src={`https://yandex.uz/map-widget/v1/?ll=${OFFICE_LNG}%2C${OFFICE_LAT}&z=17&mode=search&text=${OFFICE_LAT}%2C${OFFICE_LNG}&pt=${OFFICE_LNG}%2C${OFFICE_LAT},pm2rdm`}
          />
        </a>
      </div>
    </aside>
  );
}

const COPY = {
  uz: {
    kicker: "BOG'LANISH",
    title: "Yozing — biz tezda javob beramiz.",
    sub: "Savol, demo so'rovi yoki sherikchilik takliflari uchun shu formani to'ldiring. Yoki bevosita Telegram'da yozing.",
    fields: {
      title: 'Sarlavha',
      titlePlaceholder: 'Masalan: Pro tarif haqida savol',
      contact: 'Telefon yoki e-pochta',
      message: "Xabar (ixtiyoriy)",
      messagePlaceholder: 'Qisqacha tushuntiring…',
    },
    submit: 'Yuborish',
    sending: 'Yuborilmoqda…',
    sendAgain: 'Yana yuborish',
    disclaimer: "Yuborilgan ma'lumotlar @muddato kanalining maxsus xonasiga boradi.",
    thanksTitle: "Rahmat! Xabaringizni oldik.",
    thanksBody: "Tez orada @MuddatoSupport orqali bog'lanamiz.",
    errContact: "+998 bilan to'g'ri raqam yoki to'liq e-pochta kiriting.",
    errSend: "Yuborib bo'lmadi, qaytadan urinib ko'ring.",
    directLinks: "To'g'ridan-to'g'ri Telegram'da",
    channelDesc: 'Rasmiy yangiliklar kanali',
    supportDesc: "Texnik yordam · ish kunlari 9:00–21:00",
    phoneDesc: 'Sotuvga (Toshkent vaqti bilan 9–21)',
    emailDesc: 'Umumiy savollar uchun',
    officeTitle: 'Ofis',
    openInYandex: "Yandex Maps'da ochish",
  },
  ru: {
    kicker: 'КОНТАКТЫ',
    title: 'Напишите — мы быстро ответим.',
    sub: 'Заполните форму для вопросов, демо или партнёрства. Или напишите в Telegram напрямую.',
    fields: {
      title: 'Тема',
      titlePlaceholder: 'Например: вопрос про тариф Pro',
      contact: 'Телефон или e-mail',
      message: 'Сообщение (необязательно)',
      messagePlaceholder: 'Опишите кратко…',
    },
    submit: 'Отправить',
    sending: 'Отправляем…',
    sendAgain: 'Отправить ещё',
    disclaimer: 'Сообщения попадают в служебный канал @muddato.',
    thanksTitle: 'Спасибо! Сообщение получили.',
    thanksBody: 'Скоро свяжемся через @MuddatoSupport.',
    errContact: 'Введите корректный +998 номер или полный e-mail.',
    errSend: 'Не удалось отправить, попробуйте ещё.',
    directLinks: 'Напрямую в Telegram',
    channelDesc: 'Официальный канал новостей',
    supportDesc: 'Техподдержка, будни 9:00–21:00',
    phoneDesc: 'Отдел продаж (Tashkent, 9–21)',
    emailDesc: 'Общие вопросы',
    officeTitle: 'Офис',
    openInYandex: 'Открыть на Яндекс Картах',
  },
} as const;
