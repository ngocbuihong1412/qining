import { t, type Lang, type MessageKey } from './i18n.js'
import type { QuestionResult, Room } from './rooms.js'

/** Thêm dấu nháy trước ký tự mở đầu công thức, để Excel không chạy nội dung do người tham gia nhập. */
const cell = (value: string | number) => {
  const s = String(value)
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`
}

export function resultsCsv(room: Room, results: QuestionResult[], lang: Lang) {
  const header = (...keys: MessageKey[]) => keys.map((key) => t(lang, key))
  const verdict = (v: boolean | null) => (v === null ? '' : t(lang, v ? 'common.correct' : 'common.wrong'))
  const rows: (string | number)[][] = []
  if (room.tracking === 'identified') {
    rows.push(header('csv.no', 'csv.question', 'csv.name', 'csv.role', 'csv.answer', 'csv.result'))
    results.forEach((r, i) => {
      for (const p of r.people ?? []) {
        rows.push([i + 1, r.question.text, p.name, p.role, p.answered ? p.answer : t(lang, 'csv.not_answered'), verdict(p.correct)])
      }
    })
  } else {
    rows.push(header('csv.no', 'csv.question', 'csv.option', 'csv.correct_option', 'csv.votes', 'csv.percent'))
    results.forEach((r, i) => {
      for (const o of r.options) {
        rows.push([i + 1, r.question.text, `${o.id}. ${o.text}`, o.correct ? 'x' : '', o.count, o.percent])
      }
      for (const t of r.texts) rows.push([i + 1, r.question.text, t, '', 1, ''])
    })
  }
  // BOM để Excel nhận đúng chữ có dấu, chữ Hán, chữ Ả Rập.
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}
