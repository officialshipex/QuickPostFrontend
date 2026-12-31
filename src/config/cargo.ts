/* QuickPost Cargo — which seller-side sections are available in Cargo mode.
   Cargo reuses the B2C pages/UI as-is; only the paths listed here are reachable
   (sidebar items, flyouts and direct URLs). Anything else redirects to Home.
   Add/remove '/user/...' paths here as Cargo scope is finalised.
   Cargo pages call the same backend with apiClient; its x-shipping-mode header (from the /cargo URL)
   makes every list return Cargo (B2B) records only. */

export const CARGO_ALLOWED_PATHS: string[] = [
  '/user/home',
  '/user/dashboard',
  '/user/orders',
  '/user/ndr',
  '/user/weight-discrepancy',
  '/user/rate-calculator',
  // Pages reached from Orders (details, create/edit/clone, pickup manifest)
  '/user/order-tracking',
  // AWB links in Cargo Orders / NDR / Weight Discrepancy open the tracking page (it finds Cargo AWBs and box AWBs)
  '/user/tracking',
  '/user/add-order',
  '/user/pickup-manifest',
  '/user/wallet',
  '/user/profile',
  '/user/support',
  '/user/settings',
  // Kept separate per panel on the backend (x-shipping-mode): Cargo shows only its own
  '/user/reports',
  '/user/notification',
  '/user/channels',
  '/user/employees',
  // Courier Selection only (the seller's B2B services); Courier Priority is B2C-only
  '/user/courier-setup',
];

/* Cargo admin (/admin/*, /internal-crm/*) — Dashboard, CRM, Orders, NDR, Weight Discrepancy, Finance → Wallet,
   Reports, Courier (Couriers, Rate Card), Tools → Announcements / Notification, Setup & Manage → Pickup Address /
   Employees, Support.
   Dashboard / Orders / NDR / Weight Discrepancy reuse the Cargo pages above (they handle the admin view);
   the rest are separate Cargo admin pages in pages/cargo/*. */
export const CARGO_ADMIN_ALLOWED_PATHS: string[] = [
  '/admin/dashboard',
  '/internal-crm',
  '/admin/orders',
  '/admin/ndr',
  '/admin/weight-discrepancy',
  '/admin/couriers',
  '/admin/rate-card',
  '/admin/announcement',
  '/admin/settings/pickup-address',
  // Pages reached from Orders, and the admin's own profile
  '/admin/order-tracking',
  '/admin/tracking',
  '/admin/add-order',
  '/admin/pickup-manifest',
  '/admin/profile',
  // Kept separate per panel on the backend (x-shipping-mode). COD stays B2C-only: its remittance covers
  // both order types together, so it is shown once, in the B2C panel.
  '/admin/wallet',
  '/admin/reports',
  '/admin/notification',
  '/admin/roles',
  '/admin/support',
];

export const isCargoAllowedPath = (path: string) =>
  [...CARGO_ALLOWED_PATHS, ...CARGO_ADMIN_ALLOWED_PATHS].some(p => path === p || path.startsWith(p + '/'));

/** True for routes that belong to the admin panel (Cargo admin redirects to its dashboard). */
export const isAdminPanelPath = (path: string) => path.startsWith('/admin/') || path.startsWith('/internal-crm');
