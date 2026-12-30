import { Database } from 'bun:sqlite'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config.js'
import { start } from '../src/server.js'

const dir = mkdtempSync(join(tmpdir(), 'qining-'))
const databasePath = join(dir, 'test.db')
const config = { ...loadConfig({}), port: 0, databasePath, revealSeconds: 0.2 }
let server: Awaited<ReturnType<typeof start>>
let base: string
let cookie: string

beforeAll(async () => {
  server = await start(config)
  base = `http://127.0.0.1:${server.port}`
  cookie = await register('host@example.com')
})
afterAll(async () => {
  await server.stop()
  rmSync(dir, { recursive: true })
})

async function call(method: string, path: string, opts: { body?: unknown; auth?: string; cookie?: string } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(opts.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(opts.auth ? { authorization: `Bearer ${opts.auth}` } : {}),
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  })
  const text = await res.text()
  let data: any = text
  try {
    data = JSON.parse(text)
  } catch {}
  return { status: res.status, data, headers: res.headers }
}
const asHost = (method: string, path: string, body?: unknown) => call(method, path, { body, cookie })

async function register(email: string) {
  const res = await call('POST', '/api/auth/register', { body: { name: 'Lan', email, password: 'mat-khau-dai' } })
  expect(res.status).toBe(201)
  return res.headers.get('set-cookie')!.split(';')[0]!
}

const QUIZ = {
  title: 'Khởi động',
  questions: [
    { type: 'single', text: 'Thủ đô?', options: [{ text: 'Huế' }, { text: 'Hà Nội', correct: true }] },
    {
      type: 'multiple',
      text: 'Số chẵn?',
      options: [{ text: '2', correct: true }, { text: '3' }, { text: '4', correct: true }],
    },
    { type: 'open', text: 'Bạn nghĩ gì?', sampleAnswer: 'Tuỳ bạn' },
  ],
}

async function openRoom(settings: object = {}) {
  const quiz = (await asHost('POST', '/api/quizzes', QUIZ)).data
  const res = await asHost('POST', `/api/quizzes/${quiz.id}/rooms`, settings)
  expect(res.status).toBe(201)
  return res.data
}
async function join_(code: string, name: string) {
  const res = await call('POST', `/api/public/rooms/${code}/participants`, { body: { name, role: 'Kế toán' } })
  expect(res.status).toBe(201)
  return res.data.token as string
}
const advance = async (room: any) => {
  const { version } = (await asHost('GET', `/api/rooms/${room.id}`)).data
  return asHost('POST', `/api/rooms/${room.id}/advance`, { version })
}
const state = async (code: string, token: string) =>
  (await call('GET', `/api/public/rooms/${code}/state`, { auth: token })).data
const answer = (code: string, token: string, body: object) =>
  call('POST', `/api/public/rooms/${code}/answers`, { auth: token, body })

/** Mở WebSocket và chờ tin nhắn thoả điều kiện. */
function socket(path: string, headers: Record<string, string> = {}, hello?: object) {
  const ws = new WebSocket(base.replace('http', 'ws') + path, { headers })
  const messages: any[] = []
  const waiting: (() => void)[] = []
  ws.onopen = () => hello && ws.send(JSON.stringify(hello))
  ws.onmessage = (e) => {
    messages.push(JSON.parse(String(e.data)))
    waiting.forEach((w) => w())
  }
  return {
    ws,
    messages,
    until: (match: (m: any) => boolean) =>
      new Promise<any>((resolve) => {
        const check = () => {
          const found = messages.find(match)
          if (found) resolve(found)
        }
        waiting.push(check)
        check()
      }),
  }
}

test('đăng nhập: sai mật khẩu bị từ chối, đăng xuất huỷ phiên', async () => {
  const wrong = await call('POST', '/api/auth/login', { body: { email: 'host@example.com', password: 'sai' } })
  expect(wrong.status).toBe(401)
  const ok = await call('POST', '/api/auth/login', { body: { email: 'HOST@example.com ', password: 'mat-khau-dai' } })
  expect(ok.status).toBe(200)
  const session = ok.headers.get('set-cookie')!.split(';')[0]!
  await call('POST', '/api/auth/logout', { cookie: session, body: {} })
  expect((await call('GET', '/api/quizzes', { cookie: session })).status).toBe(401)
})

