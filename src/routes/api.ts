import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { z } from 'zod'
import { RateLimiter } from '../auth.js'
import { resultsCsv } from '../csv.js'
import { AppError } from '../errors.js'
import { MAX_FILE_BYTES, XLSX_TYPE, readQuizzes } from '../excel.js'
import type { Room } from '../rooms.js'
import * as schemas from '../schemas.js'
import {
  LOGIN_COOKIE,
  apiLang,
  bearer,
  clientIp,
  joinUrl,
  origin,
  readBody,
  requireUser,
  type Env,
  type Services,
} from './context.js'

const IMPORT_PATH = '/api/quizzes/import'

export function apiRoutes({ config, auth, quizzes, rooms, live }: Services) {
  const api = new Hono<Env>()
  const loginLimit = new RateLimiter(10, 15 * 60_000)
  const passwordLimit = new RateLimiter(10, 15 * 60_000)
  const registerLimit = new RateLimiter(30, 60 * 60_000)
  // Đủ rộng cho cả hội trường dùng chung một địa chỉ mạng, nhưng chặn được script tạo người tham gia hàng loạt.
  const joinLimit = new RateLimiter(300, 60_000)

  const limitTo = (maxSize: number) =>
    bodyLimit({
      maxSize,
      onError: () => {
        throw new AppError(413, 'error.too_large')
      },
    })
  const jsonLimit = limitTo(512 * 1024)
  const excelLimit = limitTo(MAX_FILE_BYTES)
  api.use((c, next) => (c.req.path === IMPORT_PATH ? excelLimit : jsonLimit)(c, next))
  api.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })

  // ---- Tài khoản ----

  const signIn = async (c: Context, userId: string) => {
    const { token, maxAge } = await auth.startLogin(userId)
    setCookie(c, LOGIN_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: origin(c, config).startsWith('https:'),
      path: '/',
      maxAge,
    })
  }

  api.post('/auth/register', async (c) => {
    if (!config.allowRegistration) throw new AppError(403, 'error.registration_closed')
    registerLimit.hit(clientIp(c, config))
    const user = await auth.register(await readBody(c, schemas.registerSchema), apiLang(c))
    await signIn(c, user.id)
    return c.json(user, 201)
  })

  api.post('/auth/login', async (c) => {
    const { email, password } = await readBody(c, schemas.loginSchema)
    const key = `${clientIp(c, config)}|${email}`
    loginLimit.hit(key)
    const user = await auth.verify(email, password)
    loginLimit.clear(key)
    await signIn(c, user.id)
    return c.json(user)
  })

  api.post('/auth/logout', async (c) => {
    await readBody(c, z.object({}))
    const token = getCookie(c, LOGIN_COOKIE)
    if (token) await auth.endLogin(token)
    deleteCookie(c, LOGIN_COOKIE, { path: '/' })
    return c.body(null, 204)
  })

  // ---- Kênh công khai (không cần tài khoản) ----

  api.get('/public/rooms/:code', async (c) => {
    const room = await rooms.byCode(c.req.param('code'))
    return c.json({ code: room.code, title: room.title, tracking: room.tracking, status: room.status })
  })

  api.post('/public/rooms/:code/participants', async (c) => {
    const room = await rooms.byCode(c.req.param('code'))
    const input = await readBody(c, schemas.joinSchema)
    joinLimit.hit(`${clientIp(c, config)}|${room.id}`)
    return c.json(await rooms.join(room, input), 201)
  })

  const participant = async (c: Context) => {
    const room = await rooms.byCode(c.req.param('code')!)
    const token = bearer(c)
    const person = token && (await rooms.participantByToken(room.id, token))
    if (!person) throw new AppError(401, 'error.not_joined')
    return { room, token, person }
  }

  api.get('/public/rooms/:code/state', async (c) => {
    const { room, token } = await participant(c)
    return c.json(await live.playerJson(room, token))
  })

  api.post('/public/rooms/:code/answers', async (c) => {
    const { room, token, person } = await participant(c)
    await rooms.answer(room.id, person, token, await readBody(c, schemas.answerSchema))
    return c.json({ ok: true }, 201)
  })

  // ---- Kênh quản trị ----

  const user = requireUser(auth)
  api.use('/account', user)
  api.use('/account/*', user)
  api.use('/quizzes/*', user)
  api.use('/rooms/*', user)

  api.get('/account', async (c) => c.json(await auth.profile(c.var.user.id)))
  api.put('/account', async (c) => {
    const me = c.var.user
    const input = await readBody(c, schemas.profileSchema)
    if (input.email !== me.email) passwordLimit.hit(me.id)
    const updated = await auth.updateProfile(me, input)
    if (input.email !== me.email) passwordLimit.clear(me.id)
    return c.json(updated)
  })
  api.put('/account/password', async (c) => {
    const { currentPassword, newPassword } = await readBody(c, schemas.passwordSchema)
    const { id } = c.var.user
    passwordLimit.hit(id)
    await auth.changePassword(id, currentPassword, newPassword, getCookie(c, LOGIN_COOKIE))
    passwordLimit.clear(id)
    return c.body(null, 204)
  })
  api.get('/account/settings', (c) => c.json(c.var.user.settings))
  api.put('/account/settings', async (c) => {
    const settings = await readBody(c, schemas.settingsSchema)
    await auth.updateSettings(c.var.user.id, settings)
    return c.json(settings)
  })
  api.post('/account/api-key', async (c) => {
    await readBody(c, z.object({}))
    return c.json({ apiKey: await auth.rotateApiKey(c.var.user.id) }, 201)
  })

  api.get('/quizzes', async (c) => c.json(await quizzes.list(c.var.user.id)))
  api.post('/quizzes', async (c) =>
    c.json(await quizzes.create(c.var.user.id, await readBody(c, schemas.quizSchema)), 201),
  )
  // Gửi thẳng nội dung file. Content-Type này buộc trình duyệt hỏi CORS trước, nên cũng chặn CSRF như JSON.
  api.post('/quizzes/import', async (c) => {
    if (c.req.header('content-type') !== XLSX_TYPE) throw new AppError(415, 'error.excel_type')
    const inputs = readQuizzes(new Uint8Array(await c.req.arrayBuffer()))
    const ids = await quizzes.createMany(c.var.user.id, inputs)
    const created = inputs.map((q, i) => ({ id: ids[i], title: q.title, questionCount: q.questions.length }))
    return c.json({ quizzes: created }, 201)
  })
  api.get('/quizzes/:id', async (c) => c.json(await quizzes.get(c.var.user.id, c.req.param('id'))))
  api.put('/quizzes/:id', async (c) =>
    c.json(await quizzes.replace(c.var.user.id, c.req.param('id'), await readBody(c, schemas.quizSchema))),
  )
  api.delete('/quizzes/:id', async (c) => {
    await quizzes.remove(c.var.user.id, c.req.param('id'))
    return c.body(null, 204)
  })

  const roomJson = (c: Context, room: Room) => ({
    id: room.id,
    quizId: room.quiz_id,
    code: room.code,
    title: room.title,
    joinUrl: joinUrl(c, config, room.code),
    tracking: room.tracking,
    advance: room.advance,
    seconds: room.seconds,
    showAnswers: !!room.show_answers,
    maxParticipants: room.max_participants,
    status: room.status,
    currentIndex: room.current_index,
    total: room.questions.length,
    version: room.version,
  })

  api.post('/quizzes/:id/rooms', async (c) => {
    const quiz = await quizzes.get(c.var.user.id, c.req.param('id'))
    const { language, maxParticipants } = c.var.user.settings
    const input = await readBody(c, schemas.roomSchema)
    const room = await rooms.create(c.var.user.id, quiz, { language, ...input, maxParticipants: input.maxParticipants ?? maxParticipants })
    return c.json(roomJson(c, room), 201)
  })
  api.get('/rooms', async (c) => c.json(await rooms.list(c.var.user.id)))
  api.get('/rooms/:id', async (c) => c.json(roomJson(c, await rooms.owned(c.var.user.id, c.req.param('id')))))
  api.delete('/rooms/:id', async (c) => {
    await rooms.remove(c.var.user.id, c.req.param('id'))
    return c.body(null, 204)
  })

  for (const action of ['advance', 'end'] as const) {
    api.post(`/rooms/:id/${action}`, async (c) => {
      const room = await rooms.owned(c.var.user.id, c.req.param('id'))
      const { version } = await readBody(c, schemas.advanceSchema)
      return c.json(roomJson(c, await rooms[action](room.id, version)))
    })
  }

  api.get('/rooms/:id/results', async (c) => {
    const room = await rooms.owned(c.var.user.id, c.req.param('id'))
    return c.json({ room: roomJson(c, room), results: await rooms.results(room) })
  })
  api.get('/rooms/:id/results.csv', async (c) => {
    const room = await rooms.owned(c.var.user.id, c.req.param('id'))
    c.header('Content-Type', 'text/csv; charset=utf-8')
    c.header('Content-Disposition', `attachment; filename="qining-${room.code}.csv"`)
    return c.body(resultsCsv(room, await rooms.results(room), c.var.user.settings.language))
  })

  api.all('*', () => {
    throw new AppError(404, 'error.api')
  })
  return api
}
