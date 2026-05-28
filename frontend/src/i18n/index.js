import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import uz from './locales/uz.json';
import ru from './locales/ru.json';
export const SUPPORTED_LOCALES = ['uz', 'ru'];
i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
    resources: {
        uz: { translation: uz },
        ru: { translation: ru },
    },
    fallbackLng: 'uz',
    supportedLngs: SUPPORTED_LOCALES,
    interpolation: { escapeValue: false },
    detection: {
        order: ['path', 'localStorage', 'navigator'],
        lookupFromPathIndex: 0,
        caches: ['localStorage'],
    },
});
export default i18n;
