import { Hono, type Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { templateUrl } from '../excel.js'
import { t, type MessageKey } from '../i18n.js'
import { MAX_PARTICIPANTS } from '../schemas.js'
import { renderPage } from '../views.js'
import { currentUser, joinUrl, origin, publicLook, userLook, type Env, type Services } from './context.js'

export function pageRoutes({ config, auth, quizzes, rooms, live }: Services) {
  const pages = new Hono<Env>()

  // ---- Kênh công khai ----

  pages.get('/', (c) => {
    const code = c.req.query('code')?.replace(/\s/g, '') // Mã hiện trên màn hình có dấu cách ở giữa.
    if (code) return c.redirect(`/p/${encodeURIComponent(code.toUpperCase())}`)
    return c.html(renderPage('home', publicLook(c), { title: 'Qining' }))
  })

  pages.get('/p/:code', async (c) => {
    const room = await rooms.byCode(c.req.param('code'))
    return c.html(
      renderPage('play', publicLook(c, room.language), {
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
      if (mode === 'register' && !config.allowRegistration) return c.redirect('/login')
      const look = publicLook(c)
      const title = t(look.lang, `auth.${mode}`)
      return c.html(renderPage('auth', look, { title, register: mode === 'register', script: 'admin' }))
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

  /** Trang quản trị, theo ngôn ngữ và giao diện trong cấu hình của người dùng. */
  const admin = (c: Context<Env>, name: string, title: { key: MessageKey } | string, data: object = {}) => {
    const { user } = c.var
    const look = userLook(c, user)
    const text = typeof title === 'string' ? title : t(look.lang, title.key)
    return c.html(renderPage(name, look, { script: 'admin', ...data, title: text, user, path: c.req.path }))
  }

  pages.get('/admin', async (c) =>
    admin(c, 'dashboard', { key: 'dashboard.title' }, { quizzes: await quizzes.list(c.var.user.id) }),
  )

  pages.get('/admin/import', (c) =>
    admin(c, 'import', { key: 'import.title' }, { templateUrl: templateUrl(c.var.user.settings.language), script: 'import' }),
  )

  pages.get('/admin/rooms', async (c) => {
    const { id, settings } = c.var.user
    return admin(c, 'rooms', { key: 'nav.rooms' }, {
      rooms: (await rooms.list(id)).map((r) => ({
        ...r,
        ended: r.status === 'ended',
        waiting: r.status === 'lobby',
        trackingLabel: t(settings.language, `room.${r.tracking}`),
      })),
    })
  })

  pages.get('/admin/account', async (c) =>
    admin(c, 'account', { key: 'account.title' }, { profile: await auth.profile(c.var.user.id), script: 'account' }),
  )

  pages.get('/admin/settings', (c) =>
    admin(c, 'settings', { key: 'settings.title' }, {
      settings: c.var.user.settings,
      maxParticipants: MAX_PARTICIPANTS,
      script: 'settings',
    }),
  )

  pages.get('/admin/integration', (c) =>
    admin(c, 'integration', { key: 'integration.title' }, { origin: origin(c, config) }),
  )

  const editor = (c: Context<Env>, title: { key: MessageKey } | string, quiz: object) =>
    admin(c, 'editor', title, { quiz, script: 'editor' })

  pages.get('/admin/quizzes/new', (c) => editor(c, { key: 'editor.new' }, { questions: [] }))

  pages.get('/admin/quizzes/:id', async (c) => {
    const quiz = await quizzes.get(c.var.user.id, c.req.param('id'))
    return editor(c, quiz.title, quiz)
  })

  pages.get('/admin/quizzes/:id/room', async (c) =>
    admin(c, 'room', { key: 'room.title' }, {
      quiz: await quizzes.get(c.var.user.id, c.req.param('id')),
      roomLimit: c.var.user.settings.maxParticipants,
      maxParticipants: MAX_PARTICIPANTS,
      script: 'room',
    }),
  )

  pages.get('/admin/rooms/:id', async (c) => {
    const { user } = c.var
    const room = await rooms.owned(user.id, c.req.param('id'))
    const state = await live.hostHtml(room, user.settings.language, { personId: c.req.query('participant') })
    return admin(c, 'host', room.title, {
      room,
      ended: room.status === 'ended',
      joinUrl: joinUrl(c, config, room.code),
      state,
      script: 'host',
    })
  })

  return pages
}
