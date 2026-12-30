import { randomInt, randomUUID } from 'node:crypto'
import type { Selectable } from 'kysely'
import { newToken, sha256 } from './auth.js'
import type { DB, Question, Schema } from './db.js'
import { AppError, notFound } from './errors.js'
import type { Lang } from './i18n.js'
import type { AnswerInput, RoomInput } from './schemas.js'

// Bỏ các ký tự dễ nhầm khi đọc to hoặc gõ lại: 0/O, 1/I/L.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export interface Room extends Omit<Selectable<Schema['rooms']>, 'questions'> {
  questions: Question[]
}
export type Participant = Pick<Selectable<Schema['participants']>, 'id' | 'room_id' | 'name' | 'role'>

export interface QuestionResult {
  question: Question
  answered: number
  /** false khi người soạn không đánh dấu đáp án đúng (câu khảo sát). */
  hasKey: boolean
  correct: number
  options: { id: string; text: string; correct: boolean; count: number; percent: number }[]
  /** Câu trả lời mở, không kèm tên. */
  texts: string[]
  /** Chỉ có ở chế độ rõ ràng. */
  people: { id: string; name: string; role: string; answered: boolean; answer: string; correct: boolean | null }[] | null
}

const toRoom = (row: Selectable<Schema['rooms']>): Room => ({ ...row, questions: JSON.parse(row.questions) })

const voterKey = (token: string, questionId: string) => sha256(`${token}:${questionId}`)

const hasKey = (q: Question) => q.options.some((o) => o.correct)

export interface QuestionTally {
  number: number
  text: string
  hasKey: boolean
  answered: number
  correct: number
  wrong: number
  unanswered: number
  correctPercent: number
  wrongPercent: number
}
export interface PersonTally {
  id: string
  name: string
  role: string
  correct: number
  wrong: number
  unanswered: number
}

/** Đúng khi chọn đủ và không thừa. null nếu câu không chấm điểm. */
export function isCorrect(q: Question, choices: string[]): boolean | null {
  if (!hasKey(q)) return null
  return q.options.every((o) => o.correct === choices.includes(o.id))
}

const percent = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0)

export class RoomService {
  /** Gọi sau mỗi lần phòng đổi trạng thái. room = null nghĩa là phòng đã bị xoá. */
  onChange: (roomId: string, room: Room | null) => void = () => {}
  /** Gọi khi có người vào phòng hoặc gửi câu trả lời. */
  onActivity: (roomId: string, participantId: string) => void = () => {}

  private timers = new Map<string, NodeJS.Timeout>()

  constructor(
    private readonly db: DB,
    private readonly revealSeconds: number,
  ) {}

  // ---- Quản trị ----

  async create(
    userId: string,
    quiz: { id: string; title: string; questions: Question[] },
    { showAnswers, maxParticipants, ...input }: RoomInput & { maxParticipants: number; language: Lang },
  ) {
    if (!quiz.questions.length) throw new AppError(422, 'error.quiz_empty')
    const id = randomUUID()
    const values = {
      id,
      user_id: userId,
      quiz_id: quiz.id,
      title: quiz.title,
      questions: JSON.stringify(quiz.questions),
      ...input,
      show_answers: showAnswers ? 1 : 0,
      max_participants: maxParticipants,
      status: 'lobby' as const,
      current_index: -1,
      version: 0,
      phase_ends_at: null,
      created_at: Date.now(),
      ended_at: null,
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
      const result = await this.db
        .insertInto('rooms')
        .values({ ...values, code })
        .onConflict((oc) => oc.column('code').doNothing())
        .executeTakeFirst()
      if (result.numInsertedOrUpdatedRows) return this.byId(id)
    }
    throw new Error('Không tạo được mã phòng')
  }

  list(userId: string) {
    return this.db
      .selectFrom('rooms')
      .select((eb) => [
        'id',
        'code',
        'title',
        'tracking',
        'status',
        'max_participants as maxParticipants',
        'created_at as createdAt',
        eb
          .selectFrom('participants')
          .select((p) => p.fn.countAll<number>().as('n'))
          .whereRef('participants.room_id', '=', 'rooms.id')
          .as('participantCount'),
      ])
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .limit(100)
      .execute()
  }

  async owned(userId: string, id: string) {
    const row = await this.db
      .selectFrom('rooms')
      .selectAll()
      .where('id', '=', id)
      .where('user_id', '=', userId)
      .executeTakeFirst()
    if (!row) throw notFound('room')
    return toRoom(row)
  }

  async remove(userId: string, id: string) {
    await this.owned(userId, id)
    this.clearTimer(id)
    await this.db.deleteFrom('rooms').where('id', '=', id).execute()
    this.onChange(id, null)
  }

