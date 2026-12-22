import PocketBase from 'pocketbase';
import type { UserRecord } from './types';

function getPBUrl(): string {
  return (process.env.PB_URL || process.env.NEXT_PUBLIC_PB_URL || 'https://pix.santanense.cloud').replace(/\/+$/, '');
}

export async function withPBRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 503 || status === 502) {
      await new Promise((r) => setTimeout(r, 1200));
      return await fn();
    }
    throw err;
  }
}

export async function getAdminPB(): Promise<PocketBase> {
  const email = process.env.PB_SUPERUSER_EMAIL;
  const password = process.env.PB_SUPERUSER_PASSWORD;

  if (!email || !password) {
    throw new Error('Variáveis PB_SUPERUSER_EMAIL e PB_SUPERUSER_PASSWORD não configuradas no servidor.');
  }

  const pb = new PocketBase(getPBUrl());
  pb.autoCancellation(false);

  await withPBRetry(() => pb.collection('_superusers').authWithPassword(email, password));
  return pb;
}

export async function verifyUserFromRequest(request: Request): Promise<UserRecord | null> {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const pb = new PocketBase(getPBUrl());
  pb.autoCancellation(false);
  pb.authStore.save(token, null);

  try {
    const refreshed = await withPBRetry(() => pb.collection('users').authRefresh<UserRecord>());
    return refreshed.record;
  } catch {
    return null;
  }
}
