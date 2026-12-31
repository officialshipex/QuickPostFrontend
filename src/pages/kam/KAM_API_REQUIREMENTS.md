# KAM module: API requirements

The KAM (Key Account Manager) frontend in `src/pages/kam/` is built. This file lists the backend work it needs. Types are in `types.ts`, and every call goes through `kamApi.ts`.

**How the frontend runs without a backend:** until an endpoint exists, `kamApi.ts` falls back to sample data from `kamMock.ts`. It does this only on the dev server, or when `VITE_KAM_MOCK=1`. Pages that show sample data carry a "Sample data" badge. A production build never shows sample data; it shows the API error instead. To switch an endpoint to live data, return the documented shape. No frontend change is needed.

**Conventions:**
- **Base and auth:** base `VITE_API_URL`, with the usual Bearer token.
- **Response shape:** responses may be the object itself or `{ data: <object> }`. Errors are `{ message }`, and the UI shows that message.
- **Timezone:** dates are ISO strings and are shown in Asia/Kolkata.
- **Money:** amounts are in ₹ as numbers. Recharge, shipping revenue, COD and wallet are separate numbers and are never added together.
- **Lists:** list endpoints return `{ rows, total, page, limit }`, with paging, filtering and sorting done on the server.

## 1. Existing APIs (already live, used or reused)

| Endpoint | Use |
|---|---|
| `POST /staffRole/createRole`, `PUT /staffRole/updateRole/:id` | Create a KAM: an employee with `team: 'kam'`. **The backend must accept and store `team: 'kam'`** and return it on the employee profile (`employee.team`). |
| `GET /user/kam/employees`, `POST /user/kam/assign` | Existing per-seller KAM assignment (AssignKamModal). Keep it as the source for manual assign. |
| `GET /user/getKamDetails/:id`, `PUT /user/updateKamDetails/:id` | Existing KAM contact details on a seller. |

Until `team: 'kam'` is returned, `src/utils/kamTeam.ts` remembers, in that browser, which employees were created as KAM. Delete that fallback once the backend stores the team.

## 2. Proposed KAM endpoints (role: KAM employee; owner can read)

**Every `/kam/*` call is scoped to the signed-in KAM's assigned sellers. The server must check this; hiding buttons in the frontend is not enough.**

| Method & path | Query / body | Returns |
|---|---|---|
| GET `/kam/dashboard` | `from, to` (YYYY-MM-DD, IST) | `KamDashboard`: portfolio counts, business metrics with previous equal period, daily `trend` (current vs previous), `healthDistribution`, `statusDistribution`, `targets`, `priority[]` (label, count, deep link), `attention[]` (top 8), `top[]` (top 6). Aggregate on the server and cache for about 60 s. |
| GET `/kam/sellers` | `tab (all/new/active/at_risk/inactive/dormant), q, health, category, state, minRto, lowWallet, sort ("-shipments.thisMonth"), page, limit` | `Paged<KamSeller>`. `q` matches seller ID, business name, registered name, mobile and email. |
| GET `/kam/sellers/counts` | | `{ all, new, active, at_risk, inactive, dormant }` |
| GET `/kam/sellers/:id` | | `KamSeller`. Returns 404 if the seller is not assigned to this KAM. |
| GET/POST `/kam/sellers/:id/notes` | POST `{ text }` | `[{ at, text, by }]` |
| GET `/kam/notes` | | Every note by this KAM, each with `sellerId, sellerName` |
| GET `/kam/sellers/:id/wallet/transactions` | `type, page` | `WalletTxn[]` (read-only) |
| GET `/kam/sellers/:id/cod` | | `CodSummary` (read-only) |
| GET `/kam/sellers/:id/rate-card` | | `RateRow[]` (read-only; no margins) |
| GET `/kam/sellers/:id/tickets` | | `SupportTicket[]` |
| GET `/kam/sellers/:id/timeline` | | `TimelineEvent[]`: onboarding, KYC, first recharge, first shipment, milestones, assignment and reassignment, pricing, escalations, communication |
| GET `/kam/shipments` | `status (pending_pickup/in_transit/delivered/ndr/rto/exception/delayed), q (AWB / order / seller), sellerId, page, limit` | `Paged<KamShipment>` with tracking `events` |
| GET `/kam/shipments/counts` | `sellerId?` | `{ "": total, delayed, <status>: n }` |
| GET `/kam/follow-ups` | | `FollowUp[]` (the UI groups them into Today, Upcoming, Overdue and Completed in IST) |
| POST `/kam/follow-ups` | `{ sellerId, type, priority, dueAt, channel, remarks, relatedRef? }` | `FollowUp` |
| POST `/kam/follow-ups/:id/complete` | `{ disposition, remarks, next?: { dueAt, channel } }` | Creates the next follow-up in the same transaction |
| GET `/kam/escalations` | | `Escalation[]` with `history` |
| POST `/kam/escalations` | `{ sellerId, category, department, awbs[], orderId?, priority, subject, description, expectedResolutionAt? }`, with attachments as multipart (TODO) | `Escalation` (server sets `ticketNo` and `slaDueAt`) |
| POST `/kam/escalations/:id/comments` | `{ text, status? }` | Appends to history; a status change is also logged |
| GET `/kam/requests`, POST `/kam/requests` | `{ sellerId, type, currentPricing, requestedPricing, currentMonthlyVolume, expectedMonthlyVolume, competitorPricing?, justification, validity }` | `CommercialRequest` (status `pending`) |
| GET `/kam/communications` | `sellerId?` | `CallLog[]`. Duration and outcome come **only** from the calling and WhatsApp systems; never fabricate them. |
| GET `/kam/performance` | `period` | `KamPerformance`: metrics plus `kpis[{ weight, achievedPct, detail }]` and `score` |

