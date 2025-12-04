/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          purple: '#9333EA', // Purple-600
          pink: '#EC4899',   // Pink-500
          lightPurple: '#A855F7', // Purple-500
          lightPink: '#F472B6', // Pink-400
          darkPurple: '#7C3AED', // Purple-700
        },
        gradient: {
          start: '#9333EA', // Purple
          end: '#EC4899',   // Pink
        },
      },
    },
  },
  plugins: [],
}

