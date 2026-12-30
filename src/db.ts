import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Kysely, SqliteDialect, sql, type SqliteDatabase } from 'kysely'
import { Migrator, type Migration } from 'kysely/migration'
import type { Lang } from './i18n.js'

export type QuestionType = 'single' | 'multiple' | 'open'
export type Tracking = 'anonymous' | 'identified'
export type Theme = 'system' | 'light' | 'dark'
export type RoomStatus = 'lobby' | 'question' | 'reveal' | 'ended'

export interface Option {
  id: string
  text: string
  correct: boolean
}

export interface Question {
  id: string
  type: QuestionType
  text: string
  options: Option[]
  sampleAnswer: string
}

export interface Schema {
  users: {
    id: string
    name: string
    email: string
    password_hash: string
    api_key_hash: string | null
    created_at: number
    theme: Theme
    language: Lang
    /** Số người tối đa điền sẵn khi mở phòng. */
    max_participants: number
  }
  logins: { token_hash: string; user_id: string; expires_at: number }
  quizzes: {
    id: string
    user_id: string
    title: string
    description: string
    created_at: number
    updated_at: number
  }
  questions: {
    id: string
    quiz_id: string
    position: number
    type: QuestionType
    text: string
    options: string
    sample_answer: string
  }
  rooms: {
    id: string
    user_id: string
    quiz_id: string | null
    code: string
    title: string
    /** Bản chụp câu hỏi lúc mở phòng: sửa bộ câu hỏi sau đó không làm lệch kết quả. */
    questions: string
    tracking: Tracking
    advance: 'manual' | 'auto'
    seconds: number
    /** 1: hiện đáp án và thống kê sau mỗi câu. 0: đóng câu là sang thẳng câu kế tiếp. */
    show_answers: number
    max_participants: number
    /** Ngôn ngữ của người mở phòng, dùng cho người tham gia chưa tự chọn. */
    language: Lang
    status: RoomStatus
    current_index: number
    /** Tăng mỗi lần chuyển trạng thái, để hai lệnh chuyển câu trùng nhau không nhảy cóc. */
    version: number
    phase_ends_at: number | null
    created_at: number
    ended_at: number | null
  }
  participants: {
    id: string
    room_id: string
    name: string
    role: string
    token_hash: string
    joined_at: number
  }
  answers: {
    id: string
    room_id: string
    question_id: string
    /** Băm từ token của người trả lời: chặn trả lời hai lần mà không cần biết đó là ai. */
    voter_key: string
    /** Luôn null khi phòng ở chế độ ẩn danh. */
    participant_id: string | null
    choices: string
    text: string
  }
}

export type DB = Kysely<Schema>

const migrations: Record<string, Migration> = {
  '001_init': {
    async up(db: Kysely<unknown>) {
      const statements = [
        sql`create table users (
          id text primary key, name text not null, email text not null unique,
          password_hash text not null, api_key_hash text unique, created_at integer not null)`,
        sql`create table logins (
          token_hash text primary key, user_id text not null references users(id) on delete cascade,
          expires_at integer not null)`,
        sql`create table quizzes (
          id text primary key, user_id text not null references users(id) on delete cascade,
          title text not null, description text not null,
          created_at integer not null, updated_at integer not null)`,
        sql`create index quizzes_user on quizzes(user_id, updated_at)`,
        sql`create table questions (
          id text primary key, quiz_id text not null references quizzes(id) on delete cascade,
          position integer not null, type text not null check (type in ('single','multiple','open')),
          text text not null, options text not null, sample_answer text not null,
          unique (quiz_id, position))`,
        sql`create table rooms (
          id text primary key, user_id text not null references users(id) on delete cascade,
          quiz_id text references quizzes(id) on delete set null, code text not null unique,
          title text not null, questions text not null,
          tracking text not null check (tracking in ('anonymous','identified')),
          advance text not null check (advance in ('manual','auto')), seconds integer not null,
          status text not null check (status in ('lobby','question','reveal','ended')),
          current_index integer not null, version integer not null, phase_ends_at integer,
          created_at integer not null, ended_at integer)`,
        sql`create index rooms_user on rooms(user_id, created_at)`,
        sql`create index rooms_quiz on rooms(quiz_id)`,
        sql`create table participants (
          id text primary key, room_id text not null references rooms(id) on delete cascade,
          name text not null, role text not null, token_hash text not null unique, joined_at integer not null)`,
        sql`create index participants_room on participants(room_id, joined_at)`,
        // WITHOUT ROWID: không để lại thứ tự ghi, vốn có thể làm lộ danh tính ở chế độ ẩn danh.
        sql`create table answers (
          id text primary key, room_id text not null references rooms(id) on delete cascade,
          question_id text not null, voter_key text not null unique,
          participant_id text references participants(id) on delete cascade,
          choices text not null, text text not null) without rowid`,
        sql`create index answers_question on answers(room_id, question_id)`,
        sql`create index answers_participant on answers(participant_id)`,
      ]
      for (const s of statements) await s.execute(db)
    },
  },
  '002_show_answers': {
    async up(db: Kysely<unknown>) {
      // Mặc định 1 để các phòng đã mở trước đó giữ nguyên cách chạy cũ.
      await sql`alter table rooms add column show_answers integer not null default 1`.execute(db)
    },
  },
  '003_settings': {
    async up(db: Kysely<unknown>) {
      // Dữ liệu có từ trước giữ nguyên cách chạy cũ: giao diện tiếng Việt, phòng nhận tối đa 1000 người.
      // Tài khoản và phòng tạo sau này luôn ghi rõ các giá trị này.
      const statements = [
        sql`alter table users add column theme text not null default 'system'`,
        sql`alter table users add column language text not null default 'vi'`,
        sql`alter table users add column max_participants integer not null default 50`,
        sql`alter table rooms add column max_participants integer not null default 1000`,
        sql`alter table rooms add column language text not null default 'vi'`,
      ]
      for (const s of statements) await s.execute(db)
    },
  },
}

/** Kysely viết cho better-sqlite3: tham số truyền thành mảng, và `reader` cho biết câu lệnh có trả về dòng hay không. */
const forKysely = (sqlite: Database): SqliteDatabase => ({
  close: () => sqlite.close(),
  get inTransaction() {
    return sqlite.inTransaction
  },
  prepare(source) {
    const statement = sqlite.prepare<unknown, any[]>(source)
    return {
      reader: statement.columnNames.length > 0,
      all: (params) => statement.all(...params),
      run: (params) => statement.run(...params),
      iterate: (params) => statement.iterate(...params),
    }
  },
})

export async function openDatabase(path: string): Promise<DB> {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const sqlite = new Database(path)
  sqlite.run('pragma journal_mode = WAL')
  sqlite.run('pragma foreign_keys = ON')
  sqlite.run('pragma busy_timeout = 5000')
  const db = new Kysely<Schema>({ dialect: new SqliteDialect({ database: forKysely(sqlite) }) })
  const { error } = await new Migrator({ db, provider: { getMigrations: async () => migrations } }).migrateToLatest()
  if (error) throw error
  return db
}
