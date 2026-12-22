/* Window events for the Merchant Agreement (no imports: services/apiClient.ts uses these too).
   - AGREEMENT_REQUIRED_EVENT: a booking was refused because the agreement is not accepted (backend 403
     code AGREEMENT_REQUIRED, agreement/agreementRules.js). detail = the server's message.
   - AGREEMENT_UPDATED_EVENT: the seller accepted it (pages/admin/AdminAgreementSettings.tsx). */
export const AGREEMENT_REQUIRED_EVENT = 'qp:agreement-required';
export const AGREEMENT_UPDATED_EVENT = 'qp:agreement-updated';
export const AGREEMENT_REQUIRED_CODE = 'AGREEMENT_REQUIRED';
