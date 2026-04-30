import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#06060b",
        mist: "#e4ebf7",
        accent: "#38bdf8",
        accentWarm: "#fbbf24",
        market: "#f59e0b",
        positive: "#22c55e",
        negative: "#ef4444",
        danger: "#fb7185",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "sans-serif"],
        display: ["Space Grotesk", "sans-serif"],
      },
      boxShadow: {
        panel: "0 24px 90px rgba(0, 0, 0, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