  /** Chuyển sang bước kế tiếp: chờ → câu hỏi (→ đáp án, nếu phòng có bật) → câu hỏi sau … → kết thúc. */
  async advance(id: string, version: number) {
    const room = await this.byId(id)
    if (room.status === 'ended') throw new AppError(409, 'error.room_ended')
    const now = Date.now()
    const auto = room.advance === 'auto'
    if (room.status === 'question' && room.show_answers) {
      return this.transition(room, version, {
        status: 'reveal',
        phase_ends_at: auto ? now + this.revealSeconds * 1000 : null,
      })
    }
    const next = room.current_index + 1
    if (next >= room.questions.length) return this.end(id, version)
    return this.transition(room, version, {
      status: 'question',
      current_index: next,
      phase_ends_at: auto ? now + room.seconds * 1000 : null,
    })
  }

  async end(id: string, version: number) {
    const room = await this.byId(id)
    if (room.status === 'ended') throw new AppError(409, 'error.room_ended')
    return this.transition(room, version, { status: 'ended', phase_ends_at: null, ended_at: Date.now() })
  }

  private async transition(room: Room, version: number, patch: Partial<Selectable<Schema['rooms']>>) {
    const result = await this.db
      .updateTable('rooms')
      .set({ ...patch, version: version + 1 })
      .where('id', '=', room.id)
      .where('version', '=', version)
      .executeTakeFirst()
    if (!result.numUpdatedRows) throw new AppError(409, 'error.room_moved')
    const updated = await this.byId(room.id)
    this.schedule(updated)
    this.onChange(updated.id, updated)
    return updated
  }

  // ---- Đồng hồ ----

  private clearTimer(id: string) {
    clearTimeout(this.timers.get(id))
    this.timers.delete(id)
  }

  private schedule(room: Room) {
    this.clearTimer(room.id)
    if (room.phase_ends_at === null) return
    const timer = setTimeout(
      () => {
        this.advance(room.id, room.version).catch((err) => {
          // 404/409: chủ phòng vừa xoá hoặc bấm chuyển trước đồng hồ.
          if (!(err instanceof AppError)) console.error('Lỗi tự chuyển câu', err)
        })
      },
      Math.max(0, room.phase_ends_at - Date.now()),
    )
    this.timers.set(room.id, timer)
  }

  /** Nối lại đồng hồ của các phòng đang chạy sau khi máy chủ khởi động lại. */
  async resume() {
    const rows = await this.db.selectFrom('rooms').selectAll().where('phase_ends_at', 'is not', null).execute()
    for (const row of rows) this.schedule(toRoom(row))
  }

  stop() {
    for (const id of [...this.timers.keys()]) this.clearTimer(id)
  }

  // ---- Người tham gia ----

  async byCode(code: string) {
    const row = await this.db.selectFrom('rooms').selectAll().where('code', '=', code.toUpperCase()).executeTakeFirst()
    if (!row) throw notFound('code')
    return toRoom(row)
  }

  async byId(id: string) {
    const row = await this.db.selectFrom('rooms').selectAll().where('id', '=', id).executeTakeFirst()
    if (!row) throw notFound('room')
    return toRoom(row)
  }

  async join(room: Room, input: { name: string; role: string }) {
    if (room.status === 'ended') throw new AppError(409, 'error.room_ended')
    const token = newToken()
    const id = randomUUID()
    // Đếm và ghi trong cùng một giao dịch, để nhiều người vào cùng lúc không vượt giới hạn.
    await this.db.transaction().execute(async (trx) => {
      if ((await this.participantCount(room.id, trx)) >= room.max_participants) {
        throw new AppError(409, 'error.room_full', { params: { max: room.max_participants } })
      }
      await trx
        .insertInto('participants')
        .values({ id, room_id: room.id, ...input, token_hash: sha256(token), joined_at: Date.now() })
        .execute()
    })
    this.onActivity(room.id, id)
    return { participantId: id, token }
  }

  participantByToken(roomId: string, token: string): Promise<Participant | undefined> {
    return this.db
      .selectFrom('participants')
      .select(['id', 'room_id', 'name', 'role'])
      .where('room_id', '=', roomId)
      .where('token_hash', '=', sha256(token))
      .executeTakeFirst()
  }

  participants(roomId: string): Promise<Participant[]> {
    return this.db
      .selectFrom('participants')
      .select(['id', 'room_id', 'name', 'role'])
      .where('room_id', '=', roomId)
      .orderBy('joined_at')
      .execute()
  }

  async participantCount(roomId: string, db: DB = this.db) {
    const row = await db
      .selectFrom('participants')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .where('room_id', '=', roomId)
      .executeTakeFirstOrThrow()
    return row.n
  }

  async answerCount(room: Room) {
    const question = room.questions[room.current_index]
    if (!question) return 0
    const row = await this.db
      .selectFrom('answers')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .where('room_id', '=', room.id)
      .where('question_id', '=', question.id)
      .executeTakeFirstOrThrow()
    return row.n
  }

