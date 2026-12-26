import { cp, mkdir, rm } from 'node:fs/promises'
import { build } from 'esbuild'

const out = 'public/assets'
await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
await build({
  entryPoints: ['client/admin.ts', 'client/poster.ts', 'client/app.css'], outdir: out, bundle: true, minify: true,
  format: 'esm', splitting: true, target: ['es2022'], external: ['/assets/*'], logLevel: 'warning',
})
const fonts = {
  'baloo-latin': '@fontsource/baloo-2/files/baloo-2-latin-700-normal', 'baloo-deva': '@fontsource/baloo-2/files/baloo-2-devanagari-700-normal',
  'mukta-latin-400': '@fontsource/mukta/files/mukta-latin-400-normal', 'mukta-deva-400': '@fontsource/mukta/files/mukta-devanagari-400-normal',
  'mukta-latin-700': '@fontsource/mukta/files/mukta-latin-700-normal', 'mukta-deva-700': '@fontsource/mukta/files/mukta-devanagari-700-normal',
}
for (const [name, from] of Object.entries(fonts)) await cp(`node_modules/${from}.woff2`, `${out}/${name}.woff2`)
