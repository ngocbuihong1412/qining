import { Database } from 'bun:sqlite'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { loadConfig } from '../src/config.js'
import { LANGS } from '../src/i18n.js'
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

/** Các bài kiểm tra chạy bằng tiếng Việt, trừ khi ghi rõ ngôn ngữ khác. */
async function call(
  method: string,
  path: string,
  opts: { body?: unknown; auth?: string; cookie?: string; lang?: string } = {},
) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'accept-language': opts.lang ?? 'vi',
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

async function register(email: string, lang?: string) {
  const res = await call('POST', '/api/auth/register', { lang, body: { name: 'Lan', email, password: 'mat-khau-dai' } })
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

/** Các bài kiểm tra cũ đi qua bước hiện đáp án, nên bật sẵn. Mặc định thật của API là tắt. */
async function openRoom(settings: object = {}) {
  const quiz = (await asHost('POST', '/api/quizzes', QUIZ)).data
  const res = await asHost('POST', `/api/quizzes/${quiz.id}/rooms`, { showAnswers: true, ...settings })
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
    { id: expect.any(String), name: 'An', role: 'Kế toán', answered: true, answer: 'B', correct: true },
    { id: expect.any(String), name: 'Bình', role: 'Kế toán', answered: false, answer: '', correct: null },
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
  await player.until((m) => m.html?.includes('Câu 01 / 03') && m.html.includes('Bạn chưa trả lời'))
  await player.until((m) => m.html?.includes('Câu 02 / 03'))
  await advance(fast) // chủ phòng đóng sớm câu 2, đồng hồ cũ không được đóng tiếp câu 3
  const third = await player.until((m) => m.html?.includes('Câu 03 / 03'))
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
  const room = await s.services.rooms.create(user.id, quiz, { tracking: 'anonymous', advance: 'auto', seconds: 1, showAnswers: true, maxParticipants: 50, language: 'vi' })
  await s.services.rooms.advance(room.id, 0)
  await s.stop()
  s = await start({ ...config, databasePath: path })
  const deadline = Date.now() + 4000
  const status = async () => (await s.services.rooms.byId(room.id)).status
  while ((await status()) !== 'ended' && Date.now() < deadline) await Bun.sleep(50)
  expect(await status()).toBe('ended')
  await s.stop()
})

test('mặc định không hiện đáp án giữa chừng, đáp án và kết quả hiện ở cuối', async () => {
  const quiz = (await asHost('POST', '/api/quizzes', QUIZ)).data
  const room = (await asHost('POST', `/api/quizzes/${quiz.id}/rooms`, {})).data
  expect(room.showAnswers).toBe(false)
  const [an, binh] = [await join_(room.code, 'An'), await join_(room.code, 'Bình')]
  const player = socket(`/ws/play/${room.code}`, {}, { type: 'hello', token: an })
  await advance(room)
  const q1 = (await state(room.code, an)).question.id
  await answer(room.code, an, { questionId: q1, choices: ['A'] })
  await answer(room.code, binh, { questionId: q1, choices: ['B'] })
  expect((await advance(room)).data).toMatchObject({ status: 'question', currentIndex: 1 })
  await advance(room)
  const q3 = (await state(room.code, an)).question.id
  await answer(room.code, binh, { questionId: q3, text: 'Bí mật của Bình' })
  expect((await state(room.code, an)).results).toBeNull()
  expect((await advance(room)).data.status).toBe('ended')

  const last = await player.until((m) => m.html?.includes('Đã hết câu hỏi'))
  for (const m of player.messages) if (m !== last) expect(m.html).not.toMatch(/Đáp án đúng|Tuỳ bạn/)
  expect(last.html).toContain('<strong><bdi>0 / 2</bdi></strong>')
  expect(last.html).toContain('<span class="pill bad">Sai</span>')
  expect(last.html).toMatch(/Hà Nội<\/bdi> <em>Đáp án đúng/)
  expect(last.html).toContain('Tuỳ bạn')
  expect(last.html).not.toContain('Bí mật của Bình')
  player.ws.close()

  const json = await state(room.code, an)
  expect(json.score).toEqual({ correct: 0, total: 2 })
  expect(json.results.map((r: any) => r.verdict)).toEqual([false, null, null])
  expect(JSON.stringify(json)).not.toContain('Bí mật')
})

