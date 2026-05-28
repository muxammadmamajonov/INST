import { cn } from '@/lib/cn';

/**
 * Fullscreen branded loading splash.
 *
 * Shown while RequireAuth is still waiting on `/auth/me` to resolve — replaces
 * the old generic "Yuklanmoqda…" pulse so the user never sees a bare login
 * page flash on the first dashboard hit.
 *
 * The orange ring rotates 360° per ~1.6s; brand colours pulled from
 * `--c-accent` and `--c-ink` so dark-mode swaps still work.
 */
export function LoadingSplash({
  label,
  className,
}: { label?: string; className?: string }) {
  return (
    <main
      className={cn(
        'fixed inset-0 z-[100] grid place-items-center bg-cream',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-6 px-6 text-center">
        <svg
          width={72}
          height={72}
          viewBox="0 0 72 72"
          aria-hidden
          className="muddato-spin"
        >
          {/* faint ring */}
          <circle cx="36" cy="36" r="26" fill="none" stroke="currentColor" strokeWidth="5" opacity="0.12" />
          {/* moving arc */}
          <path
            d="M 36 10 A 26 26 0 1 1 14 50"
            fill="none"
            stroke="var(--c-accent, #e07347)"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* lead dot */}
            <circle cx="14" cy="50" r="5" fill="var(--c-accent, #e07347)" />
        </svg>
        <div>
          <div className="text-[20px] font-semibold tracking-tight text-ink">muddato</div>
          {label && <div className="mt-1 text-[13px] text-ink-soft">{label}</div>}
        </div>
      </div>

      {/* keyframes live with the component so we don't pollute the global stylesheet */}
      <style>{`
        @keyframes muddato_spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
        .muddato-spin { animation: muddato_spin 1.6s linear infinite; transform-origin: 50% 50%; }
        @media (prefers-reduced-motion: reduce) {
          .muddato-spin { animation-duration: 4s; }
        }
      `}</style>
    </main>
  );
}
