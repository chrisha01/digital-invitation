import { fetchWithDeadline } from './fetch-with-deadline';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { Purchase, UseIAPOptions } from 'expo-iap';
import { apiOrigin } from './api';

type NativeHook = typeof import('expo-iap')['useIAP'];
// Expo Go and older native builds do not contain the billing module.
let nativeHook: NativeHook | null = null;
let getPurchases: typeof import('expo-iap')['getAvailablePurchases'] | null = null;
if (Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient') {
  try {
    // Native billing must not be evaluated in Expo Go.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('expo-iap') as typeof import('expo-iap');
    nativeHook = module.useIAP; getPurchases = module.getAvailablePurchases;
  } catch { /* unavailable build */ }
}
const useStore: (options: UseIAPOptions) => ReturnType<NativeHook> | null = nativeHook ?? (() => null);
type Config = { products: Record<'letter' | 'suite', string>; accountId: string };

async function playApi<T>(token: string, body?: object): Promise<T> {
  const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/google-play', {
    method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error || 'Google Play purchases are unavailable.');
  return data;
}

export function usePlayBilling(token: string, onConfirmed: (interactive: boolean) => void) {
  const [storedConfig, setStoredConfig] = useState<{ token: string; value: Config } | null>(null);
  const config = storedConfig?.token === token ? storedConfig.value : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const processing = useRef(new Set<string>());
  const requested = useRef<string | null>(null);
  const confirmedRef = useRef(onConfirmed);
  useEffect(() => { confirmedRef.current = onConfirmed; }, [onConfirmed]);
  const verify = useCallback(async (purchase: Purchase) => {
    const current = config;
    const purchaseToken = purchase.purchaseToken;
    if (!current || !purchaseToken || !Object.values(current.products).includes(purchase.productId) ||
        processing.current.has(purchaseToken) || purchase.purchaseState !== 'purchased') return false;
    processing.current.add(purchaseToken);
    if (active.current) setBusy(true);
    try {
      await playApi<{ confirmed: boolean }>(token, { productId: purchase.productId, purchaseToken });
      if (active.current) {
        const interactive = requested.current === purchase.productId;
        if (interactive) requested.current = null;
        setError(''); confirmedRef.current(interactive);
      }
      return true;
    } catch (problem) {
      if (active.current && requested.current === purchase.productId) {
        requested.current = null; setError(problem instanceof Error ? problem.message : 'Could not verify your purchase.');
      }
      return false;
    } finally {
      processing.current.delete(purchaseToken);
      if (active.current) setBusy(processing.current.size > 0 || requested.current !== null);
    }
  }, [token, config]);
  const store = useStore({
    onPurchaseSuccess: purchase => {
      if (purchase.purchaseState === 'pending' && requested.current === purchase.productId) {
        requested.current = null; setBusy(false); setError('Payment is pending. Your plan will update when Google Play confirms it.');
      } else void verify(purchase);
    },
    onPurchaseError: problem => {
      if (active.current) { requested.current = null; setBusy(false); if (problem.code !== 'user-cancelled') setError('Google Play could not complete the purchase.'); }
    },
  });
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (Platform.OS !== 'android' || !token) return;
    let live = true;
    void playApi<Config>(token).then(value => { if (live) setStoredConfig({ token, value }); })
      .catch(problem => { if (live) setError(problem instanceof Error ? problem.message : 'Google Play purchases are unavailable.'); });
    return () => { live = false; };
  }, [token]);
  const connected = !!store?.connected;
  const fetchProducts = store?.fetchProducts;
  const getAvailable = store?.getAvailablePurchases;
  useEffect(() => {
    if (!connected || !config || !fetchProducts) return;
    void fetchProducts({ skus: Object.values(config.products), type: 'in-app' }).catch(() => setError('Could not load Google Play products.'));
  }, [connected, config, fetchProducts]);
  // The store returns unfinished or owned purchases after a fresh connection.
  const available = store?.availablePurchases;
  useEffect(() => {
    if (!connected || !config || !getAvailable) return;
    void getAvailable().catch(() => {});
  }, [connected, config, getAvailable]);
  useEffect(() => {
    if (!config || !available) return;
    // Process store results asynchronously after the render has committed.
    void Promise.resolve().then(() => { for (const purchase of available) void verify(purchase); });
  }, [config, available, verify]);
  async function start(plan: 'letter' | 'suite') {
    if (!store?.connected || !config || busy) return;
    const sku = config.products[plan];
    if (!store.products.some(product => product.id === sku)) { setError('This product is not available in Google Play.'); return; }
    requested.current = sku; setBusy(true); setError('');
    try { await store.requestPurchase({ type: 'in-app', request: { google: { skus: [sku], obfuscatedAccountId: config.accountId } } }); }
    catch { requested.current = null; setBusy(false); setError('Could not start Google Play checkout.'); }
  }
  async function restore() {
    if (!getPurchases || !config || busy) return;
    setBusy(true); setError('');
    try {
      const purchases = await getPurchases();
      const matching = purchases.filter(p => Object.values(config.products).includes(p.productId) && p.purchaseState === 'purchased');
      if (!matching.length) setError('No completed Gatherly purchases were found on this Google Play account.');
      const results = await Promise.all(matching.map(verify));
      if (matching.length && !results.some(Boolean)) setError('Could not restore these purchases to this Gatherly account.');
      else if (results.some(Boolean)) setError('Google Play purchases checked. Your plan is up to date.');
    } catch { setError('Could not restore Google Play purchases.'); }
    finally { setBusy(false); }
  }
  function price(plan: 'letter' | 'suite') {
    return config ? store?.products.find(product => product.id === config.products[plan])?.displayPrice : undefined;
  }
  return { start, restore, price, busy, error, ready: connected && !!config, nativeAvailable: !!nativeHook };
}