test('kết thúc sớm: người tham gia chỉ thấy đáp án các câu đã hỏi', async () => {
  const room = await openRoom({ showAnswers: false })
  const an = await join_(room.code, 'An')
  await advance(room)
  const { version } = (await asHost('GET', `/api/rooms/${room.id}`)).data
  await asHost('POST', `/api/rooms/${room.id}/end`, { version })
  expect((await state(room.code, an)).results).toHaveLength(1)
})

test('tổng kết: số đúng sai từng câu và lọc theo một người', async () => {
  const page = (path: string) => call('GET', path, { cookie })
  const room = await openRoom({ tracking: 'identified', showAnswers: false })
  const [an, binh] = [await join_(room.code, 'An'), await join_(room.code, 'Bình')]
  await join_(room.code, 'Chi')
  await advance(room)
  const questionId = (await state(room.code, an)).question.id
  await answer(room.code, an, { questionId, choices: ['B'] })
  await answer(room.code, binh, { questionId, choices: ['A'] })
  for (let i = 0; i < 3; i++) await advance(room)

  const all = (await page(`/admin/rooms/${room.id}`)).data as string
  expect(all).toContain('1 / 2 · 50%')
  const [first] = (await asHost('GET', `/api/rooms/${room.id}/results`)).data.results
  const id = first.people.find((p: any) => p.name === 'Bình').id
  const one = (await page(`/admin/rooms/${room.id}?participant=${id}`)).data as string
  expect(one).toContain('<span class="ok">0 đúng</span> · <span class="no">1 sai</span> · 2 chưa trả lời')
  expect(one).toContain('<div>A. <bdi>Huế</bdi></div>')
  // Mã lạ thì hiện tất cả.
  expect((await page(`/admin/rooms/${room.id}?participant=x`)).data).toContain('Kết quả theo câu hỏi')

  const anonymous = await openRoom()
  await join_(anonymous.code, 'An')
  for (let i = 0; i < 6; i++) await advance(anonymous)
  await advance(anonymous)
  const hidden = (await page(`/admin/rooms/${anonymous.id}`)).data as string
  expect(hidden).toContain('Phòng ẩn danh không lưu ai trả lời gì')
  expect(hidden).not.toContain('data-person-filter')
})

test('tài khoản: sửa tên, đổi email và mật khẩu cần mật khẩu hiện tại', async () => {
  const mine = await register('me@example.com')
  const put = (path: string, body: object, as = mine) => call('PUT', path, { body, cookie: as })
  expect((await put('/api/account', { name: 'Lan Anh', email: 'me@example.com' })).data.name).toBe('Lan Anh')
  expect((await call('GET', '/admin/account', { cookie: mine })).data).toContain('value="Lan Anh"')
  expect((await put('/api/account', { name: 'x', email: 'new@example.com' })).status).toBe(403)
  const password = { currentPassword: 'mat-khau-dai' }
  expect((await put('/api/account', { name: 'x', email: 'host@example.com', ...password })).status).toBe(409)
  expect((await put('/api/account', { name: 'x', email: 'New@example.com', ...password })).data.email).toBe('new@example.com')

  // Hai người cùng đổi sang một email trống: một người được, người kia nhận 409.
  const pair = [await register('p1@example.com'), await register('p2@example.com')]
  const race = await Promise.all(pair.map((as) => put('/api/account', { name: 'x', email: 'same@example.com', ...password }, as)))
  expect(race.map((r) => r.status).sort()).toEqual([200, 409])

  const login = (pw: string) => call('POST', '/api/auth/login', { body: { email: 'new@example.com', password: pw } })
  const elsewhere = (await login('mat-khau-dai')).headers.get('set-cookie')!.split(';')[0]!
  expect((await put('/api/account/password', { currentPassword: 'sai', newPassword: 'mat-khau-moi' })).status).toBe(403)
  expect((await put('/api/account/password', { ...password, newPassword: 'mat-khau-moi' })).status).toBe(204)
  expect((await call('GET', '/api/account', { cookie: mine })).status).toBe(200)
  expect((await call('GET', '/api/account', { cookie: elsewhere })).status).toBe(401)
  expect((await login('mat-khau-dai')).status).toBe(401)
  expect((await login('mat-khau-moi')).status).toBe(200)
  expect((await call('GET', '/api/account')).status).toBe(401)
})

