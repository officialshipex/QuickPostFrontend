import { useEffect } from 'react';
import { sessionAccountKey } from '../../utils/session';

// A browser keeps one login per site, shared by every tab. When another tab logs in as someone else (or logs out),
// this tab would keep showing the old account's page while its requests go out as the new account. 2026-12-29: a
// sales person's open Sales tab kept running after the seller account was logged in in another tab, and every lead
// was refused with "The Sales panel is only for the sales team." Reload so this tab follows the new login (after a
// logout the page guards then send it to the login page).
// A refreshed token for the same account changes nothing.
export function SessionChangeWatcher() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== localStorage || e.key !== 'auth_token') return;
      if (sessionAccountKey(e.oldValue) === sessionAccountKey(e.newValue)) return;
      window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return null;
}
