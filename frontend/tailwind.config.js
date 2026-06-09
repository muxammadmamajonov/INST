/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Tight"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // The design uses oklch tokens — we keep them as CSS vars in globals.css
        // and expose semantic aliases here.
        ink:        'var(--c-ink)',
        'ink-soft': 'var(--c-ink-soft)',
        muted:      'var(--c-muted)',
        cream:      'var(--c-cream)',
        surface:    'var(--c-surface)',
        line:       'var(--c-line)',
        accent: {
          DEFAULT: 'var(--c-accent)',
          soft:    'var(--c-accent-soft)',
          ink:     'var(--c-accent-ink)',
          strong:  'var(--c-accent-strong)',
          fill:    'var(--c-accent-fill)',
        },
        // (#629) Each semantic family exposes DEFAULT + soft + strong so callers
        // can write text-success-strong / bg-info-soft instead of inline var().
        success: { DEFAULT: 'var(--c-success)', soft: 'var(--c-success-soft)', strong: 'var(--c-success-strong)' },
        warn:    { DEFAULT: 'var(--c-warn)',    soft: 'var(--c-warn-soft)',    strong: 'var(--c-warn-strong)' },
        danger:  { DEFAULT: 'var(--c-danger)',  soft: 'var(--c-danger-soft)',  strong: 'var(--c-danger-strong)' },
        info:    { DEFAULT: 'var(--c-info)',    soft: 'var(--c-info-soft)',    strong: 'var(--c-info-strong)' },
      },
      borderRadius: {
        // Subtly rounded — the design uses small radii on cards/buttons.
        card: '14px',
        pill: '999px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 22, 28, 0.04), 0 1px 6px rgba(20, 22, 28, 0.04)',
        pop: '0 6px 24px rgba(20, 22, 28, 0.10)',
      },
      letterSpacing: {
        kicker: '0.14em',
      },
      maxWidth: {
        content: '1480px',
      },
    },
  },
  plugins: [],
};
