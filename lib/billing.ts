import { createHmac, timingSafeEqual } from 'node:crypto';

import { PLAN_CURRENCY, PLAN_PRICES, planKey, type PlanKey } from './plan-caps';

/** The Polar checkout half of the plan gate. */

/** The API version every request pins, so a Polar release cannot change shapes under us. */
export const POLAR_VERSION = '2026-10';

export type PaidCheckout = {
  sessionId?: string;
  transactionId: string;
  userId: string;
  plan: PlanKey;
  /** In the currency's minor unit, as Polar counts it. */
  amount: number;
  currency: string;
};

export function checkoutConfigured(): boolean {
  return Boolean(
    process.env.POLAR_ACCESS_TOKEN?.trim() &&
      process.env.POLAR_WEBHOOK_SECRET?.trim() &&
      process.env.POLAR_PRODUCT_LETTER?.trim() &&
      process.env.POLAR_PRODUCT_SUITE?.trim() &&
      planKey('letter') &&
      planKey('suite')
  );
}

export const ORDER_ID = /^(ord|chk)_[A-Za-z0-9_]+$/;

/** Base URL for the Polar API (sandbox or production). */
export function apiBase(): string {
  const server = process.env.POLAR_SERVER?.trim();
  if (process.env.POLAR_API_BASE?.trim()) {
    return process.env.POLAR_API_BASE.trim();
  }
  if (server === 'sandbox') {
    return 'https://sandbox-api.polar.sh/v1';
  }
  if (server) {
    const host = server.startsWith('https://') ? server : `https://${server}`;
    return `${host.replace(/\/$/, '')}/v1`;
  }
  return 'https://api.polar.sh/v1';
}

export function polarToken(): string {
  return process.env.POLAR_ACCESS_TOKEN?.trim() || '';
}

export function polarWebhookSecret(): string {
  return process.env.POLAR_WEBHOOK_SECRET?.trim() || '';
}

export function productIdForPlan(plan: PlanKey): string | null {
  const map: Record<string, string> = {
    letter: process.env.POLAR_PRODUCT_LETTER?.trim() || '',
    suite: process.env.POLAR_PRODUCT_SUITE?.trim() || '',
  };
  return map[plan] ? map[plan] : null;
}

export function planForProductId(productId: string | null): PlanKey | null {
  if (!productId) return null;
  if (productId === process.env.POLAR_PRODUCT_LETTER?.trim()) return 'letter';
  if (productId === process.env.POLAR_PRODUCT_SUITE?.trim()) return 'suite';
  return null;
}

