import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { DB, Schema } from './db.js'
import { AppError } from './errors.js'
import { DEFAULT_LANG, type Lang } from './i18n.js'
import { DEFAULT_PARTICIPANTS, type ProfileInput, type Settings } from './schemas.js'

const LOGIN_DAYS = 30
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export interface User {
  id: string
  name: string
  email: string
  settings: Settings
}

const USER_COLUMNS = ['users.id', 'users.name', 'users.email', 'users.theme', 'users.language', 'users.max_participants'] as const
const toUser = (row: Pick<Schema['users'], 'id' | 'name' | 'email' | 'theme' | 'language' | 'max_participants'>): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  settings: { theme: row.theme, language: row.language, maxParticipants: row.max_participants },
})

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const newToken = () => randomBytes(32).toString('base64url')

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))),
  )

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}.${(await derive(password, salt)).toString('base64')}`
}

async function verifyPassword(password: string, stored: string) {
  const [salt = '', hash = ''] = stored.split('.')
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64')), Buffer.from(hash, 'base64'))
}

// So khớp với giá trị giả khi email không tồn tại, để thời gian phản hồi không tiết lộ điều đó.
const dummyHash = hashPassword(newToken())

export class AuthService {
  constructor(private readonly db: DB) {}

  async register(input: { name: string; email: string; password: string }, language: Lang = DEFAULT_LANG): Promise<{ id: string; name: string; email: string }> {
    const user = { id: randomUUID(), name: input.name, email: input.email }
    const result = await this.db
      .insertInto('users')
      .values({
        ...user,
        password_hash: await hashPassword(input.password),
        api_key_hash: null,
        created_at: Date.now(),
        theme: 'system',
        language,
        max_participants: DEFAULT_PARTICIPANTS,
      })
      .onConflict((oc) => oc.column('email').doNothing())
      .executeTakeFirst()
    if (!result.numInsertedOrUpdatedRows) throw new AppError(409, 'error.email_taken', { path: ['email'] })
    return user
  }

  async verify(email: string, password: string) {
    const row = await this.db.selectFrom('users').selectAll().where('email', '=', email).executeTakeFirst()
    const ok = await verifyPassword(password, row?.password_hash ?? (await dummyHash))
    if (!row || !ok) throw new AppError(401, 'error.bad_login')
    return { id: row.id, name: row.name, email: row.email }
  }

  profile(userId: string) {
    return this.db
      .selectFrom('users')
      .select(['id', 'name', 'email', 'created_at as createdAt'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow()
  }

  async updateProfile(user: User, input: ProfileInput) {
    if (input.email !== user.email) {
      // Email là tên đăng nhập, nên ai mượn được máy đang đăng nhập cũng không tự đổi được.
      await this.checkPassword(user.id, input.currentPassword)
    }
    await this.db
      .updateTable('users')
      .set({ name: input.name, email: input.email })
      .where('id', '=', user.id)
      .execute()
      .catch((err) => {
        if (err?.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw err
        throw new AppError(409, 'error.email_used', { path: ['email'] })
      })
    return { id: user.id, name: input.name, email: input.email }
  }

  async updateSettings(userId: string, { theme, language, maxParticipants }: Settings) {
    await this.db
      .updateTable('users')
      .set({ theme, language, max_participants: maxParticipants })
      .where('id', '=', userId)
      .execute()
  }

  /** Đổi mật khẩu và đăng xuất mọi thiết bị, trừ phiên keepLogin. Gọi bằng khoá API thì không có phiên nào để giữ. */
  async changePassword(userId: string, currentPassword: string, newPassword: string, keepLogin?: string) {
    await this.checkPassword(userId, currentPassword)
    const password_hash = await hashPassword(newPassword)
    await this.db.transaction().execute(async (trx) => {
      await trx.updateTable('users').set({ password_hash }).where('id', '=', userId).execute()
      await trx
        .deleteFrom('logins')
        .where('user_id', '=', userId)
        .where('token_hash', '!=', keepLogin ? sha256(keepLogin) : '')
        .execute()
    })
  }

  private async checkPassword(userId: string, password: string) {
    const row = await this.db
      .selectFrom('users')
      .select('password_hash')
      .where('id', '=', userId)
      .executeTakeFirstOrThrow()
    if (!(await verifyPassword(password, row.password_hash))) {
      throw new AppError(403, 'error.bad_password', { path: ['currentPassword'] })
    }
  }

  async startLogin(userId: string) {
    const token = newToken()
    const maxAge = LOGIN_DAYS * 86400
    await this.db.deleteFrom('logins').where('expires_at', '<', Date.now()).execute()
    await this.db
      .insertInto('logins')
      .values({ token_hash: sha256(token), user_id: userId, expires_at: Date.now() + maxAge * 1000 })
      .execute()
    return { token, maxAge }
  }

  async endLogin(token: string) {
    await this.db.deleteFrom('logins').where('token_hash', '=', sha256(token)).execute()
  }

  async userByLogin(token: string): Promise<User | undefined> {
    const row = await this.db
      .selectFrom('logins')
      .innerJoin('users', 'users.id', 'logins.user_id')
      .select(USER_COLUMNS)
      .where('token_hash', '=', sha256(token))
      .where('expires_at', '>', Date.now())
      .executeTakeFirst()
    return row && toUser(row)
  }

  async userByApiKey(key: string): Promise<User | undefined> {
    const row = await this.db
      .selectFrom('users')
      .select(USER_COLUMNS)
      .where('api_key_hash', '=', sha256(key))
      .executeTakeFirst()
    return row && toUser(row)
  }

  /** Tạo khoá mới và vô hiệu khoá cũ. Khoá chỉ hiện một lần. */
  async rotateApiKey(userId: string) {
    const key = `qn_${newToken()}`
    await this.db.updateTable('users').set({ api_key_hash: sha256(key) }).where('id', '=', userId).execute()
    return key
  }
}

/** Giới hạn số lần thử trong bộ nhớ, đủ cho một tiến trình duy nhất. */
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>()
  constructor(private readonly max: number, private readonly windowMs: number) {}

  hit(key: string) {
    const now = Date.now()
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.resetAt < now) this.hits.delete(k)
    const entry = this.hits.get(key)
    if (!entry || entry.resetAt < now) return void this.hits.set(key, { count: 1, resetAt: now + this.windowMs })
    if (++entry.count > this.max) throw new AppError(429, 'error.too_many')
  }

  clear(key: string) {
    this.hits.delete(key)
  }
}
