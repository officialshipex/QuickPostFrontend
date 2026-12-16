import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Send, Square } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { Toast } from '../ui/Toast';
import { useToast } from '../../hooks/useToast';

/* Admin only (seller profile → Webhook History): push the seller's existing tracking history to their track_update
   webhook. A seller who adds a webhook only gets new scans; this sends every shipped order (with its scans) in the
   chosen dates once. Backend: webhook/webhookResync.js (/webhook-resync/admin/...). Same card in ShipexFrontend. */

interface WebhookRow { webhookId: string; url: string; active: boolean }
interface Job {
  id: string;
  status: 'running' | 'done' | 'stopped' | 'failed';
  from: string;
  to: string;
  total: number;
  processed: number;
  delivered: number;
  failed: number;
  webhookCount: number;
  lastError: string;
  requestedBy: string;
  startedAt: string;
  finishedAt: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const messageOf = (err: any, fallback: string) => err?.response?.data?.message || fallback;

// Today / N days ago as YYYY-MM-DD in India time
const istDay = (offsetDays = 0) => new Date(Date.now() + 5.5 * 3600 * 1000 - offsetDays * 864e5).toISOString().slice(0, 10);
const fmtDay = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
const fmtTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '';

const STATUS: Record<Job['status'], { label: string; cls: string }> = {
  running: { label: 'Running', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  done: { label: 'Completed', cls: 'bg-[#ECFDF5] text-[#00A86B] border-[#A7F3D0]' },
  stopped: { label: 'Stopped', cls: 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]' },
  failed: { label: 'Stopped with a problem', cls: 'bg-red-50 text-red-700 border-red-200' },
};

export function WebhookHistoryPushCard({ userId }: { userId: string }) {
  const [webhooks, setWebhooks] = useState<WebhookRow[] | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [from, setFrom] = useState(istDay(30));
  const [to, setTo] = useState(istDay(0));
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { toast, showToast, closeToast } = useToast();

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get(`/webhook-resync/admin/${userId}`);
      setWebhooks(res.data.webhooks || []);
      setJob(res.data.job || null);
    } catch (err) {
      setWebhooks(w => w ?? []);
      showToast('error', messageOf(err, 'Could not load the webhook details.'));
    }
  }, [userId, showToast]);

  useEffect(() => {
    let alive = true;
    apiClient.get(`/webhook-resync/admin/${userId}`)
      .then(res => { if (alive) { setWebhooks(res.data.webhooks || []); setJob(res.data.job || null); } })
      .catch(err => { if (alive) { setWebhooks([]); showToast('error', messageOf(err, 'Could not load the webhook details.')); } });
    return () => { alive = false; };
  }, [userId, showToast]);

  // Follow a running job every 3 s
  const running = job?.status === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const t = window.setInterval(load, 3000);
    return () => window.clearInterval(t);
  }, [running, load]);

  const changeDate = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    setCount(null);
    setConfirming(false);
  };

  const checkOrders = async () => {
    setBusy(true);
    try {
      const res = await apiClient.get(`/webhook-resync/admin/${userId}/count`, { params: { from, to } });
      setCount(Number(res.data.count) || 0);
      setConfirming(false);
    } catch (err) {
      showToast('error', messageOf(err, 'Could not count the orders.'));
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      const res = await apiClient.post(`/webhook-resync/admin/${userId}/start`, { from, to });
      showToast('success', res.data.message);
      setConfirming(false);
      setCount(null);
      await load();
    } catch (err) {
      showToast('error', messageOf(err, 'Could not start the history push.'));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const res = await apiClient.post(`/webhook-resync/admin/${userId}/stop`);
      showToast('success', res.data.message);
      await load();
    } catch (err) {
      showToast('error', messageOf(err, 'Could not stop the history push.'));
    } finally {
      setBusy(false);
    }
  };

  const active = (webhooks || []).filter(w => w.active);
  const pct = job && job.total ? Math.min(100, Math.round((job.processed / job.total) * 100)) : 0;
  const btn = 'text-[12px] font-semibold px-3 py-2 rounded-[8px] disabled:opacity-50';
  const dateInput = 'mt-1 h-9 px-2 border border-[#E2E8F0] rounded-[8px] text-[12px] text-[#0F172A] bg-white';

  return (
    <div className="w-full bg-white border border-[#E2E8F0] rounded-2xl md:rounded-[12px] px-4 py-[18px] md:p-5 shadow-sm md:shadow-none">
      <Toast toast={toast} onClose={closeToast} />
      <h3 className="text-[13px] md:text-[14px] font-semibold text-[#0F172A] flex items-center gap-2 mb-1">
        <Send className="w-4 h-4 text-[#64748B]" /> Push tracking history to webhook
      </h3>
      <p className="text-[12px] text-[#64748B] mb-3">
        Sends this seller's already-shipped orders, with all their tracking scans, to their tracking webhook once. Use it when a
        seller adds a webhook and asks for their existing orders. New scans are sent automatically anyway.
      </p>

      {webhooks === null ? (
        <p className="text-[12px] text-[#94A3B8]">Loading…</p>
      ) : (
        <div className="flex flex-col gap-3">
          {webhooks.length === 0 ? (
            <p className="text-[12px] text-red-600">This seller has no tracking webhook. Ask them to add one first (Settings → Webhook).</p>
          ) : (
            <ul className="flex flex-col gap-1 text-[12px]">
              {webhooks.map(w => (
                <li key={w.webhookId} className="flex items-center gap-2 min-w-0">
                  <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${w.active ? 'bg-[#ECFDF5] text-[#00A86B] border-[#A7F3D0]' : 'bg-[#F8FAFC] text-[#94A3B8] border-[#E2E8F0]'}`}>
                    {w.active ? 'Active' : 'Off / paused'}
                  </span>
                  <span className="truncate text-[#475569]" title={w.url}>{w.url}</span>
                </li>
              ))}
            </ul>
          )}

          {job && (
            <div className="rounded-[8px] border border-[#E2E8F0] p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${STATUS[job.status]?.cls || ''}`}>{STATUS[job.status]?.label || job.status}</span>
                <span className="text-[#64748B]">
                  Orders shipped {fmtDay(job.from)} – {fmtDay(job.to)} · started {fmtTime(job.startedAt)}
                  {job.requestedBy ? ` by ${job.requestedBy}` : ''}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                <div className="h-full bg-[#00A86B] transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-[12px] text-[#475569]">
                {job.processed} of {job.total} orders sent · {job.delivered} delivered
                {job.failed ? <span className="text-red-600"> · {job.failed} failed (retried automatically when possible)</span> : null}
              </p>
              {job.lastError && <p className="text-[12px] text-red-600">{job.lastError}</p>}
              {running && (
                <button type="button" onClick={stop} disabled={busy} className={`self-start flex items-center gap-1 text-red-600 border border-red-200 hover:bg-red-50 ${btn}`}>
                  <Square className="w-3.5 h-3.5" /> Stop
                </button>
              )}
            </div>
          )}

          {!running && active.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col text-[11px] text-[#64748B] font-semibold">
                  Shipped from
                  <input type="date" value={from} max={to} onChange={changeDate(setFrom)} className={dateInput} />
                </label>
                <label className="flex flex-col text-[11px] text-[#64748B] font-semibold">
                  Shipped to
                  <input type="date" value={to} min={from} max={istDay(0)} onChange={changeDate(setTo)} className={dateInput} />
                </label>
                <button type="button" onClick={checkOrders} disabled={busy || !from || !to} className={`h-9 flex items-center gap-1 text-[#475569] border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] ${btn}`}>
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Check orders
                </button>
              </div>

              {count === 0 && <p className="text-[12px] text-[#64748B]">No shipped orders with tracking in these dates.</p>}
              {count !== null && count > 0 && !confirming && (
                <button type="button" onClick={() => setConfirming(true)} className={`self-start text-white bg-[#00A86B] hover:bg-[#009660] ${btn}`}>
                  Push {count} order{count === 1 ? '' : 's'}
                </button>
              )}
              {count !== null && count > 0 && confirming && (
                <div className="rounded-[8px] border border-amber-200 bg-amber-50 p-3 flex flex-col gap-2">
                  <p className="text-[12px] text-amber-800">
                    {count} order{count === 1 ? '' : 's'} will be sent to {active.length} webhook{active.length === 1 ? '' : 's'} (about {Math.max(1, Math.ceil(count / 300))} min).
                    Orders already sent earlier are sent again; the seller's system should treat a repeat as an update.
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={start} disabled={busy} className={`text-white bg-[#00A86B] hover:bg-[#009660] ${btn}`}>
                      {busy ? 'Starting…' : 'Yes, push now'}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={`text-[#64748B] border border-[#E2E8F0] bg-white ${btn}`}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
