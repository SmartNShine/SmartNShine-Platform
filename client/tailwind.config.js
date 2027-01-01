// The one accent colour: warm terracotta. Use it sparingly: links, small icons, selected states, charts.
// Buttons are black (white in dark mode): use bg-action with text-action-fg, set in src/index.css.
const brand = {
  50: "#fdf6f1",
  100: "#fae8dd",
  200: "#f3cfba",
  300: "#eaad8b",
  400: "#de8a5f",
  500: "#bd5730",
  600: "#a94b28",
  700: "#873b20",
  800: "#6b311d",
  900: "#4e2517",
  950: "#2d140c",
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class", // Enable class-based dark mode
  theme: {
    extend: {
      colors: {
        brand,
        primary: brand,
        action: {
          DEFAULT: "var(--action)",
          hover: "var(--action-hover)",
          fg: "var(--action-fg)",
        },
        accent: {
          purple: "#8B5CF6",
          blue: "#3B82F6",
          cyan: "#06B6D4",
        },
        gray: {
          50: "#F9FAFB",
          100: "#F3F4F6",
          200: "#E5E7EB",
          300: "#D1D5DB",
          400: "#9CA3AF",
          500: "#6B7280",
          600: "#4B5563",
          700: "#374151",
          800: "#1F2937",
          900: "#111827",
          950: "#030712",
        },
      },
      fontFamily: {
        scoutie: ['"Scoutie Sans"', '"Scoutie Fallback"', "sans-serif"],
        sans: [
          '"Scoutie Sans"',
          '"Scoutie Fallback"',
          "Plus Jakarta Sans",
          "Inter var",
          "Inter",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        outfit: ["Outfit", "sans-serif"],
        display: ['"Scoutie Sans"', '"Scoutie Fallback"', "Outfit", "Plus Jakarta Sans", "Inter var", "Inter", "sans-serif"],
        space: ["Space Grotesk", "sans-serif"],
        resume: ["Arial", "Helvetica", "sans-serif"],
      },
      fontSize: {
        "display-2xl": [
          "4.5rem",
          {lineHeight: "1.1", letterSpacing: "-0.02em"},
        ],
        "display-xl": [
          "3.75rem",
          {lineHeight: "1.1", letterSpacing: "-0.02em"},
        ],
        "display-lg": ["3rem", {lineHeight: "1.2", letterSpacing: "-0.02em"}],
      },
      animation: {
        "fade-in": "fadeIn 0.5s ease-in-out",
        "slide-up": "slideUp 0.5s ease-out",
        "slide-down": "slideDown 0.5s ease-out",
        "scale-in": "scaleIn 0.3s ease-out",
        "sale-sheen": "saleSheen 7s ease-in-out infinite",
        "sale-twinkle": "saleTwinkle 3s ease-in-out infinite",
        "marquee": "marquee 40s linear infinite",
        "glidetop": "glidetop 35s linear infinite",
        "glidebottom": "glidebottom 38s linear infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": {opacity: "0"},
          "100%": {opacity: "1"},
        },
        slideUp: {
          "0%": {transform: "translateY(20px)", opacity: "0"},
          "100%": {transform: "translateY(0)", opacity: "1"},
        },
        slideDown: {
          "0%": {transform: "translateY(-20px)", opacity: "0"},
          "100%": {transform: "translateY(0)", opacity: "1"},
        },
        scaleIn: {
          "0%": {transform: "scale(0.95)", opacity: "0"},
          "100%": {transform: "scale(1)", opacity: "1"},
        },
        saleSheen: {
          "0%, 55%": {transform: "translateX(-100%) skewX(-20deg)"},
          "100%": {transform: "translateX(500%) skewX(-20deg)"},
        },
        saleTwinkle: {
          "0%, 100%": {opacity: "0.15", transform: "scale(0.7)"},
          "50%": {opacity: "1", transform: "scale(1.4)"},
        },
        marquee: {
          "0%": { transform: "translateX(0%)" },
          "100%": { transform: "translateX(-50%)" },
        },
        glidetop: {
          "0%": { transform: "translateY(0%)" },
          "100%": { transform: "translateY(-50%)" },
        },
        glidebottom: {
          "0%": { transform: "translateY(-50%)" },
          "100%": { transform: "translateY(0%)" },
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-linear": "linear-gradient(180deg, var(--tw-gradient-stops))",
        "mesh-gradient":
          "radial-gradient(at 27% 37%, hsla(215, 98%, 61%, 0.15) 0px, transparent 0%), radial-gradient(at 97% 21%, hsla(125, 98%, 72%, 0.1) 0px, transparent 50%), radial-gradient(at 52% 99%, hsla(354, 98%, 61%, 0.1) 0px, transparent 50%), radial-gradient(at 10% 29%, hsla(256, 96%, 67%, 0.15) 0px, transparent 50%), radial-gradient(at 97% 96%, hsla(38, 60%, 74%, 0.1) 0px, transparent 50%), radial-gradient(at 33% 50%, hsla(222, 67%, 73%, 0.1) 0px, transparent 50%), radial-gradient(at 79% 53%, hsla(343, 68%, 79%, 0.1) 0px, transparent 50%)",
      },
    },
  },
  plugins: [],
};
