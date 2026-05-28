import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Logo } from '@/components/layout/Logo';
import { api, setSessionToken } from '@/lib/api';
/** Parse the URL fragment that oauth.telegram.org appends after a successful
 *  authorisation. Telegram delivers it as either
 *  ``#tgAuthResult=BASE64_JSON`` or as regular query params.
 */
function readAuthResult() {
    // 1) Hash fragment: tgAuthResult=BASE64
    const hash = location.hash.replace(/^#/, '');
    for (const part of hash.split('&')) {
        const [k, v] = part.split('=');
        if (k === 'tgAuthResult' && v) {
            try {
                const padded = v.replace(/-/g, '+').replace(/_/g, '/');
                const json = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
                return JSON.parse(json);
            }
            catch (e) {
                console.error('failed to decode tgAuthResult', e);
                return null;
            }
        }
    }
    // 2) Query params: id=...&first_name=... — older flow
    const qs = new URLSearchParams(location.search);
    if (qs.get('id') && qs.get('hash')) {
        const out = {};
        qs.forEach((val, key) => { out[key] = val; });
        return {
            id: Number(out.id),
            first_name: out.first_name,
            last_name: out.last_name,
            username: out.username,
            photo_url: out.photo_url,
            auth_date: Number(out.auth_date),
            hash: out.hash,
        };
    }
    return null;
}
export default function TelegramCallbackPage() {
    const nav = useNavigate();
    const [params] = useSearchParams();
    const [status, setStatus] = useState('pending');
    const [detail, setDetail] = useState(null);
    useEffect(() => {
        (async () => {
            const auth = readAuthResult();
            if (!auth) {
                setStatus('error');
                setDetail("Telegram'dan javob kelmadi. Iltimos, qaytadan urinib ko'ring.");
                return;
            }
            try {
                const { data } = await api.post('/auth/telegram/oauth', auth);
                setSessionToken(data.token);
                setStatus('ok');
                const next = params.get('next') ?? '/app';
                nav(next, { replace: true });
            }
            catch (err) {
                const e = err;
                const msg = e.response?.data?.detail ?? e.message ?? 'unknown';
                console.error('telegram/oauth failed', e);
                setStatus('error');
                setDetail(msg);
            }
        })();
    }, [nav, params]);
    return (_jsx("main", { className: "grid min-h-screen place-items-center bg-cream px-6", children: _jsxs("div", { className: "card w-full max-w-md p-8 text-center", children: [_jsx(Logo, { className: "mx-auto mb-6" }), status === 'pending' && (_jsxs(_Fragment, { children: [_jsx(Loader2, { size: 28, className: "mx-auto animate-spin text-accent" }), _jsx("h1", { className: "mt-4 text-xl font-semibold", children: "Kirilmoqda\u2026" }), _jsx("p", { className: "mt-2 text-sm text-ink-soft", children: "Telegram'dan ma'lumotlar tekshirilmoqda." })] })), status === 'ok' && (_jsxs(_Fragment, { children: [_jsx(CheckCircle2, { size: 32, className: "mx-auto text-success" }), _jsx("h1", { className: "mt-4 text-xl font-semibold", children: "Xush kelibsiz!" }), _jsx("p", { className: "mt-2 text-sm text-ink-soft", children: "Panelingizga yo'naltirilmoqda\u2026" })] })), status === 'error' && (_jsxs(_Fragment, { children: [_jsx(AlertCircle, { size: 32, className: "mx-auto text-danger" }), _jsx("h1", { className: "mt-4 text-xl font-semibold", children: "Kirib bo'lmadi" }), _jsx("p", { className: "mt-2 text-sm text-ink-soft", children: detail }), _jsx("button", { onClick: () => nav('/auth/login', { replace: true }), className: "mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-ink px-5 text-sm font-medium text-white hover:brightness-110", children: "Qaytadan urinish" })] }))] }) }));
}
