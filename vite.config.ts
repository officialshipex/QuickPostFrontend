import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import darkTheme from './tools/dark-theme/postcss-dark-theme.mjs'

/* Images and video from public/ are served from S3 in production builds, so they do not
   count against Vercel's CDN request limit. The source keeps plain paths like
   '/brands/dtdc.png'; at build time those quoted paths become `${ASSET_BASE}/brands/dtdc.png`.
   `npm run dev` is untouched and serves the local public/ files.

   - The files stay in public/ too, so old links (emails, saved configs) keep working.
   - Upload a new or changed file to S3 under the same path (company-branding/quickpost-web/...),
     otherwise the production page shows a broken image.
   - Not rewritten on purpose: files the code fetch()es (icon-color.png, offline.lottie) and the
     SVG sprite/favicons. The bucket has no CORS rules, so fetch() from S3 would fail.
   - VITE_ASSET_BASE_URL overrides the base; set it to "local" to keep everything on Vercel. */
const DEFAULT_ASSET_BASE = 'https://shipex-india.s3.ap-south-1.amazonaws.com/company-branding/quickpost-web'

// A quoted path to one of the moved files. '/brands/' alone is included because
// courierLogo.ts checks logo.startsWith('/brands/'), so it must change the same way.
// API paths such as '/branded-tracking/draft' are not matched (only image/video files are).
const ASSET_PATH = /(["'`])\/((?:brands|showcase|video|illustrations)\/(?:[\w.-]+\.(?:png|jpe?g|webp|svg|gif|mp4))?|branded-tracking\/quickpost-logo(?:-white)?\.png|logo-(?:color|white)\.png|(?:payout_ledger|phone_ndr|routing_boxes|store_sync)\.webp)(?=["'`])/g

// Only the app's own files under src/, never node_modules.
const SRC_DIR = fileURLToPath(new URL('./src/', import.meta.url)).replace(/\\/g, '/')

function publicAssetsFromS3(base: string): Plugin {
  return {
    name: 'quickpost-public-assets-from-s3',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/')
      if (!file.startsWith(SRC_DIR) || !/\.(?:tsx?|jsx?|css)$/.test(file)) return null
      if (!ASSET_PATH.test(code)) return null
      ASSET_PATH.lastIndex = 0
      return { code: code.replace(ASSET_PATH, (_m, q, p) => `${q}${base}/${p}`), map: null }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const assetBase = (env.VITE_ASSET_BASE_URL || DEFAULT_ASSET_BASE).replace(/\/+$/, '')

  return {
    plugins: [
      ...(assetBase === 'local' ? [] : [publicAssetsFromS3(assetBase)]),
      tailwindcss(),
      react(),
    ],
    css: {
      // Adds a dark twin of every coloured CSS rule (applies under :root[data-theme="dark"]). See tools/dark-theme/.
      postcss: { plugins: [darkTheme()] },
    },
    build: {
      rolldownOptions: {
        output: {
          /* Fewer JS files. Every file is one Vercel CDN request; the lazy pages used to build
             into ~250 files (first load 7, tracking page +7, seller dashboard +35).
             - 'core': everything the first screen needs, in one file (7 -> 3 with index + css).
             - 'icons': every lucide icon in one ~40 KB file instead of ~100 tiny ones.
             Tried and dropped: merging shared app modules ('entriesAware' / small shared
             modules). It cut a few more files but made public pages (tracking, rate
             calculator) download 40-600 KB more, because the merged file drags in its
             dependencies (charts, PDF, xlsx). */
          codeSplitting: {
            groups: [
              { name: 'core', tags: ['$initial'], priority: 20 },
              { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 10 },
            ],
          },
        },
      },
    },
  }
})
