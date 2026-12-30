import { upgradeWebSocket } from '@hono/bun'
import { Hono } from 'hono'
import type { WSContext } from 'hono/ws'
import { AppError } from '../errors.js'
import { parseLang } from '../i18n.js'
import { currentUser, type Services } from './context.js'

const HELLO_TIMEOUT = 10_000

export function wsRoutes({ config, auth, rooms, live }: Services) {
  const ws = new Hono()

  // Chủ phòng: xác thực bằng cookie, nên phải kiểm tra Origin để site khác không mượn được phiên.
  ws.get(
    '/host/:id',
    async (c, next) => {
      const from = c.req.header('origin')
      const allowed = [c.req.header('host'), config.publicUrl && new URL(config.publicUrl).host]
      if (!from || !URL.canParse(from) || !allowed.includes(new URL(from).host)) throw new AppError(403, 'error.origin')
      await next()
    },
    upgradeWebSocket(async (c) => {
      const user = await currentUser(c, auth)
      if (!user) throw new AppError(401, 'error.login_required')
      const room = await rooms.owned(user.id, c.req.param('id')!)
      // Adapter Bun tạo WSContext mới cho mỗi sự kiện, nên phải giữ lại đúng cái đã đăng ký để gỡ ra.
      let joined: WSContext | undefined
      return {
        onOpen: (_e, socket) => {
          joined = socket
          void live.addHost(socket, room, user.settings.language).catch(() => socket.close(1011))
        },
        onClose: () => joined && live.drop(joined, room.id),
      }
    }),
  )

  // Người tham gia: gửi token trong tin nhắn đầu tiên, để token không nằm trong URL hay log.
  ws.get(
    '/play/:code',
    upgradeWebSocket(async (c) => {
      const room = await rooms.byCode(c.req.param('code')!)
      const lang = parseLang(c.req.query('lang')) ?? room.language
      let greeted = false
      let closed = false
      let joined: WSContext | undefined
      let timer: NodeJS.Timeout
      const hello = async (socket: WSContext, data: unknown) => {
        const token = parseHello(data)
        const participant = token && (await rooms.participantByToken(room.id, token))
        if (!participant) return socket.close(4401, 'unknown participant')
        if (closed) return
        joined = socket
        await live.addPlayer(socket, room, { participant, token, lang })
      }
      return {
        onOpen: (_e, socket) => {
          timer = setTimeout(() => socket.close(4401, 'no hello'), HELLO_TIMEOUT)
        },
        onMessage: (e, socket) => {
          if (greeted) return
          greeted = true
          clearTimeout(timer)
          void hello(socket, e.data).catch(() => socket.close(1011))
        },
        onClose: () => {
          closed = true
          clearTimeout(timer)
          if (joined) live.drop(joined, room.id)
        },
      }
    }),
  )

  return ws
}

function parseHello(data: unknown): string | null {
  if (typeof data !== 'string') return null
  try {
    const message = JSON.parse(data)
    return message?.type === 'hello' && typeof message.token === 'string' ? message.token : null
  } catch {
    return null
  }
}
