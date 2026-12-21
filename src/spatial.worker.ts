import { classify, parseLocations } from './spatial'
self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const input = parseLocations(
      new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
      /\.csv$/i.test(file.name)
    )
    const result = await classify(
      input,
      async (key) => {
        const response = await fetch('/lookup/' + key + '.json')
        if (!response.ok) throw new Error()
        return response.json()
      },
      (percent) => self.postMessage({ percent })
    )
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error instanceof RangeError ? 'limit' : 'format' })
  }
}
