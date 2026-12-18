import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** Leave room for fields when the keyboard occupies a small screen. */
export function useCompactCanvas() {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return { showCanvas: expanded && !keyboardOpen, expanded, toggle: () => setExpanded(v => !v) };
}
