import { Platform } from 'react-native';

/** Floating navigation sits above the SafeAreaView's bottom edge. */
export const workspaceNavigation = { bottom: 24, contentClearance: 112, listClearance: 92 } as const;

/** Native equivalents of the workspace tokens in app/globals.css. */
export const workspaceTheme = {
  colors: {
    paper: '#faf7f2', paperAlt: '#f3ede3', surface: '#ffffff', ink: '#211d18',
    muted: '#685e52', line: '#e3dbcd', lineStrong: '#cfc4b2', accent: '#b08d57',
    accentText: '#7a5c32', danger: '#a63d2f',
  },
  fonts: {
    ui: 'GatherlyJost', display: 'GatherlyDMSans',
    brand: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' }),
  },
  radius: { panel: 16, control: 12, pill: 999 },
} as const;
