import {nextui} from '@nextui-org/theme';
import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./component/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./icon/**/*.{js,ts,jsx,tsx,mdx}",
    "./node_modules/@nextui-org/theme/dist/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        "new-primary": "#1d4ed8",
        "new-primary-50": "#eff6ff",
        "new-primary-100": "#dbeafe",
        "new-primary-200": "#bfdbfe",
        "new-primary-300": "#93c5fd",
        "new-primary-400": "#60a5fa",
        "new-primary-500": "#3b82f6",
        "new-primary-700": "#153aa3",
        "new-secondary": "#166534",
        "new-secondary-50": "#f0fdf4",
        "new-secondary-100": "#dcfce7",
        "new-secondary-450": "#16a34a",
        "new-secondary-600": "#15803d",
        "new-secondary-700": "#0f4725",
        "new-tertiary-100": "#fee2e2",
        "new-tertiary-500": "#ef4444",
        "new-tertiary": "#b91c1c",
        "new-tertiary-700": "#8f1616",
        "new-quaternary-50": "#fff7ed",
        "new-quaternary-100": "#ffedd5",
        "new-quaternary-200": "#fed7aa",
        "new-quaternary-500": "#f97316",
        "new-quaternary": "#c2410c",
        "new-quaternary-700": "#9a3412",
      },
      keyframes: {
        "credit-pop": {
          "0%": { opacity: "0", transform: "scale(0.6)" },
          "60%": { opacity: "1", transform: "scale(1.08)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "credit-rise": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "credit-pop": "credit-pop 450ms cubic-bezier(0.34, 1.56, 0.64, 1) both",
        "credit-rise": "credit-rise 320ms ease-out both",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
    },
  },
  darkMode: "class",
  plugins: [nextui()],
};
export default config;