## 3. Proposed admin endpoints (owner only)

| Method & path | Body | Notes |
|---|---|---|
| GET `/admin/kam/members` | | `KamMember[]` (comparison table) |
| GET `/admin/kam/unassigned` | | Sellers that are eligible but have no KAM because every KAM is at capacity |
| POST `/admin/kam/assign` | `{ sellerIds[], kamId, note? }` | Manual or bulk assignment; writes the audit log |
| POST `/admin/kam/transfer` | `{ fromKamId, toKamId, note? }` | Moves the whole portfolio; writes one audit row per seller |
| GET `/admin/kam/audit` | | `AssignmentLog[]` |
| GET/PUT `/admin/kam/settings` | `KamSettings` | Threshold, capacity, health thresholds, categories, KPI weights (must total 100) |
| GET `/admin/kam/requests` | | All commercial requests |
| POST `/admin/kam/requests/:id/decision` | `{ status: 'approved' \| 'rejected', note }` | A KAM can never decide on their own request |

## 4. Backend business logic required

1. **Auto-assignment.**
   - **When:** a seller's cumulative eligible shipments reach `assignmentThreshold` (default 250). Reuse the existing milestone definition of which shipments count.
   - **Who:** assign the active KAM with the lowest `assigned / capacity`.
   - **What it creates:** an assignment-history row, a notification to the KAM, and one introductory follow-up (`type: 'intro'`, `source: 'auto'`).
   - **Idempotent:** a unique key on the seller prevents a second assignment or a second intro task.
   - **No KAM available:** the seller goes to the unassigned queue.
   - **What is preserved:** `referredBy`, sales incentives and referral benefits, notes, rate cards and open tickets.
   - **Never reverts:** a seller is never moved back to Sales if volume drops later.
   - **Suggested seller fields:** `assignedKAM`, `kamAssignedAt`, `shipmentCountAtAssignment`, `assignmentStatus`, `assignmentSource`.

2. **Seller health.** Mirror `rules.ts > classifyHealth` on the server. Compare completed equal periods (last 7 days vs the 7 before). Apply rules in this order: Dormant (≥ 30 days without a shipment), then Inactive (≥ 7 days), then At risk (≤ −40%), then Attention (−20% to −39%), then Growing (≥ +20%), then Healthy. Do not compare when the previous period has fewer than `minBaseShipments`. Always return a `reason`.

3. **Categories.** Based on monthly shipments: Bronze below 500, Silver below 1,000, Gold below 3,000, Platinum below 5,000, Enterprise 5,000 and above (configurable). Keep these separate from lifetime eligibility, and store category changes for history.

4. **Alerts and auto follow-ups.** Raise alerts for:
   - a volume drop;
   - no shipment for 3, 7 or 30 days;
   - RTO or NDR rising;
   - pickup failures;
   - multiple open complaints;
   - low wallet balance;
   - overdue COD;
   - a recharge with no shipment after it;
   - a high-volume seller going inactive.

   Raise one open task per seller and issue at a time; never duplicates. The KAM can acknowledge, snooze or resolve a task, with remarks.

5. **Performance.**
   - **Scope:** use only sellers and the dates of the KAM's own assignment period. Reassigned sellers count from the reassignment date, and history from before that is not credited.
   - **Fair cases:** handle partial months and new KAMs.
   - **Score:** Σ(weight × min(achievement, 100%)).

6. **Permissions for KAMs.** A KAM must never be able to:
   - change wallets, release COD or approve requests;
   - edit rate cards, change passwords or delete sellers;
   - download KYC documents or see profit margins;
   - reassign sellers, or export data outside their own portfolio.

   Log these sensitive actions in the audit log: viewing a seller's dashboard read-only, exports, and requests.
