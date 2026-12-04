/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#101116",
        sidebar: "#151720",
        card: "#1A1D27",
        surface: "#202431",
        line: "#262A38",
        brand: {
          primary: "#5865F2",
          cyan: "#27D7C5",
          purple: "#9B78F5",
          pink: "#EC5A9D",
        },
        ink: {
          primary: "#F5F6FA",
          secondary: "#969BAA",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
