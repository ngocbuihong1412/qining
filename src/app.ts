import { serveStatic } from '@hono/bun'
import { Hono, type Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { AuthService } from './auth.js'
import type { Config } from './config.js'
import type { DB } from './db.js'
import { AppError, errorMessage } from './errors.js'
import { XLSX_TYPE } from './excel.js'
import { t, type Lang, type MessageKey } from './i18n.js'
import { Live } from './live.js'
import { QuizService } from './quizzes.js'
import { RoomService } from './rooms.js'
import { apiRoutes } from './routes/api.js'
import { apiLang, publicLook, type Services } from './routes/context.js'
import { docsRoutes } from './routes/docs.js'
import { pageRoutes } from './routes/pages.js'
import { wsRoutes } from './routes/ws.js'
import { ROOT, renderPage } from './views.js'

export function createApp(db: DB, config: Config) {
  const rooms = new RoomService(db, config.revealSeconds)
  const services: Services = {
    config,
    auth: new AuthService(db),
    quizzes: new QuizService(db),
    rooms,
    live: new Live(rooms),
  }

  const csp = (ancestors: string) =>
    `default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ${ancestors}`
  const adminCsp = csp("'none'")
  const publicCsp = csp(["'self'", ...config.embedOrigins].join(' '))

  const app = new Hono<{ Variables: { canRegister: boolean } }>()
  app.use(async (c, next) => {
    c.set('canRegister', config.allowRegistration)
    await next()
    // Phản hồi nâng cấp WebSocket không có header để ghi thêm.
    if (c.req.path.startsWith('/ws/')) return
    c.header('Content-Security-Policy', c.req.path.startsWith('/p/') ? publicCsp : adminCsp)
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'same-origin')
  })

  app.get('/healthz', (c) => c.text('ok'))
  app.use('/public/*', serveStatic({ root: ROOT, mimes: { xlsx: XLSX_TYPE } }))
  app.route('/api', apiRoutes(services))
  app.route('/ws', wsRoutes(services))
  app.route('/docs', docsRoutes())
  app.route('/', pageRoutes(services))

  const errorPage = (c: Context, title: MessageKey, message: string, status: ContentfulStatusCode) => {
    const look = publicLook(c)
    return c.html(renderPage('error', look, { title: t(look.lang, title), message, status }), status)
  }
  app.notFound((c) => errorPage(c, 'error.not_found_title', t(publicLook(c).lang, 'error.page'), 404))
  app.onError((err, c) => {
    const known = err instanceof AppError
    if (!known) console.error(err)
    const status = known ? err.status : 500
    const { path, params, details }: AppError['extra'] = known ? err.extra : {}
    const message = (lang: Lang) => errorMessage(lang, known ? err.key : 'error.server', params)
    if (/^\/(api|ws)\//.test(c.req.path)) {
      const lang = apiLang(c)
      return c.json({ error: { message: message(lang), path, details: details?.(lang) } }, status)
    }
    return errorPage(c, 'error.title', message(publicLook(c).lang), status)
  })

  return { app, services }
}
