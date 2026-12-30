import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Marked, type Token } from 'marked'
import { DEFAULT_LANG, LANGS, type Lang } from './i18n.js'
import { ROOT } from './views.js'

/**
 * Tài liệu là các file markdown trong docs/<ngôn ngữ>/, theo cách tổ chức của GitBook:
 * SUMMARY.md là mục lục, README.md là trang đầu. Trang chưa dịch thì hiện bản tiếng Anh.
 */
export interface DocPage {
  slug: string
  title: string
  group: string
  html: string
  headings: { id: string; text: string; sub: boolean }[]
  /** Chữ trơn của trang, để tìm kiếm. */
  text: string
  /** Đang hiện bản tiếng Anh vì chưa có bản dịch. */
  fallback: boolean
}

const urlOf = (slug: string) => (slug ? `/docs/${slug}` : '/docs')
const slugOf = (file: string) => file.replace(/^\.\//, '').replace(/\.md$/, '').replace(/^README$/, '')
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase()

/** Cùng quy tắc tạo id với GitHub, nên link tới một mục chạy đúng ở cả hai nơi. */
const anchor = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')

const plain = (tokens: Token[] = []): string =>
  tokens
    .map((token) => {
      if (token.type === 'table') return [...token.header, ...token.rows.flat()].map((c) => plain(c.tokens)).join(' ')
      if (token.type === 'list') return token.items.map((item: Token) => plain('tokens' in item ? item.tokens : [])).join(' ')
      if ('tokens' in token && token.tokens) return plain(token.tokens)
      return 'text' in token ? token.text : ' '
    })
    .join('')

function render(source: string, slug: string) {
  const headings: DocPage['headings'] = []
  const used = new Map<string, number>()
  const folder = slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/') + 1) : ''
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const text = plain(tokens)
        const base = anchor(text)
        const seen = used.get(base) ?? 0
        used.set(base, seen + 1)
        const id = seen ? `${base}-${seen}` : base
        if (depth === 2 || depth === 3) headings.push({ id, text, sub: depth === 3 })
        return `<h${depth} id="${escapeHtml(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`
      },
      link({ href, tokens }) {
        // Trong file, link trỏ tới file .md khác để đọc được cả trên GitHub.
        const local = href.match(/^(?![a-z]+:|\/|#)([^#]+\.md)(#.*)?$/i)
        const url = local ? urlOf(slugOf(new URL(folder + local[1], 'http://docs/').pathname.slice(1))) + (local[2] ?? '') : href
        return `<a href="${escapeHtml(url)}">${this.parser.parseInline(tokens)}</a>`
      },
      table(token) {
        const cells = (row: typeof token.header, tag: string) =>
          `<tr>${row.map((cell) => `<${tag}>${this.parser.parseInline(cell.tokens)}</${tag}>`).join('')}</tr>`
        const body = token.rows.map((row) => cells(row, 'td')).join('')
        return `<div class="table-wrap"><table><thead>${cells(token.header, 'th')}</thead><tbody>${body}</tbody></table></div>\n`
      },
    },
  })
  const tokens = marked.lexer(source)
  const html = marked.parser(tokens)
  return { html, headings, text: tokens.map((token) => plain([token])).join(' ').replace(/\s+/g, ' ') }
}

function readSummary(lang: Lang) {
  const file = join(ROOT, 'docs', lang, 'SUMMARY.md')
  if (!existsSync(file)) return null
  const entries: { title: string; file: string; group: string }[] = []
  let group = ''
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    group = line.match(/^##\s+(.+)/)?.[1]?.trim() ?? group
    const [, title, path] = line.match(/^\s*[*-]\s+\[(.+)\]\((.+\.md)\)/) ?? []
    if (title && path) entries.push({ title, file: path, group })
  }
  return entries
}

function load(lang: Lang): DocPage[] {
  // Mục lục tiếng Anh quyết định có những trang nào. Bản dịch chỉ thay tên và nội dung.
  const own = new Map(readSummary(lang)?.map((e) => [e.file, e]))
  return readSummary(DEFAULT_LANG)!.map((entry) => {
    const translated = join(ROOT, 'docs', lang, entry.file)
    const fallback = !existsSync(translated)
    const slug = slugOf(entry.file)
    const source = readFileSync(fallback ? join(ROOT, 'docs', DEFAULT_LANG, entry.file) : translated, 'utf8')
    const { title, group } = own.get(entry.file) ?? entry
    return { slug, title, group, fallback, ...render(source, slug) }
  })
}

const docs = new Map(LANGS.map((lang) => [lang, load(lang)]))

/** Dữ liệu để dựng một trang tài liệu. undefined nếu không có trang này. */
export function docPage(lang: Lang, slug: string) {
  const pages = docs.get(lang)!
  const index = pages.findIndex((p) => p.slug === slug)
  const page = pages[index]
  if (!page) return undefined
  const link = (p: DocPage | undefined) => p && { title: p.title, url: urlOf(p.slug) }
  return { page, previous: link(pages[index - 1]), next: link(pages[index + 1]) }
}

export function docMenu(lang: Lang, current?: string) {
  const groups: { title: string; pages: { title: string; url: string; current: boolean }[] }[] = []
  for (const p of docs.get(lang)!) {
    if (groups.at(-1)?.title !== p.group) groups.push({ title: p.group, pages: [] })
    groups.at(-1)!.pages.push({ title: p.title, url: urlOf(p.slug), current: p.slug === current })
  }
  return groups
}

/** Tìm không phân biệt hoa thường và dấu. */
export function searchDocs(lang: Lang, query: string) {
  const wanted = fold(query)
  return docs.get(lang)!.flatMap((p) => {
    const text = p.text
    const at = fold(text).indexOf(wanted)
    if (at < 0 && !fold(p.title).includes(wanted)) return []
    // Bỏ dấu có thể làm lệch vài ký tự, chấp nhận được với một đoạn trích.
    const from = Math.max(0, at - 60)
    const excerpt = `${from ? '…' : ''}${text.slice(from, from + 180).trim()}${from + 180 < text.length ? '…' : ''}`
    return [{ title: p.title, url: urlOf(p.slug), excerpt }]
  })
}
