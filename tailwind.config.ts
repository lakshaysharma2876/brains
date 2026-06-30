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
        void: "rgb(var(--color-void) / <alpha-value>)",
        graphite: "rgb(var(--color-graphite) / <alpha-value>)",
        panel: "rgb(var(--color-panel) / <alpha-value>)",
        line: "var(--color-line)",
        mist: "rgb(var(--color-mist) / <alpha-value>)",
        muted: "rgb(var(--color-muted) / <alpha-value>)",
        cyan: "rgb(var(--color-cyan) / <alpha-value>)",
        bio: "rgb(var(--color-bio) / <alpha-value>)",
        amber: "rgb(var(--color-amber) / <alpha-value>)"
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