test('thử sai mật khẩu quá nhiều lần thì bị chặn', async () => {
  const attempt = () => call('POST', '/api/auth/login', { body: { email: 'x@example.com', password: 'sai' } })
  const statuses = []
  for (let i = 0; i < 11; i++) statuses.push((await attempt()).status)
  expect(statuses.at(-2)).toBe(401)
  expect(statuses.at(-1)).toBe(429)
})

test('người khác không đọc, sửa hay điều khiển được nội dung của mình', async () => {
  const room = await openRoom()
  const other = await register('other@example.com')
  for (const [method, path, body] of [
    ['GET', `/api/quizzes/${room.quizId}`],
    ['PUT', `/api/quizzes/${room.quizId}`, QUIZ],
    ['DELETE', `/api/quizzes/${room.quizId}`],
    ['GET', `/api/rooms/${room.id}/results`],
    ['POST', `/api/rooms/${room.id}/advance`, { version: 0 }],
    ['DELETE', `/api/rooms/${room.id}`],
  ] as const) {
    expect((await call(method, path, { body, cookie: other })).status, `${method} ${path}`).toBe(404)
  }
})

test('kiểm tra dữ liệu bộ câu hỏi và chỉ ra câu bị lỗi', async () => {
  const twoCorrect = { type: 'single', text: 'A?', options: [{ text: '1', correct: true }, { text: '2', correct: true }] }
  const res = await asHost('POST', '/api/quizzes', { title: 'x', questions: [QUIZ.questions[0], twoCorrect] })
  expect(res.status).toBe(422)
  expect(res.data.error.path.slice(0, 2)).toEqual(['questions', 1])
  const form = await fetch(`${base}/api/quizzes`, { method: 'POST', headers: { cookie }, body: 'title=x' })
  expect(form.status).toBe(415)
})

test('phải có tên và chức vụ mới vào được phòng', async () => {
  const room = await openRoom()
  const res = await call('POST', `/api/public/rooms/${room.code}/participants`, { body: { name: 'An', role: ' ' } })
  expect(res.status).toBe(422)
  expect((await call('GET', `/api/public/rooms/${room.code}/state`)).status).toBe(401)
})

test('ẩn danh: trọn một lượt chơi, mỗi câu một lần, không lưu danh tính', async () => {
  const room = await openRoom()
  const [an, binh] = [await join_(room.code, 'An'), await join_(room.code, 'Bình')]
  await advance(room)

  const open = await state(room.code, an)
  expect(open.question.options).toEqual([{ id: 'A', text: 'Huế' }, { id: 'B', text: 'Hà Nội' }])
  expect(open.result).toBeNull()
  // Chủ phòng cũng chưa thấy thống kê khi câu còn mở.
  expect((await asHost('GET', `/api/rooms/${room.id}/results`)).data.results).toEqual([])

  const q1 = open.question.id
  expect((await answer(room.code, an, { questionId: q1, choices: ['A', 'B'] })).status).toBe(422)
  expect((await answer(room.code, an, { questionId: q1, choices: ['Z'] })).status).toBe(422)
  const both = await Promise.all([1, 2].map(() => answer(room.code, an, { questionId: q1, choices: ['B'] })))
  expect(both.map((r) => r.status).sort()).toEqual([201, 409])
  await answer(room.code, binh, { questionId: q1, choices: ['A'] })

  await advance(room)
  expect((await answer(room.code, an, { questionId: q1, choices: ['B'] })).status).toBe(409)
  const shown = await state(room.code, an)
  expect(shown.result.options.map((o: any) => [o.count, o.percent, o.correct])).toEqual([[1, 50, false], [1, 50, true]])

  await advance(room)
  const q2 = (await state(room.code, an)).question.id
  await answer(room.code, an, { questionId: q2, choices: ['C', 'A'] })
  await answer(room.code, binh, { questionId: q2, choices: ['A'] })
  await advance(room)
  await advance(room)
  const q3 = (await state(room.code, an)).question.id
  await answer(room.code, an, { questionId: q3, text: '=HYPERLINK("x")' })
  await advance(room)
  expect((await advance(room)).data.status).toBe('ended')

  const { results } = (await asHost('GET', `/api/rooms/${room.id}/results`)).data
  expect(results.map((r: any) => [r.answered, r.correct, r.people])).toEqual([[2, 1, null], [2, 1, null], [1, 0, null]])

  const raw = new Database(databasePath, { readonly: true })
  const rows = raw.prepare('select * from answers where room_id = ?').all(room.id) as any[]
  raw.close()
  expect(rows).toHaveLength(5)
  expect(rows.every((r) => r.participant_id === null)).toBe(true)

  const csv = (await asHost('GET', `/api/rooms/${room.id}/results.csv`)).data as string
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  expect(csv).not.toContain('Bình')
  expect((await call('POST', `/api/public/rooms/${room.code}/participants`, { body: { name: 'C', role: 'c' } })).status).toBe(409)
})

