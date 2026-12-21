'use server';

import { adminAccess } from '@/lib/admin-access';
import { getAdminAccountDetails, lookupAdminAccount } from '@/lib/admin-data';

export type AdminLookupState =
  | { status: 'idle' | 'forbidden' | 'unavailable' }
  | Awaited<ReturnType<typeof lookupAdminAccount>>;

export async function adminAccountDetailsAction(accountId: string, page: number): Promise<AdminLookupState> {
  const access = await adminAccess().catch(() => null);
  if (access?.status !== 'authorized') return { status: 'forbidden' };
  try {
    return await getAdminAccountDetails(access.user.id, accountId, page);
  } catch {
    return { status: 'unavailable' };
  }
}

export async function lookupAdminAccountAction(
  _previous: AdminLookupState,
  formData: FormData,
): Promise<AdminLookupState> {
  // Ignore client state and actor identity. The step-up session can expire
  // between rendering the page and submitting the form.
  const access = await adminAccess().catch(() => null);
  if (access?.status !== 'authorized') return { status: 'forbidden' };

  const query = formData.get('query');
  if (typeof query !== 'string') return { status: 'invalid' };

  try {
    return await lookupAdminAccount(access.user.id, query);
  } catch {
    return { status: 'unavailable' };
  }
}
