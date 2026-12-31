import type { WSContext } from 'hono/ws'
import type { Question } from './db.js'
import type { Lang } from './i18n.js'
import {
  isCorrect,
  tallyPeople,
  tallyQuestions,
  type Participant,
  type QuestionResult,
  type Room,
  type RoomService,
} from './rooms.js'
import { renderPartial } from './views.js'

interface Player {
  participant: Participant
  token: string
  lang: Lang
}
interface Channel {
  hosts: Map<WSContext, Lang>
  players: Map<WSContext, Player>
}
/** Thống kê đã tính sẵn cho một lần đẩy, để không tính lại cho từng kết nối. */
interface Computed {
  result?: QuestionResult
  results?: QuestionResult[]
}
type OwnAnswer = { choices: string[]; text: string } | undefined

/** Câu hỏi khi đang mở. Không chứa đáp án đúng. */
const openQuestion = (q: Question) => ({
  id: q.id,
  type: q.type,
  text: q.text,
  options: q.options.map(({ id, text }) => ({ id, text })),
})

const resultView = (r: QuestionResult, own?: OwnAnswer) => ({
  ...r,
  isOpen: r.question.type === 'open',
  sample: r.question.type === 'open' ? r.question.sampleAnswer : '',
  wrong: r.hasKey ? r.answered - r.correct : 0,
  options: r.options.map((o) => ({ ...o, mine: own?.choices.includes(o.id) ?? false })),
})

/**
 * Kết quả gửi cho người tham gia khi phòng kết thúc: đáp án, thống kê chung và câu trả lời của chính họ.
 * Không kèm tên hay câu trả lời mở của người khác.
 */
const ownResults = (results: QuestionResult[], own: Map<string, NonNullable<OwnAnswer>>) =>
  results.map(({ people: _people, texts: _texts, ...r }) => {
    const mine = own.get(r.question.id)
    return { ...r, mine: mine ?? null, verdict: mine ? isCorrect(r.question, mine.choices) : null }
  })

/** Một người đã trả lời những câu nào, đúng hay sai. */
const personView = (results: QuestionResult[], id: string) =>
  results.map((r, i) => {
    const p = r.people!.find((p) => p.id === id)!
    return {
      ...p,
      number: i + 1,
      text: r.question.text,
      isOpen: r.question.type === 'open',
      hasKey: r.hasKey,
      chosen: r.options.filter((o) => p.answer.split(', ').includes(o.id)),
      key: r.options.filter((o) => o.correct),
    }
  })

/** Giữ các kết nối WebSocket và đẩy giao diện do máy chủ render tới từng người. */
export class Live {
  private channels = new Map<string, Channel>()
  private pendingPresence = new Map<string, NodeJS.Timeout>()

  constructor(private readonly rooms: RoomService) {
    rooms.onChange = (id, room) => void this.broadcast(id, room).catch(logError)
    rooms.onActivity = (id, participantId) => {
      this.notifyHosts(id)
      void this.refreshPlayer(id, participantId).catch(logError)
    }
  }

  private channel(id: string) {
    let ch = this.channels.get(id)
    if (!ch) this.channels.set(id, (ch = { hosts: new Map(), players: new Map() }))
    return ch
  }

  async addHost(ws: WSContext, room: Room, lang: Lang) {
    this.channel(room.id).hosts.set(ws, lang)
    send(ws, await this.hostState(await this.rooms.byId(room.id), lang))
    this.notifyHosts(room.id)
  }

  async addPlayer(ws: WSContext, room: Room, player: Player) {
    this.channel(room.id).players.set(ws, player)
    // Đọc lại sau khi đã đăng ký, để không lỡ một lần chuyển câu xảy ra ở giữa.
    send(ws, await this.playerState(await this.rooms.byId(room.id), player))
    this.notifyHosts(room.id)
  }

  drop(ws: WSContext, roomId: string) {
    const ch = this.channels.get(roomId)
    if (!ch) return
    ch.hosts.delete(ws)
    ch.players.delete(ws)
    if (ch.hosts.size + ch.players.size === 0) this.channels.delete(roomId)
    else this.notifyHosts(roomId)
  }

  private online(roomId: string) {
    return new Set([...(this.channels.get(roomId)?.players.values() ?? [])].map((p) => p.participant.id)).size
  }

