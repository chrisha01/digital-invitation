'use server';

import { revalidatePath } from 'next/cache';
import { adminAccess } from '@/lib/admin-access';
import { getPool } from '@/lib/db';

export async function reviewReport(form: FormData) {
  const access = await adminAccess();
  if (access.status !== 'authorized') return;
  const id = form.get('id');
  const status = form.get('status');
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id) || (status !== 'dismissed' && status !== 'actioned')) return;
  await getPool().query(
    `update moderation_reports set status=$2, reviewer_id=$3, reviewed_at=now()
      where id=$1 and status='pending'`,
    [id, status, access.user.id],
  );
  revalidatePath('/admin/moderation');
}