test('nâng cấp cơ sở dữ liệu cũ: phòng đã mở vẫn hiện đáp án sau mỗi câu', async () => {
  const path = join(dir, 'old.db')
  let s = await start({ ...config, databasePath: path })
  const user = await s.services.auth.register({ name: 'A', email: 'a@example.com', password: 'mat-khau-dai' })
  const quiz = await s.services.quizzes.create(user.id, {
    title: 'x',
    description: '',
    questions: [{ type: 'open', text: 'y', options: [], sampleAnswer: '' }],
  })
  const settings = { tracking: 'anonymous', advance: 'manual', seconds: 60, showAnswers: false, maxParticipants: 50, language: 'en' } as const
  const room = await s.services.rooms.create(user.id, quiz, settings)
  await s.stop()
  const raw = new Database(path)
  raw.run('alter table rooms drop column show_answers')
  for (const column of ['theme', 'language', 'max_participants']) raw.run(`alter table users drop column ${column}`)
  for (const column of ['language', 'max_participants']) raw.run(`alter table rooms drop column ${column}`)
  raw.run("delete from kysely_migration where name in ('002_show_answers', '003_settings')")
  raw.close()
  s = await start({ ...config, databasePath: path })
  // Tài khoản và phòng có từ trước vẫn là tiếng Việt, và phòng cũ không bị siết còn 50 người.
  expect(await s.services.rooms.byId(room.id)).toMatchObject({ language: 'vi', max_participants: 1000 })
  const { token } = await s.services.auth.startLogin(user.id)
  expect((await s.services.auth.userByLogin(token))!.settings).toEqual({ theme: 'system', language: 'vi', maxParticipants: 50 })
  await s.services.rooms.advance(room.id, 0)
  expect((await s.services.rooms.advance(room.id, 1)).status).toBe('reveal')
  await s.stop()
})

test('chủ phòng ẩn danh thấy đáp án và số đúng sai trực tiếp, không thấy tên', async () => {
  const room = await openRoom({ showAnswers: false })
  const an = await join_(room.code, 'An Nguyễn')
  await advance(room)
  const host = socket(`/ws/host/${room.id}`, { cookie, origin: base })
  const first = await host.until((m) => m.type === 'state')
  expect(first.html).toMatch(/Hà Nội<\/bdi> <em>Đáp án đúng/)
  await answer(room.code, an, { questionId: (await state(room.code, an)).question.id, choices: ['A'] })
  const live = await host.until((m) => m.live?.includes('1 sai'))
  expect(live.live).toContain('0 đúng')
  expect(live.roster).toBeNull()
  expect(JSON.stringify(live)).not.toContain('An Nguyễn')
  host.ws.close()

  const player = socket(`/ws/play/${room.code}`, {}, { type: 'hello', token: an })
  expect((await player.until((m) => m.type === 'state')).html).not.toMatch(/Đáp án đúng|1 sai/)
  player.ws.close()
})

test('giới hạn số người: mặc định 50, vào cùng lúc cũng không vượt', async () => {
  expect((await openRoom()).maxParticipants).toBe(50)
  const room = await openRoom({ maxParticipants: 3 })
  const join = (name: string) =>
    call('POST', `/api/public/rooms/${room.code}/participants`, { body: { name, role: 'x' }, lang: 'en' })
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => join(`P${i}`)))
  expect(results.filter((r) => r.status === 201)).toHaveLength(3)
  const refused = results.find((r) => r.status === 409)!
  expect(refused.data.error.message).toBe('The room is full (3 people). Please contact the host.')

  const quiz = (await asHost('POST', '/api/quizzes', QUIZ)).data
  for (const maxParticipants of [0, 1001, 2.5, '5']) {
    expect((await asHost('POST', `/api/quizzes/${quiz.id}/rooms`, { maxParticipants })).status).toBe(422)
  }
  const host = socket(`/ws/host/${room.id}`, { cookie, origin: base })
  expect((await host.until((m) => m.type === 'presence')).joined).toBe(3)
  host.ws.close()
})