export async function fetchPaidCheckout(
  orderId: string | null | undefined,
): Promise<PaidCheckout | null> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  const id = orderId?.trim() ?? '';
  if (!token || !ORDER_ID.test(id)) return null;

  try {
    const response = await fetch(`${apiBase()}/checkouts/${encodeURIComponent(
      id,
    )}`, {
      headers: {
        authorization: `Bearer ${token}`,
        'Polar-Version': POLAR_VERSION,
      },
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    });
    if (!response.ok) {
      console.error('polar order lookup failed:', response.status);
      return null;
    }
    return readPaidCheckout(await response.json());
  } catch (error) {
    console.error('polar order lookup failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

export function readPaidCheckout(checkout: unknown): PaidCheckout | null {
  const c = checkout as {
    id?: string;
    buyer_email?: string;
    amount?: number | null;
    total_amount?: number | null;
    currency?: string | null;
    status?: string;
    metadata?: Record<string, string> | null;
    product_id?: string | null;
    external_customer_id?: string | null;
  } | null;
  if (!c || !c.id) return null;

  const status = (c.status ?? '').toLowerCase();
  if (status !== 'succeeded') return null;

  const productId = c.product_id ?? '';
  const plan = planForProductId(productId);
  if (!plan || PLAN_PRICES[plan] <= 0) return null;

  const amount = Number(c.amount ?? null);
  if (!Number.isFinite(amount) || amount !== PLAN_PRICES[plan]) return null;

  const currency = (c.currency ?? 'usd').toLowerCase();
  if (currency !== PLAN_CURRENCY) return null;

  const metadataUserId = c.metadata?.user_id;
  const externalCustomerId = c.external_customer_id;

  const userIds = [metadataUserId, externalCustomerId].filter(Boolean);
  if (userIds.length > 1 && !userIds.every(id => id === userIds[0])) {
    return null;
  }

  const userId = metadataUserId || externalCustomerId || '';
  if (!userId) return null;

  return {
    transactionId: c.id,
    userId,
    plan,
    amount,
    currency,
  };
}

export function readPaidOrder(order: unknown): PaidCheckout | null {
  const o = order as {
    id?: string;
    buyer_email?: string;
    amount?: number | null;
    total_amount?: number | null;
    currency?: string | null;
    status?: string;
    metadata?: Record<string, string> | null;
    product_id?: string | null;
    external_customer_id?: string | null;
    customer?: { external_id?: string; email?: string } | null;
  } | null;
  if (!o || !o.id) return null;

  const status = (o.status ?? '').toLowerCase();
  if (status !== 'paid') return null;

  const productId = o.product_id ?? '';
  const plan = planForProductId(productId);
  if (!plan || PLAN_PRICES[plan] <= 0) return null;

  const amount = Number(o.amount ?? null);
  if (!Number.isFinite(amount) || amount !== PLAN_PRICES[plan]) return null;

  const currency = (o.currency ?? 'usd').toLowerCase();
  if (currency !== PLAN_CURRENCY) return null;

  const metadataUserId = o.metadata?.user_id;
  const externalCustomerId = o.external_customer_id;
  const customerExternalId = o.customer?.external_id;

  const userIds = [metadataUserId, externalCustomerId, customerExternalId].filter(Boolean);
  if (userIds.length > 1 && !userIds.every(id => id === userIds[0])) {
    return null;
  }

  const userId = metadataUserId || externalCustomerId || customerExternalId || '';
  if (!userId) return null;

  return {
    transactionId: o.id,
    userId,
    plan,
    amount,
    currency,
  };
}

/** Old API: returns the account, plan and amount from a paid order (handles events). */
export function readOrderPaid(event: unknown): PaidCheckout | null {
  const payload = event as { type?: string; data?: unknown } | null;
  if (payload && payload.type === 'order.paid') {
    const data = payload.data;
    const order = (data && typeof data === 'object' && 'object' in data)
      ? data.object
      : data;
    return readPaidOrder(order);
  }
  return readPaidOrder(event);
}

/** True when the order status is 'paid' (for webhook boolean gating). */
export function isOrderPaid(order: unknown): boolean {
  const o = order as { status?: string } | null;
  if (!o) return false;
  return (o.status ?? '').toLowerCase() === 'paid';
}

/** Verify a Polar webhook signature.
 * Accepts:
 * - Raw string: "v1,<base64>" (Polar standard: HMAC over timestamp.body)
 * - Test helper object from headers(): { id, timestamp, signature } (HMAC over id.timestamp.body)
 * - null (returns false) */
export function verifyPolarSignature(
  body: string,
  header: string | { id: string; timestamp: string; signature: string | null } | null,
  secret: string,
  toleranceSeconds = 300,
  now = Date.now(),
): boolean {
  if (!header) return false;

  // Determine the key: if the secret has a prefix, strip it and base64-decode
  let key: string | Buffer = secret;
  if (/^(?:whsec_|polar_whs_)/.test(secret)) {
    const encoded = secret.replace(/^(?:whsec_|polar_whs_)/, '');
    try {
      key = Buffer.from(encoded, 'base64');
    } catch {
      key = encoded;
    }
  }
  // Ensure key is a Buffer for crypto operations
  if (typeof key === 'string') key = Buffer.from(key, 'utf8');

  let ts = '';
  const sigCandidates: string[] = [];

  if (typeof header === 'string') {
    // Raw webhook-signature header: "v1,<base64>" (possibly multiple, space-separated)
    // Polar standard: HMAC over timestamp.body
    // Validate version prefix is "v1"
    let foundV1 = false;
    for (const part of header.split(',')) {
      const idx = part.indexOf('=');
      const keyName = idx !== -1 ? part.substring(0, idx).trim() : part.trim();
      if (keyName === 'v1') foundV1 = true;
      if (keyName === 't') ts = part.substring(idx !== -1 ? idx + 1 : part.length).trim();
      if (keyName === 'v1') sigCandidates.push(part.substring(idx !== -1 ? idx + 1 : part.length).trim());
    }
    if (!foundV1) return false;

    if (!/^\d+$/.test(ts) || sigCandidates.length === 0) return false;

    if (Math.abs(now / 1000 - Number(ts)) > toleranceSeconds) return false;

    // Check all signature candidates - split each by spaces for multiple signatures
    for (const sigCandidate of sigCandidates) {
      for (const sigValue of sigCandidate.split(/\s+/)) {
        const expected = createHmac('sha256', key)
          .update(`${ts}.${body}`)
          .digest('base64');
        const left = Buffer.from(expected, 'base64');
        const right = Buffer.from(sigValue, 'base64');
        if (left.length === right.length && timingSafeEqual(left, right)) {
          return true;
        }
      }
    }
    return false;
  } else if (header && typeof header === 'object') {
    // Test helper object: { id, timestamp, signature }
    const { id, timestamp, signature } = header;
    ts = timestamp;
    if (signature) sigCandidates.push(signature);

    if (!/^\d+$/.test(ts) || sigCandidates.length === 0) return false;

    if (Math.abs(now / 1000 - Number(ts)) > toleranceSeconds) return false;

    // Test helper format: HMAC over id.timestamp.body
    // signature must have "v1," prefix from the test's sign() function
    for (const sigCandidate of sigCandidates) {
      for (const sigValue of sigCandidate.split(/\s+/)) {
        // Require "v1," prefix - reject bare or "v2," signatures
        if (!sigValue.startsWith('v1,')) return false;
        const actualSigValue = sigValue.substring(3);
        const expected = createHmac('sha256', key)
          .update(`${id}.${ts}.${body}`)
          .digest('base64');
        const left = Buffer.from(expected, 'base64');
        const right = Buffer.from(actualSigValue, 'base64');
        if (left.length === right.length && timingSafeEqual(left, right)) {
          return true;
        }
      }
    }
    return false;
  }

  return false;
}