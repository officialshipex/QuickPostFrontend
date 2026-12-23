// English only: text typed or pasted into any box in the panel must be English.
// Letters, accents and digits of any other script (Hindi, Bengali, Tamil, Urdu…, also é/ñ) are removed as they are
// typed and refused on paste/drop, with a short notice. Numbers, ₹, punctuation, symbols and emoji stay allowed.
// The backend refuses the same text with a 400 (backend/middleware/englishOnly.js), so nothing slips through.

const NON_ENGLISH = /(?![\u0000-\u007f])[\p{L}\p{M}\p{Nd}]/u;
const NON_ENGLISH_ALL = /(?![\u0000-\u007f])[\p{L}\p{M}\p{Nd}]/gu;
const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'tel', 'url', 'password']);
const MESSAGE = 'Please type in English only.';

export const hasNonEnglish = (text: string) => NON_ENGLISH.test(text);

type Box = HTMLInputElement | HTMLTextAreaElement;

function textBox(target: EventTarget | null): Box | null {
  if (target instanceof HTMLTextAreaElement) return target;
  if (target instanceof HTMLInputElement && TEXT_TYPES.has((target.getAttribute('type') || '').toLowerCase())) return target;
  return null;
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function showNotice() {
  let el = document.getElementById('english-only-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'english-only-notice';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;' +
      'background:#0F172A;color:#fff;padding:10px 16px;border-radius:8px;font:500 13px/1.4 system-ui,sans-serif;' +
      'box-shadow:0 6px 20px rgba(0,0,0,.25);pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent = MESSAGE;
  el.style.display = 'block';
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { if (el) el.style.display = 'none'; }, 3000);
}

// Remove the non-English characters from the box, keep the cursor where it was, and tell React about the new value
function clean(box: Box, notify: boolean) {
  const value = box.value;
  if (!hasNonEnglish(value)) return;
  const caret = box.selectionStart ?? value.length;
  const cleaned = value.replace(NON_ENGLISH_ALL, '');
  const newCaret = value.slice(0, caret).replace(NON_ENGLISH_ALL, '').length;
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(box, cleaned);
  try { box.setSelectionRange(newCaret, newCaret); } catch { /* email/number boxes have no selection */ }
  if (notify) box.dispatchEvent(new Event('input', { bubbles: true }));
  showNotice();
}

let installed = false;
export function installEnglishOnlyInput() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  // Paste / drop of non-English text: refused as a whole
  const refuseTransfer = (e: ClipboardEvent | DragEvent) => {
    if (!textBox(e.target)) return;
    const data = 'clipboardData' in e ? e.clipboardData : (e as DragEvent).dataTransfer;
    const text = data?.getData('text/plain') || data?.getData('text') || '';
    if (hasNonEnglish(text)) { e.preventDefault(); showNotice(); }
  };
  document.addEventListener('paste', refuseTransfer as EventListener, true);
  document.addEventListener('drop', refuseTransfer as EventListener, true);

  // Typing (incl. on-screen keyboards): runs before React's own handler, so React reads the cleaned value
  document.addEventListener('input', (e) => {
    const box = textBox(e.target);
    if (!box || (e as InputEvent).isComposing) return;
    clean(box, false);
  }, true);

  // Input-method keyboards (Hindi IME etc.) finish a word with compositionend; clean it then
  document.addEventListener('compositionend', (e) => {
    const box = textBox(e.target);
    if (box) setTimeout(() => clean(box, true), 0);
  }, true);
}
