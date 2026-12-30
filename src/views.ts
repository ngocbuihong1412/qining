import { readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import Handlebars from 'handlebars'

// src/ và dist/ đều nằm ngay dưới thư mục gốc, nên đường dẫn này đúng cho cả hai.
export const ROOT = join(import.meta.dirname, '..')
const VIEWS = join(ROOT, 'views')

const hbs = Handlebars.create()
hbs.registerHelper({
  eq: (a: unknown, b: unknown) => a === b,
  inc: (n: number) => n + 1,
  json: (value: unknown) => JSON.stringify(value),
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

export const renderPartial = (name: string, data: object) => partials.get(name)!(data)

export const renderPage = (name: string, data: { title: string } & Record<string, unknown>) =>
  layout({ ...data, body: pages.get(name)!(data) })