  private async broadcast(id: string, room: Room | null) {
    const ch = this.channels.get(id)
    if (!ch) return
    if (!room) {
      for (const ws of [...ch.hosts.keys(), ...ch.players.keys()]) {
        send(ws, { type: 'gone' })
        ws.close(1000)
      }
      this.channels.delete(id)
      return
    }
    // Tính thống kê một lần rồi dùng chung cho mọi kết nối.
    const question = room.questions[room.current_index]
    const result = room.status === 'reveal' && question ? await this.rooms.result(room, question) : undefined
    const results = room.status === 'ended' ? await this.rooms.results(room) : undefined
    await eachLang(ch.hosts, (lang) => this.hostState(room, lang, { result, results }))
    await Promise.all(
      [...ch.players].map(async ([ws, player]) => send(ws, await this.playerState(room, player, { result, results }))),
    )
  }

  private async refreshPlayer(roomId: string, participantId: string) {
    const conns = [...(this.channels.get(roomId)?.players ?? [])].filter(([, p]) => p.participant.id === participantId)
    if (!conns.length) return
    const room = await this.rooms.byId(roomId)
    for (const [ws, player] of conns) send(ws, await this.playerState(room, player))
  }

  /** Gộp các thay đổi dồn dập (cả lớp cùng vào phòng) thành một lần cập nhật. */
  private notifyHosts(roomId: string) {
    if (!this.channels.get(roomId)?.hosts.size || this.pendingPresence.has(roomId)) return
    this.pendingPresence.set(
      roomId,
      setTimeout(() => {
        this.pendingPresence.delete(roomId)
        void this.sendPresence(roomId).catch(logError)
      }, 150),
    )
  }

  private async sendPresence(roomId: string) {
    const ch = this.channels.get(roomId)
    if (!ch?.hosts.size) return
    const room = await this.rooms.byId(roomId)
    const people = room.status === 'lobby' ? await this.rooms.participants(roomId) : null
    const question = room.questions[room.current_index]
    const asked = question && (room.status === 'question' || room.status === 'reveal')
    const result = asked ? resultView(await this.rooms.result(room, question)) : null
    const counts = {
      online: this.online(roomId),
      joined: await this.rooms.participantCount(roomId),
      answered: await this.rooms.answerCount(room),
    }
    await eachLang(ch.hosts, async (lang) => ({
      type: 'presence',
      version: room.version,
      ...counts,
      people: people && renderPartial('people', lang, { people }),
      roster: result?.people ? renderPartial('roster', lang, result) : null,
      live:
        result && room.status === 'question'
          ? renderPartial('result', lang, { ...result, roster: true, live: true })
          : null,
    }))
  }

  // ---- Dựng giao diện ----

  async hostHtml(room: Room, lang: Lang, { result, results, personId }: Computed & { personId?: string } = {}) {
    const question = room.questions[room.current_index]
    const isLast = room.current_index + 1 >= room.questions.length
    const base = {
      room,
      total: room.questions.length,
      number: room.current_index + 1,
      isLast,
      // Câu cuối mà không có bước hiện đáp án: đóng câu cũng là kết thúc phòng.
      endsNext: isLast && !room.show_answers,
      auto: room.advance === 'auto',
      showAnswers: !!room.show_answers,
      identified: room.tracking === 'identified',
      online: this.online(room.id),
      joined: await this.rooms.participantCount(room.id),
    }
    if (room.status === 'lobby') {
      return renderPartial('host-lobby', lang, { ...base, people: await this.rooms.participants(room.id) })
    }
    if (room.status === 'ended') {
      const [all, participants] = await Promise.all([
        results ?? this.rooms.results(room),
        this.rooms.participants(room.id),
      ])
      const questions = tallyQuestions(all, participants.length)
      const people = base.identified ? tallyPeople(all) : []
      const person = people.find((p) => p.id === personId)
      const graded = questions.filter((q) => q.hasKey)
      const sum = (key: 'answered' | 'correct') => graded.reduce((n, q) => n + q[key], 0)
      return renderPartial('host-ended', lang, {
        ...base,
        participants,
        questions,
        people: people.map((p) => ({ ...p, selected: p === person })),
        graded: graded.length,
        correct: sum('correct'),
        gradedAnswers: sum('answered'),
        received: questions.reduce((n, q) => n + q.answered, 0),
        correctPercent: sum('answered') ? Math.round((sum('correct') / sum('answered')) * 100) : null,
        person: person && { ...person, answers: personView(all, person.id) },
        results: person ? [] : all.map((r) => resultView(r)),
      })
    }
    if (room.status === 'question') {
      return renderPartial('host-question', lang, {
        ...base,
        answered: await this.rooms.answerCount(room),
        // Chủ phòng luôn thấy đáp án và số đúng sai khi câu còn mở. Chế độ rõ ràng có thêm từng người.
        result: resultView(await this.rooms.result(room, question!)),
      })
    }
    return renderPartial('host-reveal', lang, {
      ...base,
      result: resultView(result ?? (await this.rooms.result(room, question!))),
    })
  }

