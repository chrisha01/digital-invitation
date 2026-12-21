import { StyleSheet, Text, View } from 'react-native';
import { workspaceTheme as theme } from './workspace-theme';

/** The same circular Gatherly wordmark used in the workspace header. */
export default function GatherlyMark({ size = 34 }: { size?: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[s.mark, { width: size, height: size, borderRadius: size / 2 }]}>
    <Text allowFontScaling={false} style={[s.letter, { fontSize: size * .79, lineHeight: size * .94 }]}>g</Text>
  </View>;
}
const s = StyleSheet.create({
  mark: { backgroundColor: theme.colors.ink, alignItems: 'center', justifyContent: 'center' },
  letter: { color: theme.colors.surface, fontFamily: theme.fonts.brand, fontStyle: 'italic' },
});