test('rõ ràng: chủ phòng thấy từng người, người tham gia thì không', async () => {
  const room = await openRoom({ tracking: 'identified' })
  const an = await join_(room.code, 'An')
  await join_(room.code, 'Bình')
  await advance(room)
  await answer(room.code, an, { questionId: (await state(room.code, an)).question.id, choices: ['B'] })
  await advance(room)

  const { results } = (await asHost('GET', `/api/rooms/${room.id}/results`)).data
  expect(results[0].people).toEqual([
    { name: 'An', role: 'Kế toán', answered: true, answer: 'B', correct: true },
    { name: 'Bình', role: 'Kế toán', answered: false, answer: '', correct: null },
  ])
  const player = socket(`/ws/play/${room.code}`, {}, { type: 'hello', token: an })
  const shown = await player.until((m) => m.type === 'state')
  expect(shown.html).toContain('Bạn trả lời đúng')
  expect(shown.html).not.toContain('Bình')
  player.ws.close()
})

test('hai lệnh chuyển câu trùng nhau không nhảy qua câu', async () => {
  const room = await openRoom()
  const results = await Promise.all(
    [1, 2].map(() => asHost('POST', `/api/rooms/${room.id}/advance`, { version: 0 })),
  )
  expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  expect((await asHost('GET', `/api/rooms/${room.id}`)).data).toMatchObject({ status: 'question', currentIndex: 0 })
})

test('mặc định là 60 giây và chế độ tự chuyển đi hết các câu', async () => {
  const room = await openRoom({ advance: 'auto' })
  expect(room.seconds).toBe(60)
  const token = await join_(room.code, 'An')
  await advance(room)
  expect((await state(room.code, token)).remainingMs).toBeGreaterThan(58_000)

  const fast = await openRoom({ advance: 'auto', seconds: 5 })
  const player = socket(`/ws/play/${fast.code}`, {}, { type: 'hello', token: await join_(fast.code, 'An') })
  await player.until((m) => m.type === 'state')
  await advance(fast)
  await player.until((m) => m.html?.includes('Câu 1/3') && m.html.includes('Bạn chưa trả lời'))
  await player.until((m) => m.html?.includes('Câu 2/3'))
  await advance(fast) // chủ phòng đóng sớm câu 2, đồng hồ cũ không được đóng tiếp câu 3
  const third = await player.until((m) => m.html?.includes('Câu 3/3'))
  expect(third.remainingMs).toBeGreaterThan(4500)
  await advance(fast)
  await player.until((m) => m.html?.includes('Đã hết câu hỏi'))
  player.ws.close()
}, 15_000)

test('sửa hay xoá bộ câu hỏi không ảnh hưởng phòng đang mở', async () => {
  const room = await openRoom()
  await asHost('DELETE', `/api/quizzes/${room.quizId}`)
  expect((await advance(room)).data).toMatchObject({ status: 'question', total: 3, quizId: null })
})

test('websocket: chủ phòng thấy người vào, nội dung được escape, origin lạ bị chặn', async () => {
  const room = await openRoom()
  const host = socket(`/ws/host/${room.id}`, { cookie, origin: base })
  await host.until((m) => m.type === 'state')
  await join_(room.code, '<img src=x>')
  const presence = await host.until((m) => m.people?.includes('&lt;img'))
  expect(presence.people).not.toContain('<img')
  await asHost('DELETE', `/api/rooms/${room.id}`)
  await host.until((m) => m.type === 'gone')

  const other = await openRoom()
  const headers = { cookie, origin: 'https://evil.example' }
  expect((await fetch(`${base}/ws/host/${other.id}`, { headers })).status).toBe(403)
  const evil = socket(`/ws/host/${other.id}`, headers)
  const opened = await new Promise<boolean>((r) => {
    evil.ws.addEventListener('open', () => r(true))
    evil.ws.addEventListener('close', () => r(false))
  })
  expect(opened).toBe(false)

  const stranger = socket(`/ws/play/${other.code}`, {}, { type: 'hello', token: 'sai' })
  expect(await new Promise<number>((r) => stranger.ws.addEventListener('close', (e) => r(e.code)))).toBe(4401)
})

