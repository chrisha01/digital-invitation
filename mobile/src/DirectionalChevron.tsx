import { View } from 'react-native';
import WorkspaceIcon from './WorkspaceIcon';

export default function DirectionalChevron({ direction, color, size = 19 }: {
  direction: 'right' | 'down' | 'up'; color: string; size?: number;
}) {
  const angle = direction === 'right' ? '-90deg' : direction === 'up' ? '180deg' : '0deg';
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ transform: [{ rotate: angle }] }}>
    <WorkspaceIcon name="chevron" color={color} size={size} />
  </View>;
}