test('cấu hình: ngôn ngữ, giao diện và số người mặc định', async () => {
  const mine = await register('settings@example.com', 'en-US,en;q=0.9')
  const page = async (path: string, extra = '') => (await call('GET', path, { cookie: mine + extra })).data as string
  expect(await page('/admin')).toMatch(/<html lang="en" dir="ltr">[\s\S]*Create quiz/)

  const settings = { theme: 'dark', language: 'ar', maxParticipants: 12 }
  expect((await call('PUT', '/api/account/settings', { cookie: mine, body: { ...settings, theme: 'x' } })).status).toBe(422)
  expect((await call('PUT', '/api/account/settings', { cookie: mine, body: settings })).data).toEqual(settings)
  expect(await page('/admin')).toContain('<html lang="ar" dir="rtl" data-theme="dark">')

  const quiz = (await call('POST', '/api/quizzes', { cookie: mine, body: QUIZ })).data
  expect(await page(`/admin/quizzes/${quiz.id}/room`)).toMatch(/name="maxParticipants"[^>]*value="12"/)
  const room = (await call('POST', `/api/quizzes/${quiz.id}/rooms`, { cookie: mine, body: {} })).data
  expect(room.maxParticipants).toBe(12)

  // Người tham gia: theo ngôn ngữ của phòng, trừ khi tự chọn. Lựa chọn được ghi nhớ.
  const play = `/p/${room.code}`
  expect((await call('GET', play)).data).toContain('<html lang="ar" dir="rtl">')
  const chosen = await call('GET', `${play}?lang=cn`)
  expect(chosen.data).toContain('<html lang="zh-Hans" dir="ltr">')
  expect((await call('GET', play, { cookie: chosen.headers.get('set-cookie')!.split(';')[0] })).data).toContain('zh-Hans')

  const token = await join_(room.code, 'An')
  for (const [query, text] of [['', 'مرحبًا An'], ['?lang=zh-Hans', 'An，您好'], ['?lang=ja', 'Anさん']]) {
    const player = socket(`/ws/play/${room.code}${query}`, {}, { type: 'hello', token })
    expect((await player.until((m) => m.type === 'state')).html).toContain(text!)
    player.ws.close()
  }
})

test('trang Phòng, Nhập Excel và Mở phòng: chỉ chủ tài khoản xem được', async () => {
  const room = await openRoom()
  const other = await register('pages@example.com', 'vi')
  const page = (path: string, as = cookie) => call('GET', path, { cookie: as })
  expect((await page('/admin/rooms')).data).toContain(`/admin/rooms/${room.id}`)
  expect((await page('/admin/rooms', other)).data).not.toContain(room.id)
  expect((await page('/admin/import')).data).toContain('accept=".xlsx"')
  const setup = `/admin/quizzes/${room.quizId}/room`
  expect((await page(setup)).data).toContain('name="tracking"')
  expect((await page(setup, other)).status).toBe(404)
  // Chưa đăng nhập thì không trang nào mở được.
  for (const path of ['/admin/rooms', '/admin/import', setup]) {
    expect(await fetch(base + path, { redirect: 'manual' }).then((r) => r.status)).toBe(302)
  }
})

test('tiếng Anh là mặc định, lỗi theo Accept-Language', async () => {
  expect((await call('GET', '/')).data).toContain('Join the quiz.')
  expect((await call('GET', '/khong-co')).data).toContain('This page does not exist.')
  const wrong = async (lang: string) =>
    (await call('POST', '/api/quizzes', { cookie, lang, body: { title: 'x'.repeat(151) } })).data.error.message
  expect(await wrong('de')).toBe('At most 150 characters.')
  expect(await wrong('en; Q=0.5, vi; q=0.9')).toBe('Tối đa 150 ký tự.')
  expect(await wrong('de, fr;q=0.8, en;q=0.5')).toBe('150 caractères au maximum.')
})

