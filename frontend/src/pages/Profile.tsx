import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { LANGS, useI18n, useT, type Lang } from "../lib/i18n";
import { Card, Modal, PageHeader } from "../components/ui";
import { Icon, type IconName } from "../components/icons";

interface RowLink { to?: string; onClick?: () => void; label: string; icon: IconName; value?: string }

function SettingsList({ rows }: { rows: RowLink[] }) {
  return (
    <Card className="divide-y divide-black/5 p-0">
      {rows.map((r, i) => {
        const I = Icon[r.icon];
        const inner = (
          <>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-subtle text-ink-soft"><I className="h-[18px] w-[18px]" /></span>
            <span className="flex-1 font-medium">{r.label}</span>
            {r.value && <span className="text-sm text-ink-muted">{r.value}</span>}
            <span className="text-ink-muted">›</span>
          </>
        );
        const cls = "flex items-center gap-3 px-4 py-3.5 text-sm hover:bg-surface-subtle";
        return r.to
          ? <NavLink key={i} to={r.to} className={cls}>{inner}</NavLink>
          : <button key={i} onClick={r.onClick} className={`${cls} w-full text-left`}>{inner}</button>;
      })}
    </Card>
  );
}

export default function Profile() {
  const t = useT();
  const navigate = useNavigate();
  const { principal, logout, activeTenantId } = useAuth();
  const { lang } = useI18n();
  const [langOpen, setLangOpen] = useState(false);
  const impersonating = principal?.type === "platform" && !!activeTenantId;
  const isTenant = principal?.type === "tenant_admin" || impersonating;

  const manage: RowLink[] = isTenant
    ? [
        { to: "/products", label: t("profile.products"), icon: "products" },
        { to: "/broadcasts", label: t("profile.broadcasts"), icon: "broadcasts" },
        { to: "/referral", label: t("refer.title"), icon: "message" },
        { to: "/pricing", label: t("plans.title"), icon: "plans" },
        { to: "/settings", label: t("profile.business"), icon: "settings" },
      ]
    : principal?.type === "platform"
    ? [
        // Single "Plans" entry — admin CRUD for plans. The public /pricing
        // showcase isn't shown here; it belongs to the marketing site.
        { to: "/plans", label: t("profile.plans_manage"), icon: "plans" },
        { to: "/ads", label: t("profile.ads"), icon: "ads" },
        { to: "/promos", label: t("promos.title"), icon: "card" },
        { to: "/referrals", label: t("refadmin.title"), icon: "message" },
        { to: "/users", label: t("plusers.title"), icon: "clients" },
        { to: "/audit", label: t("feat.audit_log"), icon: "settings" },
        { to: "/settings", label: t("profile.system"), icon: "settings" },
      ]
    : [];

  const langLabel = LANGS.find((l) => l.code === lang)?.label ?? "O'zbekcha";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title={t("profile.title")} />

      {/* Profile card — tap to open profile settings */}
      <button onClick={() => navigate("/profile/settings")} className="card flex w-full items-center gap-4 p-5 text-left transition hover:shadow-lg">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-2xl">👤</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-semibold">{principal?.name || "—"}</div>
          <div className="truncate text-sm text-ink-muted">{principal?.role || principal?.type}{principal?.telegram_id ? ` · ID ${principal.telegram_id}` : ""}</div>
        </div>
        <span className="text-ink-muted">›</span>
      </button>

      <div>
        <div className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{t("profile.preferences")}</div>
        <SettingsList rows={[
          { to: "/profile/settings", label: `${t("nav.profile")} ${t("nav.settings").toLowerCase()}`, icon: "account" },
          { onClick: () => setLangOpen(true), label: t("common.language"), icon: "message", value: langLabel },
        ]} />
      </div>

      {manage.length > 0 && (
        <div>
          <div className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{t("profile.manage")}</div>
          <SettingsList rows={manage} />
        </div>
      )}

      <button className="btn-danger w-full" onClick={logout}>{t("common.signout")}</button>

      {langOpen && <LanguageModal onClose={() => setLangOpen(false)} />}
    </div>
  );
}

function LanguageModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { lang, setLang } = useI18n();
  const pick = async (code: Lang) => {
    setLang(code);
    // Mirror the choice into the bot so Telegram replies use the same language.
    // Errors are non-fatal: web side is already updated.
    try {
      const { api } = await import("../lib/api");
      await api.post("/auth/me/language", { language: code });
    } catch {}
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={t("common.language")}>
      <div className="space-y-2">
        {LANGS.map((l) => (
          <button key={l.code} onClick={() => pick(l.code as Lang)}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left transition ${lang === l.code ? "bg-accent/10 text-accent ring-1 ring-accent/30" : "bg-surface-subtle hover:bg-surface"}`}>
            <span className="flex-1 font-medium">{l.label}</span>
            {lang === l.code && <Icon.check className="h-5 w-5" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}
