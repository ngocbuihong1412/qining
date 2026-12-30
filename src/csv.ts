import type { QuestionResult, Room } from './rooms.js'

/** Thêm dấu nháy trước ký tự mở đầu công thức, để Excel không chạy nội dung do người tham gia nhập. */
const cell = (value: string | number) => {
  const s = String(value)
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`
}

const verdict = (v: boolean | null) => (v === null ? '' : v ? 'Đúng' : 'Sai')

export function resultsCsv(room: Room, results: QuestionResult[]) {
  const rows: (string | number)[][] = []
  if (room.tracking === 'identified') {
    rows.push(['Câu', 'Câu hỏi', 'Họ tên', 'Chức vụ', 'Trả lời', 'Kết quả'])
    results.forEach((r, i) => {
      for (const p of r.people ?? []) {
        rows.push([i + 1, r.question.text, p.name, p.role, p.answered ? p.answer : 'Chưa trả lời', verdict(p.correct)])
      }
    })
  } else {
    rows.push(['Câu', 'Câu hỏi', 'Đáp án', 'Đáp án đúng', 'Số lượt', 'Tỉ lệ %'])
    results.forEach((r, i) => {
      for (const o of r.options) {
        rows.push([i + 1, r.question.text, `${o.id}. ${o.text}`, o.correct ? 'x' : '', o.count, o.percent])
      }
      for (const t of r.texts) rows.push([i + 1, r.question.text, t, '', 1, ''])
    })
  }
  // BOM để Excel nhận đúng tiếng Việt.
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}
