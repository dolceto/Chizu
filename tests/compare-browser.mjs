import { execFile } from 'node:child_process'
import { cpus, tmpdir } from 'node:os'
import { copyFile, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { env, pid, stdout, stderr } from 'node:process'
import { promisify } from 'node:util'
import { build, preview } from 'vite'
import { seed, workloads } from './spatial-workloads.mjs'
import { boundaryVersion } from '../src/boundaries.ts'

const root = await mkdtemp(join(tmpdir(), 'chizu-workers-'))
const dir = join(root, 'dist')
const browser = async (...args) => {
  const result = await promisify(execFile)('agent-browser', args, {
    env: { ...env, AGENT_BROWSER_SESSION: 'chizu-benchmark-' + pid },
    timeout: 90000,
  })
  return result.stdout
}

async function workers() {
  const scripts = {}
  for (const [engine, mode] of Object.entries({ typescript: 'typescript', wasm: 'production' })) {
    await build({
      mode,
      logLevel: 'error',
      build: { outDir: dir, emptyOutDir: false },
    })
    const names = await readdir(join(dir, 'assets'))
    const filename = names.find(
      (n) => n.startsWith('spatial.worker-') && n.endsWith('.js') && n !== scripts.typescript
    )
    if (!filename) throw new Error('Worker build failed: ' + mode)
    scripts[engine] = filename
  }
  // Use the production workers on one origin, without the UI or a service worker.
  await writeFile(join(dir, 'index.html'), '<!doctype html><title>Chizu benchmark</title>')
  await copyFile('tests/spatial-workloads.mjs', join(dir, 'workloads.mjs'))
  return scripts
}

async function runInBrowser(scripts, index) {
  const { fixture, compare, workloads } = await import('/workloads.mjs')
  const scenario = workloads[index]
  const { text, csv } = fixture(scenario)
  const file = new globalThis.File([text], csv ? 'trip.csv' : 'trip.geojson')
  let expected
  const samples = await compare(async (engine) => {
    const start = globalThis.performance.now()
    const worker = new globalThis.Worker('/assets/' + scripts[engine], { type: 'module' })
    try {
      const data = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.percent === undefined) resolve(data)
        }
        worker.onerror = (event) => reject(new Error(event.message))
        worker.postMessage(file)
      })
      const elapsed = globalThis.performance.now() - start
      if (
        data.engine !== engine ||
        data.error ||
        data.result.unavailable ||
        data.result.invalid ||
        data.result.total !== scenario.size
      )
        throw new Error('Unexpected engine or incomplete results: ' + JSON.stringify(data))
      const result = JSON.stringify(data.result)
      expected ??= result
      if (result !== expected) throw new Error('Worker results differ')
      return elapsed
    } finally {
      worker.terminate()
    }
  })
  const result = JSON.parse(expected)
  return { name: scenario.name, regions: result.matches.length, outside: result.outside, ...samples }
}

let server
try {
  const scripts = await workers()
  server = await preview({
    root,
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
  })
  await browser('open', server.resolvedUrls.local[0])
  const evaluate = async (code) => JSON.parse(await browser('eval', code, '--json')).data.result
  const userAgent = await evaluate('navigator.userAgent')
  const results = []
  for (const i of workloads.keys()) {
    const entry = await evaluate(
      '(' + runInBrowser.toString() + ')(' + JSON.stringify(scripts) + ',' + i + ')'
    )
    results.push(entry)
    stderr.write(entry.name + '  ' + entry.ts + ' / ' + entry.wasm + ' ms\n')
  }
  stdout.write(
    JSON.stringify(
      { userAgent, cpu: cpus()[0].model, boundaryVersion, seed, scripts, results },
      null,
      2
    ) + '\n'
  )
} finally {
  if (server) {
    await browser('close').catch(() => {})
    await server.close()
  }
  await rm(root, { recursive: true, force: true })
}
