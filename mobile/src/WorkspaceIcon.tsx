import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useIconPressed } from './IconInteraction';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';

/** Shared native icon family. Labels supply accessible names. */
export type WorkspaceIconName = 'invitations' | 'mail' | 'designs' | 'explore' | 'account' | 'more' | 'close' | 'bell' |
  'help' | 'plus' | 'link' | 'share' | 'users' | 'calendar' | 'clock' | 'pin' | 'image' | 'forward' | 'up' | 'down' |
  'camera' | 'edit' | 'trash' | 'check' | 'layers' | 'sliders' | 'lock' | 'logout' | 'back' | 'external' | 'eye' | 'message' | 'sparkles' | 'warning' | 'info' | 'chevron';

const drawings: Record<WorkspaceIconName, React.ReactNode> = {
  bell: <Path d="M18.5 9a6.5 6.5 0 0 0-13 0c0 5-2 6-2 7.5h17c0-1.5-2-2.5-2-7.5ZM9.5 19a2.7 2.7 0 0 0 5 0" />,
  invitations: <><Rect x="3" y="5.5" width="18" height="13" rx="2" /><Path d="m4 7 8 6 8-6" /></>,
  mail: <><Rect x={3} y={5} width={18} height={14} rx={2.8} /><Path d="m4 7 6.8 5a2 2 0 0 0 2.4 0L20 7" /></>,
  designs: <><Path d="m12 3.5 8.5 8.5-8.5 8.5L3.5 12z" /><Circle cx="12" cy="12" r="2.2" /></>,
  explore: <><Circle cx="12" cy="12" r="9" /><Path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  account: <><Circle cx="12" cy="8" r="3.5" /><Path d="M5 20c.8-3.7 3.3-5.6 7-5.6s6.2 1.9 7 5.6" /></>,
  more: <><Circle cx={5.5} cy={12} r={1} /><Circle cx={12} cy={12} r={1} /><Circle cx={18.5} cy={12} r={1} /></>,
  close: <Path d="m6.5 6.5 11 11m0-11-11 11" />,
  help: <><Circle cx={12} cy={12} r={9} /><Path d="M9.3 9a2.8 2.8 0 0 1 5.5.6c0 2-2.8 2.5-2.8 4.5M12 17.4h.01" /></>,
  plus: <Path d="M12 4.5v15M4.5 12h15" />,
  link: <Path d="m10 14 4-4M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 0 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0" transform="translate(1 0)" />,
  share: <Path d="M12 15V3.5m-4 4 4-4 4 4M4.5 12v6a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5v-6" />,
  users: <><Circle cx="9" cy="8" r="3" /><Path d="M3 19c.6-3.3 2.8-5 6-5s5.4 1.7 6 5M16 5.3a3 3 0 0 1 0 5.8M17 14c2.4.3 4 2 4.5 4.5" /></>,
  calendar: <><Rect x={3.5} y={5} width={17} height={16} rx={2.8} /><Path d="M8 3v4M16 3v4M3.5 10h17M8 14h3" /></>,
  clock: <><Circle cx={12} cy={12} r={9} /><Path d="M12 6.8v5.4l3.6 2.1" /></>,
  pin: <><Path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><Circle cx="12" cy="10" r="2.3" /></>,
  image: <><Rect x="3" y="4" width="18" height="16" rx="2" /><Circle cx="8" cy="9" r="1.5" /><Path d="m4 17 5-5 3 3 4-5 5 6" /></>,
  camera: <><Path d="M5 7.5h2l1.5-2a2 2 0 0 1 1.6-.8h3.8a2 2 0 0 1 1.6.8l1.5 2h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" /><Circle cx={12} cy={13.5} r={3.2} /></>,
  edit: <Path d="m4.5 15.8 10.8-10.9a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L8.2 19.5l-4.7 1zM13.5 6.7l3.8 3.8" />,
  trash: <Path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l.8 11.5a2 2 0 0 0 2 2h5.4a2 2 0 0 0 2-2L17.5 7M10 10.5v6m4-6v6" />,
  check: <Path d="m4.5 12 5 5 10-10" />,
  layers: <Path d="m12 3.8 8.5 4.7-8.5 4.7-8.5-4.7zM3.5 12.5l8.5 4.7 8.5-4.7M3.5 16.5l8.5 4.7 8.5-4.7" />,
  sliders: <><Path d="M4 7.5h8.5m4 0H20M4 16.5h3.5m4 0H20" /><Circle cx={14.5} cy={7.5} r={2} /><Circle cx={9.5} cy={16.5} r={2} /></>,
  lock: <><Rect x={5} y={10} width={14} height={11} rx={2.8} /><Path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14v3" /></>,
  logout: <Path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M14 8l4 4-4 4M8 12h10" />,
  back: <Path d="m12 5-7 7 7 7M5 12h15" />,
  forward: <Path d="M5 12h14m-7-7 7 7-7 7" />,
  up: <Path d="M12 19V5m-7 7 7-7 7 7" />,
  down: <Path d="M12 5v14m-7-7 7 7 7-7" />,
  external: <Path d="M7 17 18 6M9 6h9v9" />,
  eye: <><Path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><Circle cx="12" cy="12" r="3" /></>,
  message: <Path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />,
  sparkles: <><Path d="M10 3.5c.9 4.8 2.7 6.6 7.5 7.5-4.8.9-6.6 2.7-7.5 7.5-.9-4.8-2.7-6.6-7.5-7.5 4.8-.9 6.6-2.7 7.5-7.5Z" /><Path d="M19 14v6m-3-3h6" /></>,
  warning: <><Path d="M10.3 4.8a2 2 0 0 1 3.4 0l7 12.4a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3z" /><Path d="M12 9v4.5m0 3h.01" /></>,
  info: <><Circle cx={12} cy={12} r={9} /><Path d="M12 10.5v6m0-9h.01" /></>,
  chevron: <Path d="m9 6 6 6-6 6" />,
};

