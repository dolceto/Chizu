import { byId, type Kind, type Visit } from './domain.ts'
import { t } from './i18n.ts'
import { db, makeVisits, storageError } from './data.ts'
import type { ScanResult } from './spatial.ts'
export type { ScanResult }

export async function analyzeLocations(
  file: File,
  signal: AbortSignal,
  progress: (percent: number) => void
): Promise<ScanResult> {
  if (file.size > 10 * 1024 * 1024)
    throw new Error(
      t(
        '10 MiB 이하 파일을 선택하세요.',
        '10 MiB 以下のファイルを選んでください。',
        'Choose a file up to 10 MiB.'
      )
    )
  signal.throwIfAborted()
  const worker = new Worker(new URL('./spatial.worker.ts', import.meta.url), { type: 'module' })
  let cancel: () => void = () => {}
  try {
    return await new Promise<ScanResult>((resolve, reject) => {
      cancel = () => reject(new DOMException('Cancelled', 'AbortError'))
      signal.addEventListener('abort', cancel, { once: true })
      worker.onerror = () =>
        reject(
          new Error(
            t(
              '분석을 시작할 수 없어요. 새로고침 후 다시 시도하세요.',
              '再読み込みしてやり直してください。',
              'Reload the page and try again.'
            )
          )
        )
      worker.onmessage = ({
        data,
      }: {
        data: { result?: ScanResult; error?: string; percent?: number }
      }) => {
        if (data.percent !== undefined) {
          progress(data.percent)
          return
        }
        if (data.result && data.result.matches.every((m) => byId.get(m.regionId)?.parentId))
          return resolve(data.result)
        reject(
          new Error(
            data.error === 'limit'
              ? t(
                  '좌표는 10만 개까지 분석할 수 있습니다.',
                  '上限は10万点です。',
                  'The limit is 100,000 points.'
                )
              : t(
                  'UTF-8 CSV의 열 이름 또는 GeoJSON 좌표 형식을 확인하세요.',
                  'UTF-8 CSV の列名または GeoJSON の座標形式を確認してください。',
                  'Check the UTF-8 CSV headers or GeoJSON point format.'
                )
          )
        )
      }
      worker.postMessage(file)
    })
  } finally {
    signal.removeEventListener('abort', cancel)
    worker.terminate()
  }
}

export async function saveLocations(ids: string[], kind: Kind, date: string | null): Promise<Visit[]> {
  try {
    return await db.transaction('rw', db.visits, async () => {
      const entries = ids.length === 1 ? db.visits.where('regionId').equals(ids[0]) : db.visits
      const known = new Set(
        (await entries.toArray())
          .filter((v) => !v.unresolved && v.kind === kind && v.date === date)
          .map((v) => v.regionId)
      )
      const batchId = ids.length > 1 ? crypto.randomUUID() : undefined
      const fresh = [...new Set(ids)]
        .filter((id) => !known.has(id))
        .map((id) => ({
          ...makeVisits([id], { kind, date, title: '', memo: '', address: '', category: '' })[0],
          ...(batchId ? { batchId } : {}),
        }))
      if (fresh.length) await db.visits.bulkAdd(fresh)
      return fresh
    })
  } catch (e) {
    throw new Error(storageError(e))
  }
}
