import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installEnglishOnlyInput } from './utils/englishOnly'

// English only in every text box (see utils/englishOnly.ts)
installEnglishOnlyInput()

// Pages load on demand. After a deploy, a tab still running the previous version asks for page files that no longer
// exist; reload once to pick up the new version (at most once a minute, so a real outage can't loop).
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'qp-chunk-reload-at';
  const last = Number(sessionStorage.getItem(KEY) || 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(KEY, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
