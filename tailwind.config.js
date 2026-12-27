/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        whatsapp: {
          teal: "#075E54",
          lightTeal: "#128C7E",
          green: "#25D366",
          chatBg: "#ECE5DD",
          chatBgDark: "#0B141A",
          outgoingBubble: "#E7FFDB",
          outgoingBubbleDark: "#005C4B",
          incomingBubble: "#FFFFFF",
          incomingBubbleDark: "#202C33"
        }
      }
    },
  },
  plugins: [],
};