test('các bản dịch đủ khoá, đúng tham số, và mọi khoá dùng trong mã đều tồn tại', () => {
  const root = join(import.meta.dirname, '..')
  const read = (lang: string) => JSON.parse(readFileSync(join(root, 'locales', `${lang}.json`), 'utf8')) as Record<string, string>
  const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
  const en = read('en')
  for (const lang of LANGS) {
    const own = read(lang)
    expect(Object.keys(own), lang).toEqual(Object.keys(en))
    for (const key in en) expect(params(own[key]!), `${lang} ${key}`).toBe(params(en[key]!))
  }
  const files = (pattern: string) => [...new Bun.Glob(pattern).scanSync(root)].map((f) => readFileSync(join(root, f), 'utf8'))
  const used = [
    ...files('views/**/*.hbs').flatMap((s) => [...s.matchAll(/\{\{t "([^"]+)"|\(t "([^"]+)"/g)].map((m) => m[1] ?? m[2]!)),
    ...files('public/*.js').flatMap((s) => [...s.matchAll(/\bt\('(\w+)'/g)].map((m) => `js.${m[1]}`)),
  ]
  expect(used.length).toBeGreaterThan(150)
  expect(used.filter((key) => !(key in en))).toEqual([])
})

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
async function upload(file: Uint8Array<ArrayBuffer>, type = XLSX, lang = 'vi') {
  // File quá lớn bị từ chối khi chưa đọc hết. Máy chủ và fetch ở đây chung một tiến trình Bun, nên dùng lại kết nối đó
  // sẽ treo khoảng 12 giây. Trình duyệt và client ở tiến trình khác không gặp, vì máy chủ đóng kết nối.
  const headers = { connection: 'close', cookie, 'content-type': type, 'accept-language': lang }
  const res = await fetch(`${base}/api/quizzes/import`, { method: 'POST', headers, body: file })
  return { status: res.status, data: (await res.json()) as any }
}
/** Tạo file .xlsx tối thiểu. Ô là chuỗi, hoặc { v, s } cho số có kiểu định dạng s (1 là ngày, 2 là 0.00). */
function xlsx(sheets: Record<string, Record<string, string | { v: number; s: number }>>) {
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
  const names = Object.keys(sheets)
  const parts: Record<string, string> = {
    'xl/workbook.xml': `<workbook xmlns:r="r"><sheets>${names.map((n, i) => `<sheet name="${escape(n)}" sheetId="${i + 1}" r:id="rId${i}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i}" Target="worksheets/sheet${i}.xml"/>`).join('')}</Relationships>`,
    'xl/styles.xml': '<styleSheet><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="2"/></cellXfs></styleSheet>',
    // Excel tiếng Nhật ghi kèm phiên âm trong rPh: không được lẫn vào nội dung.
    'xl/sharedStrings.xml': '<sst><si><r><t>東</t></r><r><t>京</t></r><rPh sb="0" eb="2"><t>トウキョウ</t></rPh></si></sst>',
  }
  names.forEach((name, i) => {
    const cells = Object.entries(sheets[name]!).map(([ref, value]) => {
      const row = ref.replace(/\D/g, '')
      const cell =
        typeof value === 'object' ? `<c r="${ref}" s="${value.s}"><v>${value.v}</v></c>`
        : value === '東京' ? `<c r="${ref}" t="s"><v>0</v></c>`
        : `<c r="${ref}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`
      return `<row r="${row}">${cell}</row>`
    })
    parts[`xl/worksheets/sheet${i}.xml`] = `<worksheet><sheetData>${cells.join('')}</sheetData></worksheet>`
  })
  return zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)]))) as Uint8Array<ArrayBuffer>
}
const HEADER = { A4: 'Type', B4: 'Question', C4: 'Option A', D4: 'Option B', E4: 'Option C', K4: 'Correct', L4: 'Sample answer' }

test('Excel: file mẫu của mọi ngôn ngữ nhập được, luôn tạo bộ mới', async () => {
  for (const lang of LANGS) {
    const res = await fetch(`${base}/public/templates/qining-template-${lang}.xlsx`)
    expect(res.headers.get('content-type'), lang).toBe(XLSX)
    const file = new Uint8Array(await res.arrayBuffer())
    const { status, data } = await upload(file)
    expect(status, lang).toBe(201)
    expect(data.quizzes.map((q: any) => q.questionCount), lang).toEqual([4, 1])
    const quiz = (await asHost('GET', `/api/quizzes/${data.quizzes[0].id}`)).data
    expect(quiz.questions.map((q: any) => [q.type, q.options.map((o: any) => o.correct)])).toEqual([
      ['single', [false, true, false]],
      ['multiple', [true, false, true, false]],
      ['single', [false, false, false]],
      ['open', []],
    ])
    if (lang === 'vi') {
      const count = async () => (await asHost('GET', '/api/quizzes')).data.length
      const before = await count()
      await upload(file)
      expect(await count()).toBe(before + 2)
      expect((await asHost('GET', '/api/quizzes')).data[0].title).toBe('Khởi động họp tuần')
      expect((await asHost('GET', `/api/quizzes/${data.quizzes[0].id}`)).data).toEqual(quiz)
    }
  }
})

