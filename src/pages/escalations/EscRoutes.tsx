import { lazy, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { EscalationsList } from './EscalationsList';
import { RaiseDrawer } from './RaiseDrawer';
import { BulkEscalationModal } from './BulkEscalation';

/* Centralized escalations, mounted at /admin/escalations/* for Operations, Sales, KAM and Technical (one record, one id). */
const EscalationDetail = lazy(() => import('./EscalationDetail').then(m => ({ default: m.EscalationDetail })));

/** /admin/escalations/new?awb=… opens the list with the Raise drawer (deep link from shipment pages). */
function NewEscalation() {
  const nav = useNavigate(); const [sp] = useSearchParams();
  const [open, setOpen] = useState(true); const [bulk, setBulk] = useState(sp.get('bulk') === '1');
  useEffect(() => { if (!open && !bulk) nav('/admin/escalations', { replace: true }); }, [open, bulk, nav]);
  return (
    <>
      <EscalationsList />
      <RaiseDrawer open={open && !bulk} initialQuery={sp.get('awb') ?? sp.get('q') ?? undefined} onClose={() => setOpen(false)} onBulk={() => setBulk(true)} />
      <BulkEscalationModal open={bulk} onClose={() => { setBulk(false); setOpen(false); }} onDone={() => undefined} />
    </>
  );
}

export default function EscRoutes() {
  return (
    <Routes>
      <Route index element={<EscalationsList />} />
      <Route path="new" element={<NewEscalation />} />
      <Route path=":id" element={<EscalationDetail />} />
      <Route path="*" element={<Navigate to="/admin/escalations" replace />} />
    </Routes>
  );
}
