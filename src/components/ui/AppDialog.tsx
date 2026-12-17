/* eslint-disable react-refresh/only-export-components -- helper functions that open the popup, like BulkActionConfirm */
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

// The app's own alert / confirm / prompt popups, used instead of the browser's window.alert / window.confirm /
// window.prompt (those show "<site address> says", cannot be styled and look like a security warning).
//
//   await appAlert('Saved.');                                    // OK button
//   if (!(await appConfirm('Delete this webhook?'))) return;     // true = confirmed
//   const typed = await appPrompt('Type NOT SENT to confirm:');  // null = cancelled
//
// Popups open one after another (a second call waits for the first to close), Escape / clicking outside = Cancel
// (for an alert: OK). The message keeps its line breaks. Same pattern as BulkActionConfirm.tsx.

type Kind = 'alert' | 'confirm' | 'prompt';
type Tone = 'info' | 'success' | 'warning' | 'danger';

export interface DialogOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: Tone;
  placeholder?: string; // prompt only
  defaultValue?: string; // prompt only
}

const DANGER_WORDS = /^\s*(delete|remove|revoke|cancel|turning on|request a hold)\b/i;

const TONE: Record<Tone, { icon: typeof Info; circle: string; iconColor: string; button: string }> = {
  info: { icon: Info, circle: 'bg-[#F0FDF4]', iconColor: 'text-[#00A86B]', button: 'bg-[#00A86B] hover:bg-[#00965F]' },
  success: { icon: CheckCircle2, circle: 'bg-[#F0FDF4]', iconColor: 'text-[#00A86B]', button: 'bg-[#00A86B] hover:bg-[#00965F]' },
  warning: { icon: AlertTriangle, circle: 'bg-amber-50', iconColor: 'text-amber-500', button: 'bg-[#00A86B] hover:bg-[#00965F]' },
  danger: { icon: AlertTriangle, circle: 'bg-red-50', iconColor: 'text-red-600', button: 'bg-red-600 hover:bg-red-700' },
};

function Dialog({ kind, message, opts, onAnswer }: { kind: Kind; message: string; opts: DialogOptions; onAnswer: (value: boolean | string | null) => void }) {
  const [value, setValue] = useState(opts.defaultValue ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const tone: Tone = opts.tone || (kind !== 'alert' && DANGER_WORDS.test(message) ? 'danger' : kind === 'alert' ? 'info' : 'warning');
  const t = TONE[tone];
  const Icon = t.icon;
  const title = opts.title || (kind === 'alert' ? 'Please note' : 'Please confirm');
  const cancel = () => onAnswer(kind === 'prompt' ? null : kind === 'confirm' ? false : true);
  const ok = () => onAnswer(kind === 'prompt' ? value : true);

  useEffect(() => {
    // capture phase + stop: Escape closes only this popup, not the modal underneath that opened it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      cancel();
    };
    window.addEventListener('keydown', onKey, true);
    if (kind === 'prompt') setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={cancel} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-start gap-3 px-5 pt-5">
          <div className={`w-10 h-10 rounded-full ${t.circle} flex items-center justify-center shrink-0`}>
            <Icon className={`w-5 h-5 ${t.iconColor}`} />
          </div>
          <h3 id="app-dialog-title" className="flex-1 min-w-0 text-[15px] font-bold text-[#0F172A] pt-2">{title}</h3>
          <button onClick={cancel} aria-label="Close" className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:bg-[#F8FAFC] shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 pt-3 pb-1 overflow-y-auto min-h-0">
          <p className="text-[13px] text-[#475569] leading-relaxed whitespace-pre-wrap break-words">{message}</p>
          {kind === 'prompt' && (
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }}
              placeholder={opts.placeholder}
              className="mt-3 w-full h-10 px-3 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#00A86B]"
            />
          )}
        </div>
        <div className="flex gap-3 px-5 py-4">
          {kind !== 'alert' && (
            <button
              autoFocus={kind === 'confirm'}
              onClick={cancel}
              className="flex-1 h-10 rounded-xl border border-[#E2E8F0] text-[#475569] text-[13px] font-semibold hover:bg-[#F8FAFC]"
            >
              {opts.cancelText || 'Cancel'}
            </button>
          )}
          <button
            autoFocus={kind === 'alert'}
            onClick={ok}
            className={`flex-1 h-10 rounded-xl ${t.button} text-white text-[13px] font-bold`}
          >
            {opts.confirmText || (kind === 'alert' ? 'OK' : 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

// one popup at a time: each call waits for the previous one to close
let queue: Promise<unknown> = Promise.resolve();

function open<T>(kind: Kind, message: unknown, opts: DialogOptions = {}): Promise<T> {
  const run = () =>
    new Promise<T>((resolve) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const root = createRoot(host);
      let done = false;
      const onAnswer = (v: boolean | string | null) => {
        if (done) return;
        done = true;
        root.unmount();
        host.remove();
        resolve(v as T);
      };
      root.render(<Dialog kind={kind} message={String(message ?? '')} opts={opts} onAnswer={onAnswer} />);
    });
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

export const appAlert = (message: unknown, opts?: DialogOptions): Promise<void> => open<unknown>('alert', message, opts).then(() => undefined);
export const appConfirm = (message: unknown, opts?: DialogOptions): Promise<boolean> => open<boolean>('confirm', message, opts);
export const appPrompt = (message: unknown, opts?: DialogOptions): Promise<string | null> => open<string | null>('prompt', message, opts);
