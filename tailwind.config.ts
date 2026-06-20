import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        void: "#050607",
        graphite: "#0b0f10",
        panel: "#101516",
        line: "rgba(230, 241, 238, 0.12)",
        mist: "#e7efea",
        muted: "#7d8a86",
        cyan: "#33f5ff",
        bio: "#72ff6a",
        amber: "#f0c060"
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "Inter", "ui-sans-serif", "system-ui"]
      },
      boxShadow: {
        glow: "0 0 32px rgba(51, 245, 255, 0.18)"
      }
    }
  },
  plugins: []
};

export default config;
