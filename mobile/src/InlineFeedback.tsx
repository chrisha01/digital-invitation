import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import WorkspaceIcon from './WorkspaceIcon';
import { workspaceTheme as theme } from './workspace-theme';

type Tone = 'error' | 'success' | 'info';
const tones = {
  error: { ink: '#923427', surface: '#fbefeb', icon: 'warning' },
  success: { ink: '#315643', surface: '#e9f1e9', icon: 'check' },
  info: { ink: '#70552e', surface: '#f4ecdf', icon: 'info' },
} as const;

/** Text and shape communicate the state alongside colour. */
export default function InlineFeedback({ tone, children, textStyle }: {
  tone: Tone; children: ReactNode; textStyle?: StyleProp<TextStyle>;
}) {
  const palette = tones[tone];
  return <View accessibilityRole={tone === 'error' ? 'alert' : undefined}
    accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
    style={[s.row, { backgroundColor: palette.surface }]}>
    <WorkspaceIcon name={palette.icon} color={palette.ink} size={19} />
    <Text style={[s.text, { color: palette.ink }, textStyle]}>{children}</Text>
  </View>;
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderRadius: 12 },
  text: { flex: 1, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 21 },
});
