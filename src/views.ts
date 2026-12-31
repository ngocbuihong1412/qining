import { readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import Handlebars from 'handlebars'
import type { Theme } from './db.js'
import { clientMessages, direction, htmlLang, languages, t, type Lang, type MessageKey } from './i18n.js'

export const ROOT = join(import.meta.dirname, '..')
const VIEWS = join(ROOT, 'views')

const hbs = Handlebars.create()
hbs.registerHelper({
  eq: (a: unknown, b: unknown) => a === b,
  /** Dùng cho @partial-block: {{#if}} gặp hàm thì gọi luôn hàm đó, mà lại không truyền ngôn ngữ. */
  given: (value: unknown) => value !== undefined,
  /** Số thứ tự hai chữ số: 1 thành 01. */
  pad: (n: number) => String(n).padStart(2, '0'),
  inc: (n: number) => n + 1,
  /** Mã phòng tách làm hai nửa cho dễ đọc: ABC234 thành ABC 234. */
  roomCode: (code: string) => code.replace(/^(.{3})(?=.)/, '$1 '),
  /** Mỗi câu một vạch, tới câu đang hỏi thì tô màu. */
  segments: (number: number, total: number) => Array.from({ length: total }, (_, i) => i < number),
  /** {{t "khoá" n=3}}: câu trong locales/ theo ngôn ngữ đang render. Kết quả được escape như mọi giá trị khác. */
  t: (key: MessageKey, options: Handlebars.HelperOptions) => t(options.data.lang, key, options.hash),
  time: (ms: number) => {
    const iso = new Date(ms).toISOString()
    return new hbs.SafeString(`<time datetime="${iso}">${iso.slice(0, 16).replace('T', ' ')} UTC</time>`)
  },
})

const load = (dir: string) =>
  readdirSync(join(VIEWS, dir))
    .filter((f) => f.endsWith('.hbs'))
    .map((f) => [basename(f, '.hbs'), readFileSync(join(VIEWS, dir, f), 'utf8')] as const)

for (const [name, source] of load('partials')) hbs.registerPartial(name, source)
const partials = new Map(load('partials').map(([name, source]) => [name, hbs.compile(source)]))
const pages = new Map(load('pages').map(([name, source]) => [name, hbs.compile(source)]))
const layout = hbs.compile(readFileSync(join(VIEWS, 'layout.hbs'), 'utf8'))

/** Cách hiển thị của một trang: ngôn ngữ và giao diện sáng tối. */
export interface Look {
  lang: Lang
  theme: Theme
  /** Trang công khai: trình duyệt này có phiên đăng nhập, nên menu dẫn thẳng vào ứng dụng. */
  signedIn?: boolean
  /** Máy chủ còn cho tạo tài khoản, nên trang công khai có nút đăng ký. */
  canRegister?: boolean
}

export const renderPartial = (name: string, lang: Lang, data: object) => partials.get(name)!(data, { data: { lang } })

export function renderPage(name: string, { lang, theme, signedIn, canRegister }: Look, data: { title: string } & Record<string, unknown>) {
  const options = { data: { lang } }
  const view = { ...data, signedIn, canRegister, languages: languages(lang) }
  return layout(
    {
      ...view,
      htmlLang: htmlLang(lang),
      dir: direction(lang),
      theme: theme === 'system' ? null : theme,
      // Dấu < phải được mã hoá để nội dung không đóng được thẻ script.
      messages: JSON.stringify(clientMessages(lang)).replaceAll('<', '\\u003c'),
      body: pages.get(name)!(view, options),
    },
    options,
  )
}
