import { websocket } from '@hono/bun'
import { createApp } from './app.js'
import { loadConfig, type Config } from './config.js'
import { openDatabase } from './db.js'

/** Thời gian tối đa chờ các request đang xử lý khi tắt máy chủ. */
const STOP_TIMEOUT = 5_000

export async function start(config: Config) {
  const db = await openDatabase(config.databasePath)
  const { app, services } = createApp(db, config)
  const server = Bun.serve({
    port: config.port,
    development: false,
    fetch: app.fetch,
    // Bun tự ping khi kết nối im lặng gần hết idleTimeout (giây): giữ kết nối qua proxy và dọn các máy đã mất mạng.
    websocket: { ...websocket, maxPayloadLength: 4096, idleTimeout: 40 },
  })
  await services.rooms.resume()

  const stop = async () => {
    services.rooms.stop()
    // Không chờ promise của server.stop(): Bun 1.3 không bao giờ hoàn tất nó nếu máy chủ từng tự đóng một WebSocket.
    void server.stop()
    const deadline = Date.now() + STOP_TIMEOUT
    while (server.pendingRequests > 0 && Date.now() < deadline) await Bun.sleep(20)
    void server.stop(true)
    await db.destroy()
  }
  return { port: server.port!, services, stop }
}

if (import.meta.main) {
  const { port, stop } = await start(loadConfig())
  console.log(`Qining đang chạy tại http://localhost:${port}`)
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void stop().then(() => process.exit(0)))
  }
}
