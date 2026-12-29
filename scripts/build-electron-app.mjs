import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'out')

console.log('1/3 Building web renderer (dist-web)...')
const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const viteRes = spawnSync(process.execPath, [viteBin, 'build', '--config', 'vite.config.ts'], {
  cwd: root,
  stdio: 'inherit'
})
if (viteRes.status !== 0) {
  throw new Error('Vite renderer build failed')
}

console.log('2/3 Bundling Electron main & preload (CJS)...')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

buildSync({
  entryPoints: [join(root, 'src', 'main', 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node16',
  format: 'cjs',
  external: ['electron'],
  outfile: join(outDir, 'main.cjs')
})

buildSync({
  entryPoints: [join(root, 'src', 'preload', 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node16',
  format: 'cjs',
  external: ['electron'],
  outfile: join(outDir, 'preload.cjs')
})

console.log('3/3 Copying renderer bundle into out/renderer...')
cpSync(join(root, 'dist-web'), join(outDir, 'renderer'), { recursive: true })

for (const required of ['main.cjs', 'preload.cjs', join('renderer', 'index.html')]) {
  const full = join(outDir, required)
  if (!existsSync(full)) {
    throw new Error(`Missing expected Electron build artifact: ${full}`)
  }
}

console.log('Electron app bundle ready in out/')
