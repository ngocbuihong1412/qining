import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type en from '../locales/en.json' with { type: 'json' }

/** Tiếng Anh là ngôn ngữ chính: mặc định, và thay cho câu chưa dịch. */
export const DEFAULT_LANG = 'en'
export const LANGS = ['en', 'vi', 'fr', 'ja', 'zh', 'ar'] as const
export type Lang = (typeof LANGS)[number]
export type MessageKey = keyof typeof en
export type Params = Record<string, string | number>

const NAMES: Record<Lang, string> = {
  en: 'English',
  vi: 'Tiếng Việt',
  fr: 'Français',
  ja: '日本語',
  zh: '简体中文',
  ar: 'العربية',
}
export const languages = (current: Lang) => LANGS.map((code) => ({ code, name: NAMES[code], current: code === current }))

/** Giá trị của <html lang>. Chữ Hán giản thể cần ghi rõ để trình duyệt chọn đúng font. */
export const htmlLang = (lang: Lang) => (lang === 'zh' ? 'zh-Hans' : lang)
export const direction = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr')

const messages = Object.fromEntries(
  LANGS.map((lang) => [lang, JSON.parse(readFileSync(join(import.meta.dirname, '../locales', `${lang}.json`), 'utf8'))]),
) as Record<Lang, Partial<Record<string, string>>>

export const isMessageKey = (key: string): key is MessageKey => key in messages[DEFAULT_LANG]

export function t(lang: Lang, key: MessageKey, params: Params = {}): string {
  const text = messages[lang][key] ?? messages[DEFAULT_LANG][key] ?? key
  return text.replace(/\{(\w+)\}/g, (whole, name) => String(params[name] ?? whole))
}

/** Các câu dùng trong JavaScript trình duyệt, nhúng sẵn vào trang. */
export const clientMessages = (lang: Lang) =>
  Object.fromEntries(
    Object.keys(messages[DEFAULT_LANG])
      .filter((key) => key.startsWith('js.'))
      .map((key) => [key.slice(3), t(lang, key as MessageKey)]),
  )

/** Hiểu cả mã vùng (zh-CN) và hai mã hay bị viết nhầm: jp, cn. */
export function parseLang(value: string | undefined | null): Lang | undefined {
  const code = value?.trim().toLowerCase().split('-')[0]
  const known = code === 'jp' ? 'ja' : code === 'cn' ? 'zh' : code
  return LANGS.find((lang) => lang === known)
}

/** Ngôn ngữ được ưu tiên nhất trong Accept-Language mà ứng dụng có. */
export function acceptLang(header: string | undefined): Lang {
  const wanted = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag, q] = part.split(/\s*;\s*q\s*=\s*/i)
      return { lang: parseLang(tag), q: q === undefined ? 1 : Number(q) }
    })
    .filter((w) => w.lang && w.q > 0)
    .sort((a, b) => b.q - a.q)
  return wanted[0]?.lang ?? DEFAULT_LANG
}
