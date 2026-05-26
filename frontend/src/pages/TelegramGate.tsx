import { useT } from "../lib/i18n";

// Shown when the app is opened in a normal browser on a public URL.
// The panel is only meant to run inside the Telegram Mini App.
export default function TelegramGate() {
  const t = useT();
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-2xl">📱</div>
        <h1 className="text-lg font-semibold tracking-tight">{t("gate.title")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t("gate.subtitle")}</p>
      </div>
    </div>
  );
}
