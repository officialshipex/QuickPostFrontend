export function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function setToken(token: string): void {
  localStorage.setItem('auth_token', token);
}

export function removeToken(): void {
  localStorage.removeItem('auth_token');
}

function decodePayload(token: string): any {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

// Which account a token belongs to (seller or employee), so a renewed token for the same account can be told apart
// from a different login. "" when there is no usable token.
export function sessionAccountKey(token: string | null | undefined): string {
  if (!token) return "";
  const d = decodePayload(token);
  if (d?.employee) return `employee:${d.employee.id ?? d.employee._id ?? ""}`;
  if (d?.user) return `user:${d.user.id ?? d.user._id ?? ""}`;
  return "";
}

export function isTokenExpired(token: string): boolean {
  const decoded = decodePayload(token);
  if (!decoded?.exp) return true;
  return decoded.exp * 1000 < Date.now();
}

export function getRoleFromToken(token: string): 'admin' | 'user' | null {
  const decoded = decodePayload(token);
  if (decoded?.user) return decoded.user.isAdmin ? 'admin' : 'user';
  if (decoded?.employee) {
    // Employee: use parentType to determine which side they belong to
    return decoded.employee.parentType === 'user' ? 'user' : 'admin';
  }
  return null;
}

export function getUserFromToken(token: string): any {
  const decoded = decodePayload(token);
  return decoded?.user ?? null;
}

export function isEmployeeToken(token: string): boolean {
  const decoded = decodePayload(token);
  return !!(decoded?.employee?.isEmployee);
}

export function getEmployeeFromToken(token: string): any {
  const decoded = decodePayload(token);
  return decoded?.employee ?? null;
}

/** The panel an employee token belongs to ('b2c' | 'cargo'), or null for an owner's / admin's own token.
    Employees work only in the panel they were created in; tokens issued before the split are B2C. */
export function employeePanelMode(token: string | null): 'b2c' | 'cargo' | null {
  if (!token) return null;
  const employee = decodePayload(token)?.employee;
  if (!employee?.isEmployee) return null;
  return employee.mode === 'cargo' ? 'cargo' : 'b2c';
}
