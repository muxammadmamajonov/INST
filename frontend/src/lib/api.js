/** Axios client preconfigured for the Muddato backend. */
import axios from 'axios';
const BASE = import.meta.env.VITE_API_BASE ?? '/api';
export const api = axios.create({
    baseURL: BASE,
    withCredentials: true,
    timeout: 20_000,
});
/** Attach the session JWT — kept in localStorage for simplicity (httpOnly cookie is set by backend too). */
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('muddato.session');
    if (token) {
        config.headers.set?.('Authorization', `Bearer ${token}`);
    }
    return config;
});
api.interceptors.response.use((r) => r, (err) => {
    if (err.response?.status === 401) {
        localStorage.removeItem('muddato.session');
        if (!location.pathname.startsWith('/auth')) {
            location.assign('/auth/login');
        }
    }
    return Promise.reject(err);
});
export function setSessionToken(token) {
    if (token)
        localStorage.setItem('muddato.session', token);
    else
        localStorage.removeItem('muddato.session');
}
export function getSessionToken() {
    return localStorage.getItem('muddato.session');
}
