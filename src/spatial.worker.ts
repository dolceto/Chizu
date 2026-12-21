import { boundaryVersion } from './boundaries'
import { classify, parseLocations, decodeShapes } from './spatial'
self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const input = parseLocations(
      new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
      /\.csv$/i.test(file.name)
    )
    let run = classify
    if (import.meta.env.MODE !== 'typescript') {
      try {
        const { initialize } = await import('./spatialWasm')
        run = await initialize()
      } catch {
        // A missing or blocked WASM module must not strand an offline import.
        run = classify
      }
    }
    const result = await run(
      input,
      async (key) => {
        const response = await fetch('/lookup/' + boundaryVersion + '/' + key + '.json')
        if (!response.ok) throw new Error()
        return decodeShapes(await response.json())
      },
      (percent) => self.postMessage({ percent })
    )
    self.postMessage({ result, engine: run === classify ? 'typescript' : 'wasm' })
  } catch (error) {
    self.postMessage({ error: error instanceof RangeError ? 'limit' : 'format' })
  }
}
