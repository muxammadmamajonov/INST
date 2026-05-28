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
        },
        success: 'var(--c-success)',
        warn:    'var(--c-warn)',
        danger:  'var(--c-danger)',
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
