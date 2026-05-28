import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, getSessionToken, setSessionToken } from '@/lib/api';
import { useSession } from '@/store/session';
import { ensureTelegramSdk, getTelegramWebApp } from '@/lib/telegram';
async function fetchMe() {
    const { data } = await api.get('/auth/me');
    return data;
}
/** Single source of truth for the current user. Drives persona-aware routing. */
export function useMe() {
    const setMe = useSession((s) => s.setMe);
    const hasToken = !!getSessionToken();
    const query = useQuery({
        queryKey: ['me'],
        queryFn: fetchMe,
        enabled: hasToken,
        retry: false,
        staleTime: 60_000,
    });
    useEffect(() => {
        if (query.data)
            setMe(query.data);
        if (query.error)
            setMe(null);
    }, [query.data, query.error, setMe]);
    return query;
}
/** Run once on app mount: if inside Telegram, hand initData to backend → store JWT. */
export async function bootstrapTelegramAutoLogin() {
    await ensureTelegramSdk();
    const wa = getTelegramWebApp();
    if (!wa)
        return false;
    wa.ready();
    if (getSessionToken())
        return true; // already authed
    try {
        const { data } = await api.post('/auth/telegram/webapp', {
            init_data: wa.initData,
        });
        setSessionToken(data.token);
        return true;
    }
    catch (err) {
        console.error('telegram webapp auto-login failed', err);
        return false;
    }
}
