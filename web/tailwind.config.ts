import type { Config } from "tailwindcss";
import forms from "@tailwindcss/forms";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./styles/**/*.{css,scss}",
    "../packages/ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#f5f6fa",
          subtle: "#edf1f7",
          strong: "#d7deeb",
          invert: "#0b1f35",
        },
        border: {
          DEFAULT: "#d5d9e2",
          subtle: "#e3e7ef",
          strong: "#b9c1d3",
        },
        primary: {
          DEFAULT: "#0b61d1",
          emphasis: "#084daa",
          muted: "#e5f0ff",
          foreground: "#ffffff",
        },
        accent: {
          DEFAULT: "#ffb400",
          emphasis: "#e08c00",
          muted: "#fff3d6",
          foreground: "#1f2933",
        },
        success: {
          DEFAULT: "#1f9d55",
          muted: "#dcf6e7",
          foreground: "#0f5132",
        },
        warning: {
          DEFAULT: "#f79009",
          muted: "#fff6e5",
          foreground: "#7a4400",
        },
        danger: {
          DEFAULT: "#d92d20",
          emphasis: "#b42318",
          muted: "#fde3dd",
          foreground: "#7a271a",
        },
        info: {
          DEFAULT: "#0ea5e9",
          muted: "#e0f2ff",
          foreground: "#0b5394",
        },
        text: {
          primary: "#0f1c35",
          secondary: "#344563",
          muted: "#5c6b80",
          disabled: "#93a0b4",
        },
      },
      fontFamily: {
        sans: ["Inter", "'Segoe UI'", "system-ui", "sans-serif"],
        display: ["Manrope", "Inter", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "'Fira Code'", "monospace"],
      },
      borderRadius: {
        xs: "0.25rem",
        sm: "0.5rem",
        md: "0.75rem",
        lg: "1rem",
        xl: "1.5rem",
        full: "9999px",
      },
      boxShadow: {
        xs: "0 1px 2px rgba(15, 28, 53, 0.08)",
        sm: "0 2px 8px rgba(15, 28, 53, 0.08)",
        md: "0 8px 20px rgba(15, 28, 53, 0.12)",
        lg: "0 12px 32px rgba(15, 28, 53, 0.16)",
      },
      spacing: {
        18: "4.5rem",
        22: "5.5rem",
        30: "7.5rem",
      },
      maxWidth: {
        "content-sm": "28rem",
        "content-md": "36rem",
        "content-lg": "48rem",
      },
      transitionDuration: {
        fast: "150ms",
        normal: "200ms",
        slow: "250ms",
      },
    },
  },
  plugins: [forms],
};

export default config;
