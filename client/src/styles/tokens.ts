/**
 * Canonical DelalaNetwork Design Tokens (Web Client).
 * Kept in lockstep with app/tailwind.config.js and app/src/constants/Colors.ts
 * so standalone Vercel and EAS builds share identical design values.
 */
export const delalaTokens = {
  colors: {
    light: {
      chalk: '#F3F5F6',
      surface: '#FFFFFF',
      buna: '#3B261B',
      bunaMuted: '#5D473C',
      edgeSubtle: '#D6D9DC',
      taxiBlue: '#1B46B8',
      adeyYellow: '#F2A900',
      eucalyptus: '#2A7152',
      chili: '#B5301E',
    },
    dark: {
      chalk: '#171210',
      surface: '#221B17',
      buna: '#F3F5F6',
      bunaMuted: '#CFC6C0',
      edgeSubtle: '#4E3A2F',
      taxiBlue: '#1B46B8',
      taxiBlueText: '#7FA4FF',
      adeyYellow: '#F2A900',
      adeyYellowText: '#3B261B',
      eucalyptus: '#2A7152',
      eucalyptusText: '#68C299',
      chili: '#B5301E',
      chiliText: '#F27B6B',
    },
  },
  radii: {
    card: 8,
    chip: 9999,
    sheet: 20,
  },
  typeScale: {
    latin: {
      xs: 13,
      base: 16,
      md: 19,
      lg: 23,
      xl: 28,
    },
    amharic: {
      xs: 14,
      base: 17,
      md: 20,
      lg: 24,
      xl: 29,
    },
  },
  layout: {
    feedCardMaxWidth: 480,
    minTouchTarget: 44,
  },
} as const;
