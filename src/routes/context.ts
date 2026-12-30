import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import type { z } from 'zod'
import type { AuthService, User } from '../auth.js'
import type { Config } from '../config.js'
import { AppError } from '../errors.js'
import type { Live } from '../live.js'
import type { QuizService } from '../quizzes.js'
import type { RoomService } from '../rooms.js'

export interface Services {
  config: Config
  auth: AuthService
  quizzes: QuizService
  rooms: RoomService
  live: Live
}
export type Env = { Variables: { user: User } }

export const LOGIN_COOKIE = 'qining_login'

export const origin = (c: Context, config: Config) => config.publicUrl ?? new URL(c.req.url).origin

export const joinUrl = (c: Context, config: Config, code: string) => `${origin(c, config)}/p/${code}`

export function clientIp(c: Context, config: Config) {
  if (config.trustProxy) {
    const last = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()
    if (last) return last
  }
  return getConnInfo(c).remote.address ?? 'unknown'
}

export const bearer = (c: Context) => c.req.header('authorization')?.match(/^Bearer (\S+)$/i)?.[1]

export async function currentUser(c: Context, auth: AuthService) {
  const cookie = getCookie(c, LOGIN_COOKIE)
  return cookie ? auth.userByLogin(cookie) : undefined
}

/** Cookie đăng nhập (trang quản trị) hoặc khoá API (hệ thống tích hợp). */
export const requireUser = (auth: AuthService) =>
  createMiddleware<Env>(async (c, next) => {
    const key = bearer(c)
    const user = key ? await auth.userByApiKey(key) : await currentUser(c, auth)
    if (!user) throw new AppError(401, 'Bạn cần đăng nhập.')
    c.set('user', user)
    await next()
  })

/**
 * Chỉ nhận JSON. Trình duyệt không gửi được JSON sang site khác nếu không có CORS,
 * nên điều kiện này đồng thời chặn CSRF.
 */
export async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  if (!c.req.header('content-type')?.startsWith('application/json')) {
    throw new AppError(415, 'Yêu cầu phải có Content-Type: application/json.')
  }
  const raw = await c.req.json().catch(() => {
    throw new AppError(400, 'JSON không hợp lệ.')
  })
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    throw new AppError(422, issue.message, issue.path as (string | number)[])
  }
  return parsed.data
}
