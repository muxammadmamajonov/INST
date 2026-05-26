/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: "#0a84ff", // Apple system blue
          600: "#0a84ff",
          700: "#0066d6",
        },
        ink: {
          DEFAULT: "#1c1c1e",
          soft: "#3a3a3c",
          muted: "#8e8e93",
        },
        surface: {
          DEFAULT: "#ffffff",
          subtle: "#f2f2f7", // iOS grouped background
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "Inter",
          "Segoe UI",
          "Roboto",
          "system-ui",
          "sans-serif",
        ],
      },
      borderRadius: { xl2: "1.25rem" },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.04)",
      },
    },
  },
  plugins: [],
};
