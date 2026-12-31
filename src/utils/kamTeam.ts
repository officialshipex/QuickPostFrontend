/* KAM team detection.
   TODO(backend): once /staffRole create/update stores team 'kam' and returns it on the employee profile, `team === 'kam'`
   alone is enough and the local list below can be deleted. Until then the browser that created the employee remembers
   their email, so a KAM employee who signs in on that browser (or via "Login as") opens the KAM panel. */

const KEY = 'qp_kam_emails';
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export function rememberKamEmail(email: string | undefined | null, isKam: boolean) {
  const e = (email || '').trim().toLowerCase();
  if (!e) return;
  const list = read().filter(x => x !== e);
  if (isKam) list.push(e);
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function isKamTeam(team: string | undefined | null, email?: string | null): boolean {
  if (team === 'kam') return true;
  const e = (email || '').trim().toLowerCase();
  return !!e && read().includes(e);
}

/* HR team detection — same fallback as KAM. TODO(backend): store and return team 'hr' on the employee profile. */
const HR_KEY = 'qp_hr_emails';
const readHr = (): string[] => { try { return JSON.parse(localStorage.getItem(HR_KEY) || '[]'); } catch { return []; } };
export function rememberHrEmail(email: string | undefined | null, isHr: boolean) {
  const e = (email || '').trim().toLowerCase();
  if (!e) return;
  const list = readHr().filter(x => x !== e);
  if (isHr) list.push(e);
  localStorage.setItem(HR_KEY, JSON.stringify(list));
}
export function isHrTeam(team: string | undefined | null, email?: string | null): boolean {
  if (team === 'hr') return true;
  const e = (email || '').trim().toLowerCase();
  return !!e && readHr().includes(e);
}