/** Stationery-inspired navigation marks with a quiet selected fill. */
function navigationDrawing(name: WorkspaceIconName, color: string, selected: boolean) {
  const fill = selected ? color : 'none';
  switch (name) {
    case 'invitations':
      return <>
        <Rect x={3} y={5.5} width={18} height={13} rx={2.5} fill={fill} fillOpacity={.14} />
        <Path d="m4.2 7.2 6.6 4.9a2 2 0 0 0 2.4 0l6.6-4.9" />
      </>;
    case 'designs':
      return <>
        <Path d="M7.5 4.5V4A2 2 0 0 1 9.5 2h8A2 2 0 0 1 19.5 4v12" />
        <Rect x={4.5} y={6} width={13} height={15} rx={2.5} fill={fill} fillOpacity={.14} />
        <Path d="M8 15.5v-3a3 3 0 0 1 6 0v3" />
      </>;
    case 'explore':
      return <>
        <Circle cx={12} cy={12} r={9} fill={fill} fillOpacity={.14} />
        <Path d="m15.9 8.1-2.2 5.6-5.6 2.2 2.2-5.6z" />
        <Circle cx={12} cy={12} r={.8} fill={color} stroke="none" />
      </>;
    case 'account':
      return <>
        <Circle cx={12} cy={12} r={9} fill={fill} fillOpacity={.14} />
        <Circle cx={12} cy={9} r={2.7} />
        <Path d="M6.5 18.8a5.8 5.8 0 0 1 11 0" />
      </>;
    default: return null;
  }
}

function IconDrawing({ name, color, size, selected }: {
  name: WorkspaceIconName; color: string; size: number; selected: boolean;
}) {
  const drawing = navigationDrawing(name, color, selected) ?? drawings[name];
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants">
    <G fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">{drawing}</G>
  </Svg>;
}

function AnimatedIcon({ pressed, selected, ...props }: {
  pressed: boolean; selected: boolean; name: WorkspaceIconName; color: string; size: number;
}) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const target = pressed ? .94 : selected ? 1.06 : 1;
    if (reduced !== false) { scale.setValue(1); return; }
    const animation = Animated.timing(scale, { toValue: target, duration: workspaceMotion.quick,
      easing: workspaceMotion.easing, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [pressed, selected, reduced, scale]);
  return <Animated.View pointerEvents="none" importantForAccessibility="no" style={{ transform: [{ scale }] }}>
    <IconDrawing {...props} selected={selected} />
  </Animated.View>;
}

export default function WorkspaceIcon({ name, color, size = 24, selected = false }: {
  name: WorkspaceIconName; color: string; size?: number; selected?: boolean;
}) {
  const pressed = useIconPressed();
  return pressed !== null || selected
    ? <AnimatedIcon name={name} color={color} size={size} selected={selected} pressed={pressed === true} />
    : <IconDrawing name={name} color={color} size={size} selected={selected} />;
}
