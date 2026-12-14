import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // The accent for actions and selections: a forest green. Change it
        // here and every button, chip, tick box and focus ring follows.
        // DEFAULT is dark enough for white text on top (4.7:1).
        brand: {
          DEFAULT: "#1E8449",
          dark: "#166534",
          deep: "#0F4F27",
        },
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
