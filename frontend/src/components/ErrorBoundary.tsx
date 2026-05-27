/**
 * Crash isolation for the React tree.
 *
 *   <ErrorBoundary>           — top of the app, catches truly anything that
 *                               escapes the route boundaries below. Last line
 *                               of defense; replaces white-screen with a
 *                               clear retry screen.
 *
 *   <RouteErrorBoundary>      — wraps every routed page. When one page throws,
 *                               only that page shows the fallback — the shell,
 *                               nav, and other tabs keep working. Navigating
 *                               away (or clicking "Try again") clears the error.
 *
 * Caught errors are POSTed to /api/v1/internal/client-errors so they show up
 * on the superadmin dashboard. Failure of the report itself is swallowed —
 * we never let the reporter cause a second crash.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Mark, Lockup } from "./Logo";

interface State {
  error: Error | null;
}

interface BaseProps {
  children: ReactNode;
}

// Build context for the report. Best-effort — no PII beyond what the user
// already submits in normal requests (path, principal type, language).
function buildContext() {
  let principal: string | undefined;
  let lang: string | undefined;
  try {
    const auth = JSON.parse(localStorage.getItem("isaas-auth") ?? "{}");
    principal = auth?.state?.principal?.type;
  } catch {}
  try {
    const stored = JSON.parse(localStorage.getItem("isaas-lang") ?? "{}");
    lang = stored?.state?.lang;
  } catch {}
  return {
    path: typeof location !== "undefined" ? location.pathname + location.search : "",
    principal,
    lang,
    ua: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
    ts: new Date().toISOString(),
  };
}

async function reportError(error: Error, info: ErrorInfo, scope: "app" | "route") {
  try {
    // Lazy-import so a broken module graph doesn't take down the boundary.
    const { api } = await import("../lib/api");
    await api.post("/internal/client-errors", {
      scope,
      message: error.message,
      stack: error.stack?.slice(0, 4000),
      component_stack: info.componentStack?.slice(0, 4000),
      ...buildContext(),
    });
  } catch {
    // Network or 4xx — don't crash the crash handler.
  }
}

/* ===== Top-level boundary ===== */
export class ErrorBoundary extends Component<BaseProps, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void reportError(error, info, "app");
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        className="relative flex min-h-screen flex-col items-center justify-center p-6"
        style={{ background: "var(--bg)" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-16 opacity-[0.05]">
          <Mark size={360} color="var(--primary)" track="var(--ink-300)" />
        </div>
        <div className="relative w-full max-w-md text-center">
          <div className="mb-6 flex justify-center">
            <Lockup size={22} />
          </div>
          <div
            className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl text-2xl"
            style={{ background: "var(--primary-soft)" }}
          >
            ⚠
          </div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-tight">
            Kechirasiz, kutilmagan xato yuz berdi
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-500">
            Sahifani yangilang yoki bosh sahifaga qayting. Xato avtomatik
            ravishda Muddato jamoasiga yuborildi.
          </p>
          <div className="mt-7 flex flex-col gap-2.5">
            <button
              onClick={() => {
                this.reset();
                window.location.assign("/");
              }}
              className="block rounded-xl px-4 py-3.5 text-[14px] font-semibold text-white"
              style={{ background: "var(--ink-900)" }}
            >
              Bosh sahifa →
            </button>
            <button
              onClick={() => window.location.reload()}
              className="block rounded-xl px-4 py-3.5 text-[13.5px] font-semibold text-ink-700 ring-1 ring-black/[0.06] hover:bg-surface-subtle"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      </div>
    );
  }
}

/* ===== Per-route boundary (inline; preserves shell) ===== */
interface RouteState extends State {
  resetKey: number;
}

export class RouteErrorBoundary extends Component<BaseProps, RouteState> {
  state: RouteState = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<RouteState> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void reportError(error, info, "route");
  }

  reset = () => this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));

  render() {
    if (!this.state.error) {
      // The resetKey forces React to remount children after a recovery — so a
      // page that threw during render gets a fresh component instance, not the
      // same one that just failed.
      return <div key={this.state.resetKey}>{this.props.children}</div>;
    }
    return (
      <div className="card mx-auto my-6 max-w-md p-6 text-center">
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-xl"
          style={{ background: "var(--primary-soft)" }}
        >
          ⚠
        </div>
        <div className="text-[16px] font-semibold tracking-tight">
          Bu sahifani yuklab bo'lmadi
        </div>
        <div className="mt-1.5 text-[13px] text-ink-500">
          Boshqa sahifaga o'ting yoki qayta urinib ko'ring. Xato yuborildi.
        </div>
        <button
          onClick={this.reset}
          className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold text-white"
          style={{ background: "var(--ink-900)" }}
        >
          Qayta urinish
        </button>
      </div>
    );
  }
}
