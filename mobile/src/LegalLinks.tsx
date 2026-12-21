import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiOrigin } from './api';
import { workspaceTheme as theme } from './workspace-theme';

const links = [ ['Privacy Policy', '/privacy'], ['Terms of Use', '/terms'], ['Support', '/support'] ] as const;

export default function LegalLinks({ centered = false }: { centered?: boolean }) {
  async function open(path: string) {
    try { await Linking.openURL(apiOrigin() + path); }
    catch { Alert.alert('Link unavailable', 'Please try again when you have a connection.'); }
  }
  return <View style={[styles.row, centered && styles.centered]}>
    {links.map(([label, path]) => <Pressable key={path} accessibilityRole="link" onPress={() => void open(path)} style={styles.link}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  centered: { justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center' },
  text: { color: theme.colors.accentText, fontSize: 14, textDecorationLine: 'underline' },
});
