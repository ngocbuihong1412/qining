import { getConnInfo } from '@hono/bun'
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import type { z } from 'zod'
import type { AuthService, User } from '../auth.js'
import type { Config } from '../config.js'
import { AppError, issueParams } from '../errors.js'
import { DEFAULT_LANG, acceptLang, parseLang, type Lang } from '../i18n.js'
import type { Live } from '../live.js'
import type { QuizService } from '../quizzes.js'
import type { RoomService } from '../rooms.js'
import type { Look } from '../views.js'

export interface Services {
  config: Config
  auth: AuthService
  quizzes: QuizService
  rooms: RoomService
  live: Live
}
export type Env = { Variables: { user: User } }

export const LOGIN_COOKIE = 'qining_login'
const LANG_COOKIE = 'qining_lang'
const THEME_COOKIE = 'qining_theme'
const YEAR = 365 * 86400

/** Ghi nhớ ngôn ngữ và giao diện cho các trang không cần đăng nhập. */
function remember(c: Context, name: string, value: string) {
  if (getCookie(c, name) !== value) setCookie(c, name, value, { path: '/', maxAge: YEAR, sameSite: 'Lax', httpOnly: true })
}

/**
 * Trang công khai: ?lang= vừa chọn, rồi lựa chọn đã nhớ, rồi ngôn ngữ của phòng, cuối cùng là tiếng Anh.
 * Đọc thẳng ?lang= vì trong iframe trình duyệt có thể không lưu cookie.
 */
export function publicLook(c: Context, fallback: Lang = DEFAULT_LANG): Look {
  const chosen = parseLang(c.req.query('lang'))
  if (chosen) remember(c, LANG_COOKIE, chosen)
  const theme = getCookie(c, THEME_COOKIE)
  return {
    lang: chosen ?? parseLang(getCookie(c, LANG_COOKIE)) ?? fallback,
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    signedIn: !!getCookie(c, LOGIN_COOKIE),
    canRegister: c.get('canRegister'),
  }
}

/** Trang quản trị: theo cấu hình của tài khoản, và ghi nhớ luôn cho các trang công khai trên máy này. */
export function userLook(c: Context, { settings }: User): Look {
  remember(c, LANG_COOKIE, settings.language)
  remember(c, THEME_COOKIE, settings.theme)
  return { lang: settings.language, theme: settings.theme }
}

/** REST API: theo Accept-Language. Trang web luôn gửi ngôn ngữ đang hiển thị trong header này. */
export const apiLang = (c: Context) => acceptLang(c.req.header('accept-language'))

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
    if (!user) throw new AppError(401, 'error.login_required')
    c.set('user', user)
    await next()
  })

/**
 * Chỉ nhận JSON. Trình duyệt không gửi được JSON sang site khác nếu không có CORS,
 * nên điều kiện này đồng thời chặn CSRF.
 */
export async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  if (!c.req.header('content-type')?.startsWith('application/json')) {
    throw new AppError(415, 'error.json_type')
  }
  const raw = await c.req.json().catch(() => {
    throw new AppError(400, 'error.json')
  })
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    throw new AppError(422, issue.message, { path: issue.path as (string | number)[], params: issueParams(issue) })
  }
  return parsed.data
}
