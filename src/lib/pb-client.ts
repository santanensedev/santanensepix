'use client';

import PocketBase from 'pocketbase';

let pbInstance: PocketBase | null = null;

export function getPBClient(): PocketBase {
  if (!pbInstance) {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : process.env.NEXT_PUBLIC_PB_URL || 'https://pix.santanense.cloud';
    pbInstance = new PocketBase(origin);
    pbInstance.autoCancellation(false);
  }
  return pbInstance;
}
