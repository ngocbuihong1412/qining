import { Hono } from 'hono'
import { docMenu, docPage, searchDocs } from '../docs.js'
import { AppError } from '../errors.js'
import { t } from '../i18n.js'
import { renderPage } from '../views.js'
import { publicLook } from './context.js'

/** Tài liệu công khai, không cần đăng nhập. */
export function docsRoutes() {
  const docs = new Hono()

  docs.get('/:slug{.*}?', (c) => {
    const look = publicLook(c)
    const { lang } = look
    const slug = c.req.param('slug') ?? ''
    const q = c.req.query('q')?.trim().slice(0, 100)
    if (q) {
      return c.html(
        renderPage('docs', look, { title: t(lang, 'docs.title'), q, found: searchDocs(lang, q), menu: docMenu(lang), script: 'docs' }),
      )
    }
    const doc = docPage(lang, slug)
    if (!doc) throw new AppError(404, 'error.page')
    // Bản tiếng Anh luôn đọc từ trái sang phải, kể cả khi giao diện là tiếng Ả Rập.
    const content = doc.page.fallback ? { lang: 'en', dir: 'ltr' } : null
    const title = slug ? `${doc.page.title} · ${t(lang, 'docs.title')}` : t(lang, 'docs.title')
    return c.html(renderPage('docs', look, { title, ...doc, content, menu: docMenu(lang, slug), script: 'docs' }))
  })

  return docs
}
