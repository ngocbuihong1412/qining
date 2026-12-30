import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { AuthService } from './auth.js'
import type { Config } from './config.js'
import type { DB } from './db.js'
import { AppError } from './errors.js'
import { Live } from './live.js'
import { QuizService } from './quizzes.js'
import { RoomService } from './rooms.js'
import { apiRoutes } from './routes/api.js'
import type { Services } from './routes/context.js'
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

  const app = new Hono()
  app.use(async (c, next) => {
    await next()
    // Phản hồi nâng cấp WebSocket không có header để ghi thêm.
    if (c.req.path.startsWith('/ws/')) return
    c.header('Content-Security-Policy', c.req.path.startsWith('/p/') ? publicCsp : adminCsp)
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'same-origin')
  })

  app.get('/healthz', (c) => c.text('ok'))
  app.use('/public/*', serveStatic({ root: ROOT }))
  app.route('/api', apiRoutes(services))
  app.route('/ws', wsRoutes(services))
  app.route('/', pageRoutes(services))

  app.notFound((c) => c.html(renderPage('error', { title: 'Không tìm thấy', message: 'Trang này không tồn tại.' }), 404))
  app.onError((err, c) => {
    const known = err instanceof AppError
    if (!known) console.error(err)
    const status = known ? err.status : 500
    const message = known ? err.message : 'Máy chủ gặp lỗi. Hãy thử lại sau ít phút.'
    if (/^\/(api|ws)\//.test(c.req.path)) {
      return c.json({ error: { message, path: known ? err.path : undefined } }, status)
    }
    return c.html(renderPage('error', { title: 'Có lỗi', message }), status)
  })

  return { app, services }
}