  private async hostState(room: Room, lang: Lang, computed: Computed = {}) {
    const html = await this.hostHtml(room, lang, computed)
    return { type: 'state', version: room.version, key: String(room.version), ...clock(room), html }
  }

  private async playerState(room: Room, player: Player, computed: Computed = {}) {
    const { lang } = player
    const question = room.questions[room.current_index]
    const own = await this.rooms.ownAnswers(room, player.token)
    const mine = question && own.get(question.id)
    const base = {
      room,
      name: player.participant.name,
      role: player.participant.role,
      identified: room.tracking === 'identified',
      number: room.current_index + 1,
      total: room.questions.length,
      auto: room.advance === 'auto',
      showAnswers: !!room.show_answers,
    }
    let html: string
    if (room.status === 'lobby') html = renderPartial('play-lobby', lang, base)
    else if (room.status === 'ended') {
      const results = ownResults(computed.results ?? (await this.rooms.results(room)), own)
      html = renderPartial('play-ended', lang, {
        ...base,
        score: score(room, own),
        results: results.map((r) => ({ ...r, view: resultView({ ...r, texts: [], people: null }, r.mine ?? undefined) })),
      })
    } else if (room.status === 'question') {
      html = renderPartial('play-question', lang, {
        ...base,
        question: openQuestion(question!),
        typeKey: `play.type_${question!.type}`,
        mine: mine && { ...mine, label: mine.text || [...mine.choices].sort().join(', ') },
      })
    } else {
      const { people: _hostOnly, ...result } = computed.result ?? (await this.rooms.result(room, question!))
      html = renderPartial('play-reveal', lang, {
        ...base,
        result: resultView({ ...result, people: null }, mine),
        mine,
        verdict: mine ? isCorrect(question!, mine.choices) : null,
      })
    }
    return { type: 'state', version: room.version, key: `${room.version}:${mine ? 1 : 0}`, ...clock(room), html }
  }

  /** Trạng thái dạng JSON cho hệ thống tự dựng giao diện tham gia. */
  async playerJson(room: Room, token: string) {
    const question = room.questions[room.current_index]
    const mine = question && (await this.rooms.ownAnswers(room, token)).get(question.id)
    const state = {
      status: room.status,
      number: room.current_index + 1,
      total: room.questions.length,
      remainingMs: clock(room).remainingMs,
      question: room.status === 'question' || room.status === 'reveal' ? openQuestion(question!) : null,
      ownAnswer: mine ?? null,
      result: null as object | null,
      results: null as object | null,
      score: null as object | null,
    }
    if (room.status === 'reveal') {
      const { answered, options, texts } = await this.rooms.result(room, question!)
      state.result = { answered, options, texts, sampleAnswer: question!.sampleAnswer }
    }
    if (room.status === 'ended') {
      const own = await this.rooms.ownAnswers(room, token)
      state.results = ownResults(await this.rooms.results(room), own)
      state.score = score(room, own)
    }
    return state
  }
}

function score(room: Room, own: Map<string, { choices: string[] }>) {
  const graded = room.questions.slice(0, room.current_index + 1).filter((q) => isCorrect(q, []) !== null)
  if (!graded.length) return null
  return {
    correct: graded.filter((q) => own.has(q.id) && isCorrect(q, own.get(q.id)!.choices)).length,
    total: graded.length,
  }
}

const clock = (room: Room) => ({
  remainingMs: room.phase_ends_at === null ? null : Math.max(0, room.phase_ends_at - Date.now()),
  totalMs: room.status === 'question' ? room.seconds * 1000 : null,
  /** Trình duyệt chọn câu js.clock_… tương ứng để hiện giờ. */
  phase: room.status,
})

const send = (ws: WSContext, message: object) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(message))
}

/** Gửi cho mọi màn hình chủ phòng, mỗi ngôn ngữ chỉ render một lần. */
async function eachLang(hosts: Map<WSContext, Lang>, build: (lang: Lang) => Promise<object>) {
  for (const lang of new Set(hosts.values())) {
    const message = await build(lang)
    for (const [ws, own] of hosts) if (own === lang) send(ws, message)
  }
}

const logError = (err: unknown) => console.error('Lỗi đẩy cập nhật', err)
