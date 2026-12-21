export const languages = { ko: '한국어', ja: '日本語', en: 'English' } as const
export type Language = keyof typeof languages
export function chooseLanguage(saved: string | null, preferred: readonly string[]): Language {
  for (const raw of [saved, ...preferred]) {
    const code = raw?.split('-')[0].toLowerCase()
    if (code === 'ko' || code === 'ja' || code === 'en') return code
  }
  return 'ko'
}
function initialLanguage(): Language {
  if (typeof window === 'undefined') return 'ko'
  let saved: string | null = null
  try {
    saved = localStorage.getItem('chizu-language')
  } catch {
    /* Use the browser language. */
  }
  return chooseLanguage(saved, navigator.languages)
}

export let language = initialLanguage()
export function t(ko: string, ja: string, en: string) {
  return language === 'ko' ? ko : language === 'ja' ? ja : en
}
export const entryCount = (n: number) => t(n + '건', n + '件', n + (n === 1 ? ' entry' : ' entries'))
export const placeCount = (n: number) => t(n + '곳', n + 'か所', n + (n === 1 ? ' place' : ' places'))
export const selectionCount = (n: number) => t(n + '곳 선택', n + 'か所を選択', n + ' selected')

export function updatePageLanguage() {
  document.documentElement.lang = language
  document.title = 'Chizu · ' + t('나의 여행 지도첩', '旅の地図帳', 'My travel atlas')
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      t(
        '한국과 일본, 다녀온 동네를 색칠하고 그날의 기억을 남기는 나만의 지도첩',
        '韓国と日本で訪れた場所に色を塗り、その日の思い出を残す個人用の地図帳。',
        'Mark places you have visited in Korea and Japan and save memories in your own travel atlas.'
      )
    )
}
export function setLanguage(next: Language) {
  language = next
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('chizu-language', next)
    } catch {
      /* Keep this session in the selected language. */
    }
    updatePageLanguage()
  }
}
