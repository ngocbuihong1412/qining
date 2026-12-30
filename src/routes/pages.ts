import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { renderPage } from '../views.js'
import { currentUser, joinUrl, origin, type Env, type Services } from './context.js'

export function pageRoutes({ config, auth, quizzes, rooms, live }: Services) {
  const pages = new Hono<Env>()

  // ---- Kênh công khai ----

  pages.get('/', (c) => {
    const code = c.req.query('code')?.trim()
    if (code) return c.redirect(`/p/${encodeURIComponent(code.toUpperCase())}`)
    return c.html(renderPage('home', { title: 'Qining' }))
  })

  pages.get('/p/:code', async (c) => {
    const room = await rooms.byCode(c.req.param('code'))
    return c.html(
      renderPage('play', {
        title: room.title,
        room,
        identified: room.tracking === 'identified',
        ended: room.status === 'ended',
        script: 'play',
      }),
    )
  })

  // ---- Kênh quản trị ----

  for (const mode of ['login', 'register'] as const) {
    pages.get(`/${mode}`, async (c) => {
      if (await currentUser(c, auth)) return c.redirect('/admin')
      const register = mode === 'register'
      return c.html(renderPage('auth', { title: register ? 'Tạo tài khoản' : 'Đăng nhập', register, script: 'admin' }))
    })
  }

  const signedIn = createMiddleware<Env>(async (c, next) => {
    const user = await currentUser(c, auth)
    if (!user) return c.redirect('/login')
    c.set('user', user)
    c.header('Cache-Control', 'no-store')
    await next()
  })
  pages.use('/admin', signedIn)
  pages.use('/admin/*', signedIn)

  pages.get('/admin', async (c) => {
    const user = c.var.user
    const [quizList, roomList] = await Promise.all([quizzes.list(user.id), rooms.list(user.id)])
    return c.html(
      renderPage('dashboard', {
        title: 'Bộ câu hỏi',
        user,
        quizzes: quizList,
        rooms: roomList.map((r) => ({ ...r, ended: r.status === 'ended', waiting: r.status === 'lobby' })),
        script: 'admin',
      }),
    )
  })

  pages.get('/admin/account', async (c) =>
    c.html(
      renderPage('account', {
        title: 'Tài khoản',
        user: c.var.user,
        profile: await auth.profile(c.var.user.id),
        script: 'account',
      }),
    ),
  )

  pages.get('/admin/integration', (c) =>
    c.html(
      renderPage('integration', { title: 'Tích hợp', user: c.var.user, origin: origin(c, config), script: 'admin' }),
    ),
  )

  pages.get('/admin/quizzes/new', (c) =>
    c.html(renderPage('editor', { title: 'Bộ câu hỏi mới', user: c.var.user, quiz: { questions: [] }, script: 'editor' })),
  )

  pages.get('/admin/quizzes/:id', async (c) => {
    const quiz = await quizzes.get(c.var.user.id, c.req.param('id'))
    return c.html(renderPage('editor', { title: quiz.title, user: c.var.user, quiz, script: 'editor' }))
  })

  pages.get('/admin/rooms/:id', async (c) => {
    const room = await rooms.owned(c.var.user.id, c.req.param('id'))
    return c.html(
      renderPage('host', {
        title: room.title,
        user: c.var.user,
        room,
        ended: room.status === 'ended',
        joinUrl: joinUrl(c, config, room.code),
        state: await live.hostHtml(room, { personId: c.req.query('participant') }),
        script: 'host',
      }),
    )
  })

  return pages
}