test('Excel: suy ra hình thức và tên từ sheet, đọc đúng chữ', async () => {
  const { status, data } = await upload(
    xlsx({
      'Ôn tập': { ...HEADER, B5: '東京', C5: 'A & <b>', D5: 'x', K5: 'b', B6: 'Nhiều?', C6: '1', D6: '2', E6: '3', K6: 'a;C', B7: 'Mở?', L7: 'gợi ý',
        // Số thường, và ngày nằm ở cột ghi chú ngoài mẫu, đều không phải lỗi.
        B8: 'Pi?', C8: { v: 3.14, s: 2 }, D8: '3', N8: { v: 46000, s: 1 } },
      Trống: {},
    }),
  )
  expect(status).toBe(201)
  expect(data.quizzes).toHaveLength(1)
  const quiz = (await asHost('GET', `/api/quizzes/${data.quizzes[0].id}`)).data
  expect(quiz.title).toBe('Ôn tập')
  expect(quiz.questions.map((q: any) => [q.type, q.text, q.sampleAnswer])).toEqual([
    ['single', '東京', ''],
    ['multiple', 'Nhiều?', ''],
    ['open', 'Mở?', 'gợi ý'],
    ['single', 'Pi?', ''],
  ])
  expect(quiz.questions[0].options).toEqual([
    { id: 'A', text: 'A & <b>', correct: false },
    { id: 'B', text: 'x', correct: true },
  ])
})

test('Excel: có lỗi thì báo hết theo từng dòng và không tạo bộ nào', async () => {
  const before = (await asHost('GET', '/api/quizzes')).data.length
  const { status, data } = await upload(
    xlsx({
      Tốt: { ...HEADER, B5: 'Ổn?', C5: '1', D5: '2' },
      Lỗi: {
        ...HEADER,
        A5: 'abc', B5: 'Sai hình thức',
        B6: 'Sai đáp án', C6: '1', D6: '2', K6: 'C',
        B7: 'Ngày', C7: { v: 46000, s: 1 }, D7: 'x',
        B8: 'Một đáp án', C8: '1',
        A9: 'Single choice', C9: '1', D9: '2',
      },
      'Ghi chú': { A1: 'không phải bộ câu hỏi' },
      Xa: { ...HEADER, XFD1048576: 'x' },
    }),
  )
  expect(status).toBe(422)
  expect(data.error.details).toEqual([
    'Sheet “Lỗi”, dòng 5: “abc” không phải là hình thức câu hỏi hợp lệ.',
    'Sheet “Lỗi”, dòng 6: “C” không phải là một đáp án của dòng này.',
    'Sheet “Lỗi”, dòng 7: Ô C7 đang ở định dạng ngày hoặc số. Hãy đổi sang dạng Text rồi gõ lại.',
    'Sheet “Lỗi”, dòng 8: Cần ít nhất 2 đáp án.',
    'Sheet “Lỗi”, dòng 9: Câu hỏi chưa có nội dung.',
    'Sheet “Ghi chú”: Thiếu dòng tiêu đề có cột “Câu hỏi”. Hãy giữ nguyên dòng tiêu đề của file mẫu.',
    'Sheet “Xa”: Có nội dung nằm ngoài bảng câu hỏi. Hãy xoá các dòng hoặc cột thừa.',
  ])
  const bytes = (s: string) => strToU8(s) as Uint8Array<ArrayBuffer>
  expect((await upload(bytes('không phải excel'))).status).toBe(422)
  expect((await upload(bytes('{}'), 'application/json')).status).toBe(415)
  expect((await upload(new Uint8Array(2 * 1024 * 1024 + 1))).status).toBe(413)
  const bomb = zipSync({ 'xl/workbook.xml': new Uint8Array(30 * 1024 * 1024) }) as Uint8Array<ArrayBuffer>
  expect(bomb.length).toBeLessThan(100_000)
  expect((await upload(bomb)).status).toBe(413)
  expect((await asHost('GET', '/api/quizzes')).data).toHaveLength(before)
})

