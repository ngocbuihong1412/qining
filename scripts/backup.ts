/**
 * Sao lưu cơ sở dữ liệu, dùng được cả khi ứng dụng đang chạy: bun run backup [file đích]
 * Không ghi đè file đã có.
 */
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadConfig } from '../src/config.js'

const { databasePath } = loadConfig()
const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')
const target = process.argv[2] ?? join(dirname(databasePath), `backup-${stamp}.db`)

if (!existsSync(databasePath)) {
  console.error(`Database not found: ${databasePath}`)
  process.exit(1)
}
if (existsSync(target)) {
  console.error(`File already exists: ${target}`)
  process.exit(1)
}
const db = new Database(databasePath, { readwrite: true })
db.run('pragma busy_timeout = 5000')
db.run('vacuum into ?', [target])
db.close()
console.log(`Backup saved: ${target}`)
