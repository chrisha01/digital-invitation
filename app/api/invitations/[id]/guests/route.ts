import { postGuests, patchGuests, deleteGuests } from '@/lib/guest-management-handlers';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return postGuests(request, context);
}

export async function PATCH(request: Request, context: Context) {
  return patchGuests(request, context);
}

export async function DELETE(request: Request, context: Context) {
  return deleteGuests(request, context);
}