test('tài liệu: mọi trang mở được, mọi link nội bộ đều tới đúng chỗ, có tìm kiếm', async () => {
  const get = async (path: string) => (await call('GET', path)).data as string
  for (const lang of ['en', 'vi']) {
    const urls = [...(await get(`/docs?lang=${lang}`)).matchAll(/<li><a href="(\/docs[^"]*)"/g)].map((m) => m[1]!)
    expect(urls.length).toBeGreaterThan(10)
    const pages = new Map(await Promise.all(urls.map(async (u) => [u, await get(`${u}?lang=${lang}`)] as const)))
    for (const [url, html] of pages) {
      expect(html, url).toMatch(/<article class="markdown"><h1 /)
      const article = html.slice(html.indexOf('<article'), html.indexOf('</article>'))
      for (const [, href] of article.matchAll(/href="([^"]+)"/g)) {
        if (/^https?:/.test(href!)) continue
        const [path, hash] = href!.split('#')
        const target = pages.get(path || url)
        expect(target, `${lang} ${url} -> ${href}`).toBeDefined()
        if (hash) expect(target).toContain(`id="${decodeURIComponent(hash)}"`)
      }
    }
  }
  expect(await get('/docs?lang=fr')).toContain('<article class="markdown" lang="en" dir="ltr">')
  expect(await get('/docs?lang=vi&q=sao+luu')).toContain('href="/docs/start/deployment"')
  expect(await get('/docs?q=%3Cscript%3E')).not.toContain('<script>')
  expect((await call('GET', '/docs/../package.json')).status).toBe(404)
  expect((await call('GET', '/docs/khong-co')).status).toBe(404)
})

test('một địa chỉ mạng không thể tạo người tham gia hàng loạt trong một phòng', async () => {
  const room = await openRoom({ maxParticipants: 1000 })
  const other = await openRoom()
  const enter = (code: string) => call('POST', `/api/public/rooms/${code}/participants`, { body: { name: 'A', role: 'B' } })
  const statuses: number[] = []
  // Theo từng nhóm: mở mấy trăm kết nối cùng lúc thì có thể bị hệ điều hành ngắt bớt.
  while (statuses.length < 305) statuses.push(...(await Promise.all(Array.from({ length: 61 }, () => enter(room.code)))).map((r) => r.status))
  expect(statuses.filter((s) => s === 201)).toHaveLength(300)
  expect(statuses.filter((s) => s === 429)).toHaveLength(5)
  expect((await enter(other.code)).status).toBe(201)
})

test('khoá đăng ký: không tạo được tài khoản mới, tài khoản cũ vẫn đăng nhập được', async () => {
  const page = async (origin: string, path: string) => {
    const res = await fetch(origin + path, { redirect: 'manual' })
    return { status: res.status, location: res.headers.get('location'), html: await res.text() }
  }
  expect((await page(base, '/')).html).toContain('href="/register"')
  const closed = await start({ ...loadConfig({ ALLOW_REGISTRATION: 'false' }), port: 0, databasePath })
  try {
    const origin = `http://127.0.0.1:${closed.port}`
    const post = (path: string, body: object) =>
      fetch(origin + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const account = { email: 'host@example.com', password: 'mat-khau-dai' }
    expect((await post('/api/auth/register', { ...account, name: 'Lan', email: 'moi@example.com' })).status).toBe(403)
    expect((await post('/api/auth/login', account)).status).toBe(200)
    expect(await page(origin, '/register')).toMatchObject({ status: 302, location: '/login' })
    for (const path of ['/', '/login', '/docs']) expect((await page(origin, path)).html, path).not.toContain('href="/register"')
  } finally {
    await closed.stop()
  }
})

test('sao lưu khi ứng dụng đang chạy, không ghi đè bản đã có', async () => {
  const target = join(dir, 'backup.db')
  const run = () =>
    Bun.spawn(['bun', 'scripts/backup.ts', target], { env: { ...process.env, DATABASE_PATH: databasePath }, stdout: 'ignore', stderr: 'ignore' }).exited
  expect(await run()).toBe(0)
  const copy = new Database(target, { readonly: true })
  expect(copy.query('select email from users where email = ?').get('host@example.com')).toEqual({ email: 'host@example.com' })
  copy.close()
  expect(await run()).toBe(1)
})
