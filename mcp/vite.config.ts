// `npm run build:mcp` bundles takuri-mcp and everything it needs into one file, release/takuri-mcp.mjs.

import { appendFileSync, chmodSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const OUT_FILE = 'takuri-mcp.mjs'

/** The folder of the package a bundled module came from. */
const packageOf = (moduleId: string) => /^.*node_modules\/(@[^/]+\/)?[^/]+/.exec(moduleId)?.[0]

/** A package's name, version and licence text, as its licence asks to have them carried along. */
function notice(folder: string) {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
    name: string
    version: string
    license: string
  }
  const file = readdirSync(folder).find((f) => /^(licen[cs]e|copying)/i.test(f))
  if (!file) throw new Error(`${name} is bundled but has no licence file`)
  const text = readFileSync(join(folder, file), 'utf8').replaceAll('*/', '* /').trim()
  return `/*! ${name} ${version} (${license})\n\n${text}\n*/`
}

/** Appends the licences of everything bundled to the output, and makes it runnable. */
function selfContained(): Plugin {
  return {
    name: 'takuri:mcp-bundle',
    writeBundle(options, bundle) {
      const chunk = bundle[OUT_FILE]
      if (chunk?.type !== 'chunk') throw new Error(`${OUT_FILE} was not built`)
      const folders = chunk.moduleIds.map(packageOf).filter((f) => f !== undefined && existsSync(f))
      const notices = [...new Set(folders as string[])].toSorted().map(notice)
      const file = join(options.dir!, OUT_FILE)
      appendFileSync(file, `\n// Third-party software bundled above, with its licences.\n${notices.join('\n')}\n`)
      chmodSync(file, 0o755)
    },
  }
}

export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  publicDir: false,
  plugins: [selfContained()],
  // ws looks for two optional native add-ons; neither is bundled.
  define: { 'process.env.WS_NO_BUFFER_UTIL': '"1"', 'process.env.WS_NO_UTF_8_VALIDATE': '"1"' },
  ssr: { noExternal: true },
  build: {
    ssr: 'mcp/src/main.ts',
    target: 'node22',
    outDir: 'release',
    // Takuri.html is built into the same folder.
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: OUT_FILE, codeSplitting: false } },
  },
})
