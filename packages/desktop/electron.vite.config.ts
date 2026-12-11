// Modified for Curia; see MODIFICATIONS.md.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import { communityThemePackages } from './community-theme-packages.vite'
import { AGENT_PREVIEW_SCHEME } from './src/shared/agent-preview'
import { WALLPAPER_SCHEME } from './src/shared/wallpaper'

// Everything lives in devDependencies so electron-vite bundles it (including the
// TS-source @antumi/protocol) instead of externalizing it into a runtime require. playwright-core
// is the one exception: it reaches for optional native modules (kerberos) the bundler cannot
// resolve, so it stays a dependency, required at run time from the app's own node_modules. ws
// asks for two such modules too, inside a try: left unresolved, it does without them.

export const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  // Task images arrive from core as blob: URLs, reply images through main's preview protocol, and
  // the custom wallpaper through main's read-only wallpaper protocol; nothing loads from the web.
  `img-src 'self' data: blob: antumi-preview: ${AGENT_PREVIEW_SCHEME}: ${WALLPAPER_SCHEME}:`,
  "font-src 'self' data:",
  // Copying an attachment fetches its in-memory object URL before writing a PNG to the clipboard.
  "connect-src 'self' ws://127.0.0.1:* blob:",
  "worker-src 'self' blob:",
  // The preview frames in the chat: files the agent asked to show, served by main (antumi-preview:),
  // and the pages plugins ship (antumi-plugin:).
  `frame-src antumi-preview: ${AGENT_PREVIEW_SCHEME}: antumi-visualization:`
].join('; ')

// Build-only: the dev server injects an inline React Refresh preamble a strict CSP would block.
export function productionCsp(): Plugin {
  return {
    name: 'antumi-production-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: PRODUCTION_CSP },
        injectTo: 'head-prepend'
      }
    ]
  }
}

// PDF.js loads its CMaps and standard fonts from local, immutable bundled assets.
function pdfAssets(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
  const folders = ['cmaps', 'standard_fonts']
  return {
    name: 'antumi-pdf-assets',
    generateBundle() {
      for (const folder of folders) {
        for (const name of readdirSync(join(root, folder))) {
          this.emitFile({ type: 'asset', fileName: `pdf-assets/${folder}/${name}`, source: readFileSync(join(root, folder, name)) })
        }
      }
      this.emitFile({ type: 'asset', fileName: 'pdf-assets/LICENSE', source: readFileSync(join(root, 'LICENSE')) })
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/pdf-assets\/(cmaps|standard_fonts)\/([\w.-]+)$/.exec(req.url ?? '')
        if (!match || !folders.includes(match[1]!) || match[2] === '..') return next()
        try { res.setHeader('Content-Type', 'application/octet-stream'); res.end(readFileSync(join(root, match[1]!, match[2]!))) }
        catch { next() }
      })
    }
  }
}

export default defineConfig({
  main: { build: { rollupOptions: { external: ['playwright-core', 'bufferutil', 'utf-8-validate'] } } },
  preload: {},
  renderer: {
    plugins: [react(), productionCsp(), communityThemePackages(), pdfAssets()]
  }
})
