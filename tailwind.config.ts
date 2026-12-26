import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "media",
  content: ["./src/**/*.{ts,tsx}", "./public/*.html"],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
