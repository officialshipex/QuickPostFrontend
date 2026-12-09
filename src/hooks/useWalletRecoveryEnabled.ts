import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';

/* Is Wallet Recovery switched on? (backend WALLET_RECOVERY_ENABLED=true; GET /wallet-recovery/status). Off, or not
   known yet / not answered = hidden. Asked once per page load and shared by every component that uses it. */

let cached: boolean | null = null;
let pending: Promise<boolean> | null = null;

function load(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  if (!pending) {
    pending = apiClient.get('/wallet-recovery/status')
      .then(({ data }) => { cached = data?.data?.enabled === true; return cached; })
      .catch(() => false) // an older backend has no such route: the feature is not there
      .finally(() => { pending = null; });
  }
  return pending;
}

export function useWalletRecoveryEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(cached === true);
  useEffect(() => {
    let alive = true;
    load().then((on) => { if (alive) setEnabled(on); });
    return () => { alive = false; };
  }, []);
  return enabled;
}
