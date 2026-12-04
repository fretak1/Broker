/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        chalk: '#F3F5F6',
        surface: '#FFFFFF',
        buna: '#3B261B',
        'buna-muted': '#5D473C',
        'edge-subtle': '#D6D9DC',
        'taxi-blue': '#1B46B8',
        'adey-yellow': '#F2A900',
        eucalyptus: '#2A7152',
        chili: '#B5301E',
        primary: '#1B46B8',
        secondary: '#3B261B',
        accent: '#F2A900',
        destructive: '#B5301E',
        background: '#F3F5F6',
        foreground: '#3B261B',
        muted: '#F3F5F6',
        'muted-foreground': '#5D473C',
        border: '#3B261B',
        'input-background': '#FFFFFF',
        dark: {
          background: '#171210',
          surface: '#221B17',
          foreground: '#F3F5F6',
          muted: '#221B17',
          'muted-foreground': '#CFC6C0',
          border: '#6C5548',
        },
      },
      borderRadius: {
        card: '8px',
        chip: '9999px',
        sheet: '20px',
      },
    },
  },
  plugins: [],
};
