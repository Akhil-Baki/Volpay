/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      colors: {
        brand: {
          DEFAULT: "#635BFF",
          hover: "#5145E5",
          light: "#EEF0FF",
        },
        surface: {
          bg: "#F8F9FC",
          card: "#FFFFFF",
          border: "#E8EAF0",
        },
        ink: {
          heading: "#171923",
          secondary: "#737789",
        },
      },
      borderRadius: {
        card: "12px",
        xl2: "14px",
      },
      boxShadow: {
        soft: "0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 12px rgba(16, 24, 40, 0.03)",
        card: "0 1px 3px rgba(16, 24, 40, 0.05), 0 8px 24px rgba(16, 24, 40, 0.04)",
      },
    },
  },
  plugins: [],
};
