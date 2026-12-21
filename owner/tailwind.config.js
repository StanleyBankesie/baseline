/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    fontFamily: {
      sans: [
        "Inter",
        "system-ui",
        "-apple-system",
        "BlinkMacSystemFont",
        '"Segoe UI"',
        "Roboto",
        '"Helvetica Neue"',
        "Arial",
        "sans-serif",
      ],
      mono: [
        "Inter",
        "system-ui",
        "-apple-system",
        "BlinkMacSystemFont",
        '"Segoe UI"',
        "Roboto",
        '"Helvetica Neue"',
        "Arial",
        "sans-serif",
      ],
    },
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0E3646",
          50: "#f0f7fa",
          100: "#e1eff5",
          200: "#c2deeb",
          300: "#94c3db",
          400: "#5fa2c4",
          500: "#3b86a8",
          600: "#296d8f",
          700: "#215876",
          800: "#173d50",
          900: "#0E3646",
          950: "#061a22",
        },
        primary: {
          DEFAULT: "#0E3646",
          light: "#173d50",
          dark: "#061a22",
          50: "#f0f7fa",
        },
        secondary: {
          DEFAULT: "#F9B514",
          light: "#FBCD49",
          dark: "#E59E04",
          50: "#FFFDF2",
        },
        gold: {
          50: "#FFFDF2",
          100: "#fef3c7",
          400: "#FBCD49",
          500: "#FBBE23",
          600: "#E59E04",
          700: "#b88714",
        },
      },
      borderRadius: {
        "apple-lg": "12px",
        "apple-xl": "16px",
        "apple-2xl": "20px",
        "apple-3xl": "24px",
      },
    },
  },
  plugins: [],
};
