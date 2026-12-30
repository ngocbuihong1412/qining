import { randomUUID } from 'node:crypto'
import type { DB, Question, Schema } from './db.js'
import { notFound } from './errors.js'
import { OPTION_IDS, type QuizInput } from './schemas.js'

const toQuestion = (row: Schema['questions']): Question => ({
  id: row.id,
  type: row.type,
  text: row.text,
  options: JSON.parse(row.options),
  sampleAnswer: row.sample_answer,
})

export class QuizService {
  constructor(private readonly db: DB) {}

  list(userId: string) {
    return this.db
      .selectFrom('quizzes')
      .select((eb) => [
        'id',
        'title',
        'description',
        'updated_at as updatedAt',
        eb
          .selectFrom('questions')
          .select((q) => q.fn.countAll<number>().as('n'))
          .whereRef('questions.quiz_id', '=', 'quizzes.id')
          .as('questionCount'),
      ])
      .where('user_id', '=', userId)
      .orderBy('updated_at', 'desc')
      .execute()
  }

  async get(userId: string, id: string) {
    const quiz = await this.db
      .selectFrom('quizzes')
      .select(['id', 'title', 'description', 'updated_at as updatedAt'])
      .where('id', '=', id)
      .where('user_id', '=', userId)
      .executeTakeFirst()
    if (!quiz) throw notFound('bộ câu hỏi')
    const rows = await this.db.selectFrom('questions').selectAll().where('quiz_id', '=', id).orderBy('position').execute()
    return { ...quiz, questions: rows.map(toQuestion) }
  }

  async create(userId: string, input: QuizInput) {
    const id = randomUUID()
    const now = Date.now()
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('quizzes')
        .values({ id, user_id: userId, title: input.title, description: input.description, created_at: now, updated_at: now })
        .execute()
      await writeQuestions(trx, id, input)
    })
    return this.get(userId, id)
  }

  /** Ghi đè toàn bộ nội dung bộ câu hỏi. */
  async replace(userId: string, id: string, input: QuizInput) {
    await this.db.transaction().execute(async (trx) => {
      const result = await trx
        .updateTable('quizzes')
        .set({ title: input.title, description: input.description, updated_at: Date.now() })
        .where('id', '=', id)
        .where('user_id', '=', userId)
        .executeTakeFirst()
      if (!result.numUpdatedRows) throw notFound('bộ câu hỏi')
      await trx.deleteFrom('questions').where('quiz_id', '=', id).execute()
      await writeQuestions(trx, id, input)
    })
    return this.get(userId, id)
  }

  async remove(userId: string, id: string) {
    const result = await this.db
      .deleteFrom('quizzes')
      .where('id', '=', id)
      .where('user_id', '=', userId)
      .executeTakeFirst()
    if (!result.numDeletedRows) throw notFound('bộ câu hỏi')
  }
}

async function writeQuestions(db: DB, quizId: string, input: QuizInput) {
  for (const [position, q] of input.questions.entries()) {
    const options = q.type === 'open' ? [] : q.options.map((o, i) => ({ id: OPTION_IDS[i], ...o }))
    await db
      .insertInto('questions')
      .values({
        id: randomUUID(),
        quiz_id: quizId,
        position,
        type: q.type,
        text: q.text,
        options: JSON.stringify(options),
        sample_answer: q.type === 'open' ? q.sampleAnswer : '',
      })
      .execute()
  }
}
