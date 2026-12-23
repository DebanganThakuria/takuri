import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { PORT as ASSISTANT_PORT } from './src/lib/assistant/protocol.ts'

/**
 * Adds a strict Content Security Policy to built pages. Takuri never talks to a
 * network: scripts run only from the app itself (inline scripts are allowed by
 * hash), and nothing can be fetched, framed or posted anywhere. The one socket
 * allowed is to takuri-mcp on this computer, which the app opens once paired.
 * The dev server is left alone, since hot reload needs inline scripts and a socket.
 */
function contentSecurityPolicy(): Plugin {
  let outDir = 'dist'
  return {
    name: 'takuri:csp',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    // Runs once every file is written, so inline scripts added by other plugins
    // (the single-file build inlines the whole app) are included in the hashes.
    closeBundle() {
      for (const name of readdirSync(outDir).filter((f) => f.endsWith('.html'))) {
        const file = resolve(outDir, name)
        const html = readFileSync(file, 'utf8')
        writeFileSync(
          file,
          html.replace(
            '<head>',
            `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policyFor(html)}" />`,
          ),
        )
      }
    },
  }
}

/** The policy for one page: only the app's own files and its exact inline scripts. */
function policyFor(html: string) {
  const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)]
    .map((m) => m[1])
    .filter((code) => code.trim())
    .map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ws://127.0.0.1:${ASSISTANT_PORT}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
  ].join('; ')
}

// `npm run build` makes a normal static site in dist/.
// `npm run build:single` makes one self-contained Takuri.html in release/
// that opens straight from disk with a double-click.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    plugins: [react(), ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : []), contentSecurityPolicy()],
    build: single
      ? { outDir: 'release', emptyOutDir: true, chunkSizeWarningLimit: 5000, assetsInlineLimit: 100_000_000 }
      : { chunkSizeWarningLimit: 1200 },
  }
})