  /** Mỗi người chỉ trả lời mỗi câu một lần, và chỉ khi câu đó đang mở. */
  async answer(roomId: string, participant: Participant, token: string, input: AnswerInput) {
    await this.db.transaction().execute(async (trx) => {
      const row = await trx.selectFrom('rooms').selectAll().where('id', '=', roomId).executeTakeFirst()
      if (!row) throw notFound('room')
      const room = toRoom(row)
      const question = room.questions[room.current_index]
      if (room.status !== 'question' || question?.id !== input.questionId) {
        throw new AppError(409, 'error.question_closed')
      }
      const choices = [...new Set(input.choices)]
      if (question.type === 'open') {
        if (!input.text) throw new AppError(422, 'error.write_answer')
      } else {
        if (!choices.length) throw new AppError(422, 'error.choose')
        if (question.type === 'single' && choices.length > 1) throw new AppError(422, 'error.choose_one')
        if (choices.some((id) => !question.options.some((o) => o.id === id))) {
          throw new AppError(422, 'error.bad_option')
        }
      }
      const result = await trx
        .insertInto('answers')
        .values({
          id: randomUUID(),
          room_id: roomId,
          question_id: question.id,
          voter_key: voterKey(token, question.id),
          participant_id: room.tracking === 'identified' ? participant.id : null,
          choices: JSON.stringify(question.type === 'open' ? [] : choices),
          text: question.type === 'open' ? input.text : '',
        })
        .onConflict((oc) => oc.column('voter_key').doNothing())
        .executeTakeFirst()
      if (!result.numInsertedOrUpdatedRows) throw new AppError(409, 'error.already_answered')
    })
    this.onActivity(roomId, participant.id)
  }

  /** Câu trả lời của chính người giữ token, theo id câu hỏi. */
  async ownAnswers(room: Room, token: string) {
    const keys = new Map(room.questions.map((q) => [voterKey(token, q.id), q.id]))
    const rows = await this.db
      .selectFrom('answers')
      .select(['voter_key', 'choices', 'text'])
      .where('voter_key', 'in', [...keys.keys()])
      .execute()
    return new Map(
      rows.map((r) => [keys.get(r.voter_key)!, { choices: JSON.parse(r.choices) as string[], text: r.text }]),
    )
  }

  // ---- Thống kê ----

  /** Kết quả các câu đã đóng. Câu đang mở không được trả về. */
  async results(room: Room): Promise<QuestionResult[]> {
    const closed =
      room.status === 'question' ? room.current_index : room.status === 'lobby' ? 0 : room.current_index + 1
    const participants = room.tracking === 'identified' ? await this.participants(room.id) : []
    return Promise.all(room.questions.slice(0, closed).map((q) => this.result(room, q, participants)))
  }

  async result(room: Room, question: Question, participants?: Participant[]): Promise<QuestionResult> {
    const rows = await this.db
      .selectFrom('answers')
      .select(['participant_id', 'choices', 'text'])
      .where('room_id', '=', room.id)
      .where('question_id', '=', question.id)
      .orderBy('id')
      .execute()
    const answers = rows.map((r) => ({ ...r, choices: JSON.parse(r.choices) as string[] }))
    const options = question.options.map((o) => {
      const count = answers.filter((a) => a.choices.includes(o.id)).length
      return { ...o, count, percent: percent(count, answers.length) }
    })

    let people: QuestionResult['people'] = null
    if (room.tracking === 'identified') {
      const byPerson = new Map(answers.map((a) => [a.participant_id, a]))
      people = (participants ?? (await this.participants(room.id))).map((p) => {
        const a = byPerson.get(p.id)
        return {
          id: p.id,
          name: p.name,
          role: p.role,
          answered: !!a,
          answer: a ? (question.type === 'open' ? a.text : [...a.choices].sort().join(', ')) : '',
          correct: a ? isCorrect(question, a.choices) : null,
        }
      })
    }

    return {
      question,
      answered: answers.length,
      hasKey: hasKey(question),
      correct: answers.filter((a) => isCorrect(question, a.choices)).length,
      options,
      texts: answers.filter((a) => a.text).map((a) => a.text),
      people,
    }
  }
}

/** Số câu trả lời đúng, sai của từng câu. Tỉ lệ tính trên số người đã trả lời câu đó. */
export function tallyQuestions(results: QuestionResult[], joined: number): QuestionTally[] {
  return results.map((r, i) => {
    const correctPercent = percent(r.correct, r.answered)
    return {
      number: i + 1,
      text: r.question.text,
      hasKey: r.hasKey,
      answered: r.answered,
      correct: r.correct,
      wrong: r.hasKey ? r.answered - r.correct : 0,
      unanswered: joined - r.answered,
      correctPercent,
      wrongPercent: r.hasKey && r.answered ? 100 - correctPercent : 0,
    }
  })
}

/** Kết quả của từng người. Chỉ có dữ liệu khi phòng ở chế độ rõ ràng. */
export function tallyPeople(results: QuestionResult[]): PersonTally[] {
  const tallies = new Map<string, PersonTally>()
  for (const r of results) {
    for (const p of r.people ?? []) {
      let t = tallies.get(p.id)
      if (!t) tallies.set(p.id, (t = { id: p.id, name: p.name, role: p.role, correct: 0, wrong: 0, unanswered: 0 }))
      if (!p.answered) t.unanswered++
      else if (p.correct === true) t.correct++
      else if (p.correct === false) t.wrong++
    }
  }
  return [...tallies.values()]
}
