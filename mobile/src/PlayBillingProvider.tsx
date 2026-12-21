import { createContext, useContext, type ReactNode } from 'react';
import { usePlayBilling } from './usePlayBilling';

type Billing = ReturnType<typeof usePlayBilling>;
const Context = createContext<Billing | null>(null);

export function PlayBillingProvider({ token, onConfirmed, children }: {
  token: string; onConfirmed: (interactive: boolean) => void; children: ReactNode;
}) {
  const billing = usePlayBilling(token, onConfirmed);
  return <Context.Provider value={billing}>{children}</Context.Provider>;
}

export function usePlayBillingContext() {
  const billing = useContext(Context);
  if (!billing) throw new Error('Play billing provider is missing.');
  return billing;
}
