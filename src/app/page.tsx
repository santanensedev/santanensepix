'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getPBClient } from '@/lib/pb-client';
import type { UserRecord } from '@/lib/types';
import { BrandLogo } from '@/components/BrandLogo';
import { LoginView } from '@/components/LoginView';
import { DashboardClient } from '@/components/DashboardClient';

export default function HomePage() {
  const [user, setUser] = useState<UserRecord | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const pb = getPBClient();
    if (pb.authStore.isValid && pb.authStore.record) {
      setUser(pb.authStore.record as unknown as UserRecord);
      // Silently verify token is still valid
      pb.collection('users')
        .authRefresh<UserRecord>()
        .then((res) => setUser(res.record))
        .catch(() => {
          pb.authStore.clear();
          setUser(null);
        })
        .finally(() => setChecking(false));
    } else {
      setChecking(false);
    }
  }, []);

  function handleLogout() {
    const pb = getPBClient();
    pb.authStore.clear();
    setUser(null);
  }

  if (checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-brand-teal text-white gap-4">
        <BrandLogo variant="light" size="lg" />
        <Loader2 className="w-6 h-6 animate-spin text-white/80" />
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={(loggedIn) => setUser(loggedIn)} />;
  }

  return <DashboardClient currentUser={user} onLogout={handleLogout} />;
}
