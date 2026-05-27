/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Brand primary — warm coral (was iOS system blue)
        accent: {
          DEFAULT: "var(--primary)",
          600: "var(--primary)",
          700: "var(--primary-dark)",
          soft: "var(--primary-soft)",
          light: "var(--primary-light)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          dark: "var(--primary-dark)",
          light: "var(--primary-light)",
          soft: "var(--primary-soft)",
        },
        // Ink — deep blue-leaning charcoal scale
        ink: {
          DEFAULT: "var(--ink-900)",
          900: "var(--ink-900)",
          700: "var(--ink-700)",
          500: "var(--ink-500)",
          300: "var(--ink-300)",
          soft: "var(--ink-700)",
          muted: "var(--ink-500)",
        },
        // Surfaces — warm off-white
        surface: {
          DEFAULT: "#ffffff",
          subtle: "var(--bg-soft)",
          warm: "var(--bg)",
        },
        success: "var(--success)",
        warn: "var(--warn)",
        danger: "var(--danger)",
      },
      fontFamily: {
        sans: [
          '"Inter Tight"',
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "monospace",
        ],
      },
      letterSpacing: {
        tightest: "-0.045em",
        tighter: "-0.03em",
      },
      borderRadius: { xl2: "1.25rem" },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.04)",
        soft: "0 10px 30px -10px rgba(20,20,40,0.18)",
        deep: "0 30px 80px -30px rgba(20,20,40,0.35), 0 0 0 1px rgba(0,0,0,0.06)",
      },
    },
  },
  plugins: [],
};
