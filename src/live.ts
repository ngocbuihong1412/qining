import type { WSContext } from 'hono/ws'
import type { Question, QuestionType } from './db.js'
import { isCorrect, type Participant, type QuestionResult, type Room, type RoomService } from './rooms.js'
import { renderPartial } from './views.js'

const TYPE_LABEL: Record<QuestionType, string> = {
  single: 'Chọn một đáp án',
  multiple: 'Chọn nhiều đáp án',
  open: 'Tự viết câu trả lời',
}

interface Player {
  participant: Participant
  token: string
}
interface Channel {
  hosts: Set<WSContext>
  players: Map<WSContext, Player>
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
  options: r.options.map((o) => ({ ...o, mine: own?.choices.includes(o.id) ?? false })),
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
    if (!ch) this.channels.set(id, (ch = { hosts: new Set(), players: new Map() }))
    return ch
  }

  async addHost(ws: WSContext, room: Room) {
    this.channel(room.id).hosts.add(ws)
    send(ws, await this.hostState(await this.rooms.byId(room.id)))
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
      for (const ws of [...ch.hosts, ...ch.players.keys()]) {
        send(ws, { type: 'gone' })
        ws.close(1000)
      }
      this.channels.delete(id)
      return
    }
    // Tính thống kê một lần rồi dùng chung cho mọi kết nối.
    const question = room.questions[room.current_index]
    const result = room.status === 'reveal' && question ? await this.rooms.result(room, question) : undefined
    if (ch.hosts.size) {
      const state = await this.hostState(room, result)
      for (const ws of ch.hosts) send(ws, state)
    }
    await Promise.all(
      [...ch.players].map(async ([ws, player]) => send(ws, await this.playerState(room, player, result))),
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
    const tracked = room.tracking === 'identified' && (room.status === 'question' || room.status === 'reveal')
    const message = {
      type: 'presence',
      version: room.version,
      online: this.online(roomId),
      answered: await this.rooms.answerCount(room),
      people: people && renderPartial('people', { people }),
      roster: tracked ? renderPartial('roster', await this.rooms.result(room, question!)) : null,
    }
    for (const ws of ch.hosts) send(ws, message)
  }

  // ---- Dựng giao diện ----

  async hostHtml(room: Room, current?: QuestionResult) {
    const question = room.questions[room.current_index]
    const base = {
      room,
      total: room.questions.length,
      number: room.current_index + 1,
      isLast: room.current_index + 1 >= room.questions.length,
      auto: room.advance === 'auto',
      identified: room.tracking === 'identified',
      online: this.online(room.id),
    }
    if (room.status === 'lobby') {
      return renderPartial('host-lobby', { ...base, people: await this.rooms.participants(room.id) })
    }
    if (room.status === 'ended') {
      const results = (await this.rooms.results(room)).map((r) => resultView(r))
      return renderPartial('host-ended', { ...base, results, joined: await this.rooms.participantCount(room.id) })
    }
    if (room.status === 'question') {
      return renderPartial('host-question', {
        ...base,
        question: openQuestion(question!),
        typeLabel: TYPE_LABEL[question!.type],
        answered: await this.rooms.answerCount(room),
        // Chế độ rõ ràng: chủ phòng theo dõi từng người ngay khi câu còn mở.
        result: base.identified ? await this.rooms.result(room, question!) : null,
      })
    }
    return renderPartial('host-reveal', {
      ...base,
      result: resultView(current ?? (await this.rooms.result(room, question!))),
    })
  }

  private async hostState(room: Room, result?: QuestionResult) {
    return { type: 'state', version: room.version, key: String(room.version), ...clock(room), html: await this.hostHtml(room, result) }
  }

  private async playerState(room: Room, player: Player, current?: QuestionResult) {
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
    }
    let html: string
    if (room.status === 'lobby') html = renderPartial('play-lobby', base)
    else if (room.status === 'ended') html = renderPartial('play-ended', { ...base, score: score(room, own) })
    else if (room.status === 'question') {
      html = renderPartial('play-question', {
        ...base,
        question: openQuestion(question!),
        typeLabel: TYPE_LABEL[question!.type],
        mine: mine && { ...mine, label: mine.text || [...mine.choices].sort().join(', ') },
      })
    } else {
      const { people: _hostOnly, ...result } = current ?? (await this.rooms.result(room, question!))
      html = renderPartial('play-reveal', {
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
    }
    if (room.status === 'reveal') {
      const { answered, options, texts } = await this.rooms.result(room, question!)
      state.result = { answered, options, texts, sampleAnswer: question!.sampleAnswer }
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
  clockLabel: room.status === 'reveal' ? 'Chuyển tiếp sau' : 'Còn',
})

const send = (ws: WSContext, message: object) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(message))
}

const logError = (err: unknown) => console.error('Lỗi đẩy cập nhật', err)
