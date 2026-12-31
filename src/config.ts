export interface Config {
  port: number
  databasePath: string
  /** Địa chỉ công khai, dùng để tạo link tham gia. Bỏ trống thì lấy theo request. */
  publicUrl: string | null
  /** Các origin được phép nhúng kênh tham gia bằng iframe. */
  embedOrigins: string[]
  /** Chỉ bật khi chạy sau reverse proxy có ghi X-Forwarded-For. */
  trustProxy: boolean
  /** Tắt đi thì không ai tạo thêm được tài khoản người tổ chức. */
  allowRegistration: boolean
  /** Thời gian hiện đáp án trước khi tự chuyển câu. */
  revealSeconds: number
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 3000),
    databasePath: env.DATABASE_PATH ?? 'data/qining.db',
    publicUrl: env.PUBLIC_URL?.replace(/\/+$/, '') || null,
    embedOrigins: (env.EMBED_ORIGINS ?? '').split(/[\s,]+/).filter(Boolean),
    trustProxy: env.TRUST_PROXY === 'true',
    allowRegistration: env.ALLOW_REGISTRATION !== 'false',
    revealSeconds: Number(env.REVEAL_SECONDS ?? 10),
  }
}
