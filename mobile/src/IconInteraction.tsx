import { createContext, useContext } from 'react';
import { Pressable as NativePressable, type PressableProps } from 'react-native';

const IconPressContext = createContext<boolean | null>(null);
export function useIconPressed() { return useContext(IconPressContext); }

/** Pass the native press state to any shared icons inside the control. */
export default function ResponsivePressable({ children, ...props }: PressableProps) {
  return <NativePressable {...props}>{state =>
    <IconPressContext.Provider value={state.pressed}>
      {typeof children === 'function' ? children(state) : children}
    </IconPressContext.Provider>
  }</NativePressable>;
}
