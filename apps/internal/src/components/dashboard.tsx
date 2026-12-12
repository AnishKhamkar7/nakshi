'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';
import { InventoryWorkspace } from './inventory/inventory-workspace';

export function Dashboard() {
  const { data, isPending } = authClient.useSession();

  useEffect(() => {
    if (!isPending && !data?.session) window.location.replace('/login');
  }, [data, isPending]);

  if (isPending || !data?.session) {
    return (
      <main className="page-shell">
        <p className="description">Checking your session…</p>
      </main>
    );
  }

  const initials = (data.user.name || data.user.email || 'N')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand-lockup" href="/dashboard">
            <span className="brand-mark">N</span>
            <div>
              <div className="brand-title">nakshi</div>
              <div className="brand-sub">Internal · Inventory</div>
            </div>
          </Link>

          <div className="topbar-actions">
            <div className="user-chip">
              <div className="user-avatar">
                {data.user.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.user.image} alt={data.user.name} />
                ) : (
                  initials
                )}
              </div>
              <div className="user-meta">
                <span className="user-name">{data.user.name}</span>
                <span className="user-email">{data.user.email}</span>
              </div>
            </div>

            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => authClient.signOut()}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <InventoryWorkspace />
    </div>
  );
}
