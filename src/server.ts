import { serve } from '@hono/node-server'
import { WebSocketServer, type WebSocket } from 'ws'
import { createApp } from './app.js'
import { loadConfig, type Config } from './config.js'
import { openDatabase } from './db.js'

const HEARTBEAT = 30_000

export async function start(config: Config) {
  const db = await openDatabase(config.databasePath)
  const { app, services } = createApp(db, config)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 })

  // Ping định kỳ: giữ kết nối qua proxy và dọn các máy đã mất mạng.
  const alive = new WeakSet<WebSocket>()
  wss.on('connection', (ws) => {
    alive.add(ws)
    ws.on('pong', () => alive.add(ws))
    ws.on('error', () => ws.terminate())
  })
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate()
      else {
        alive.delete(ws)
        ws.ping()
      }
    }
  }, HEARTBEAT)

  const { server, port } = await new Promise<{ server: ReturnType<typeof serve>; port: number }>((resolve, reject) => {
    const server = serve({ fetch: app.fetch, port: config.port, websocket: { server: wss } }, (info) =>
      resolve({ server, port: info.port }),
    )
    server.once('error', reject)
  })
  await services.rooms.resume()

  const stop = async () => {
    clearInterval(heartbeat)
    services.rooms.stop()
    for (const ws of wss.clients) ws.terminate()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await db.destroy()
  }
  return { port, services, stop }
}

if (process.argv[1] === import.meta.filename) {
  const { port, stop } = await start(loadConfig())
  console.log(`Qining đang chạy tại http://localhost:${port}`)
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void stop().then(() => process.exit(0)))
  }
}