test('rõ ràng: chủ phòng thấy đúng sai ngay khi câu còn mở, ẩn danh thì không', async () => {
  const room = await openRoom({ tracking: 'identified' })
  const [an, binh] = [await join_(room.code, 'An'), await join_(room.code, 'Bình')]
  await advance(room)
  const host = socket(`/ws/host/${room.id}`, { cookie, origin: base })
  const first = await host.until((m) => m.type === 'state')
  expect(first.html).toContain('data-roster')
  expect(first.html.match(/Chưa trả lời/g)).toHaveLength(2)

  const questionId = (await state(room.code, an)).question.id
  await answer(room.code, an, { questionId, choices: ['B'] })
  const live = await host.until((m) => m.roster?.includes('Đúng'))
  expect(live.version).toBe(first.version)
  expect(live.roster).toContain('Chưa trả lời')
  await answer(room.code, binh, { questionId, choices: ['A'] })
  await host.until((m) => m.roster?.includes('Sai'))
  host.ws.close()
  // Người tham gia vẫn không nhận được đáp án hay tên người khác khi câu còn mở.
  const player = socket(`/ws/play/${room.code}`, {}, { type: 'hello', token: an })
  const seen = await player.until((m) => m.type === 'state')
  expect(seen.html).not.toMatch(/Bình|Đáp án đúng|Bạn trả lời đúng/)
  player.ws.close()

  const anonymous = await openRoom()
  await join_(anonymous.code, 'An')
  await advance(anonymous)
  const hidden = socket(`/ws/host/${anonymous.id}`, { cookie, origin: base })
  expect((await hidden.until((m) => m.type === 'state')).html).not.toContain('data-roster')
  expect((await hidden.until((m) => m.type === 'presence')).roster).toBeNull()
  hidden.ws.close()
})

test('websocket: người rời phòng không còn được tính là đang có mặt', async () => {
  const room = await openRoom()
  const host = socket(`/ws/host/${room.id}`, { cookie, origin: base })
  const player = socket(`/ws/play/${room.code}`, {}, { type: 'hello', token: await join_(room.code, 'An') })
  await host.until((m) => m.type === 'presence' && m.online === 1)
  host.messages.length = 0
  player.ws.close()
  await host.until((m) => m.type === 'presence' && m.online === 0)
  host.ws.close()
})

test('khoá API dùng được thay cookie, khoá cũ hết hiệu lực khi tạo khoá mới', async () => {
  const first = (await asHost('POST', '/api/account/api-key', {})).data.apiKey
  expect((await call('GET', '/api/quizzes', { auth: first })).status).toBe(200)
  await asHost('POST', '/api/account/api-key', {})
  expect((await call('GET', '/api/quizzes', { auth: first })).status).toBe(401)
})

test('máy chủ khởi động lại thì đồng hồ vẫn chạy tiếp', async () => {
  const path = join(dir, 'restart.db')
  let s = await start({ ...config, databasePath: path })
  const user = await s.services.auth.register({ name: 'A', email: 'a@example.com', password: 'mat-khau-dai' })
  const quiz = await s.services.quizzes.create(user.id, {
    title: 'x',
    description: '',
    questions: [{ type: 'open', text: 'y', options: [], sampleAnswer: '' }],
  })
  const room = await s.services.rooms.create(user.id, quiz, { tracking: 'anonymous', advance: 'auto', seconds: 1 })
  await s.services.rooms.advance(room.id, 0)
  await s.stop()
  s = await start({ ...config, databasePath: path })
  const deadline = Date.now() + 4000
  const status = async () => (await s.services.rooms.byId(room.id)).status
  while ((await status()) !== 'ended' && Date.now() < deadline) await Bun.sleep(50)
  expect(await status()).toBe('ended')
  await s.stop()
})
