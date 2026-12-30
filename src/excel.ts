import { unzipSync } from 'fflate'
import { Parser } from 'saxen'
import type { z } from 'zod'
import { AppError, errorMessage, issueParams } from './errors.js'
import { LANGS, t, type Lang, type MessageKey, type Params } from './i18n.js'
import { OPTION_IDS, quizSchema, type QuizInput } from './schemas.js'

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const MAX_FILE_BYTES = 2 * 1024 * 1024
/** File .xlsx là file nén: một file nhỏ vẫn có thể bung ra rất lớn, nên giới hạn cả dung lượng sau khi giải nén. */
const MAX_UNZIPPED_BYTES = 20 * 1024 * 1024
const MAX_SHEETS = 50
/** Dư cho 100 câu hỏi. Chặn cả file nhỏ có một ô ở dòng cuối cùng của Excel. */
const MAX_ROWS = 500
const MAX_COLUMNS = 40
const MAX_ERRORS_SHOWN = 20

/** Đường dẫn file mẫu theo ngôn ngữ. File do scripts/build-templates.py tạo ra. */
export const templateUrl = (lang: Lang) => `/public/templates/qining-template-${lang}.xlsx`

// ---- Đọc file .xlsx ----

interface Sheet {
  name: string
  /** Theo dòng rồi cột. Ô có định dạng ngày, giờ, phần trăm hoặc tự đặt: giá trị lưu trong file khác với chữ người dùng nhìn thấy. */
  formatted: Map<number, Map<number, string>>
  /** rows[số dòng][số cột], đều tính từ 0. Dòng trống có thể không tồn tại. */
  rows: string[][]
  outOfBounds: boolean
}

type Attrs = Record<string, string>
interface Handlers {
  open?: (name: string, attrs: () => Attrs) => void
  close?: (name: string) => void
  text?: (value: string) => void
}

function parseXml(source: Uint8Array | undefined, { open, close, text }: Handlers) {
  if (!source) return
  const local = (name: string) => name.slice(name.indexOf(':') + 1)
  const parser = new Parser()
  parser.on('error', (err: Error) => {
    throw err
  })
  if (open) parser.on('openTag', (name: string, attrs: () => Attrs) => open(local(name), attrs))
  if (close) parser.on('closeTag', (name: string) => close(local(name)))
  if (text) {
    parser.on('text', (value: string, decode: (s: string) => string) => text(decode(value)))
    parser.on('cdata', (value: string) => text(value))
  }
  parser.parse(new TextDecoder().decode(source))
}

/** Excel ghi ký tự điều khiển dưới dạng _x000D_. */
const unescapeControl = (s: string) =>
  s.replace(/_x([0-9A-F]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\r\n?/g, '\n')

function columnIndex(ref: string) {
  let n = 0
  for (const ch of ref.match(/^[A-Z]+/)?.[0] ?? '') n = n * 26 + ch.charCodeAt(0) - 64
  return n - 1
}

function readSheets(file: Uint8Array): Sheet[] {
  let unzipped = 0
  const parts = unzipSync(file, {
    filter: ({ name, originalSize }) => {
      if (!/^xl\/(workbook|sharedStrings|styles|_rels\/workbook\.xml|worksheets\/[^/]+)\.(xml|rels)$/i.test(name)) return false
      unzipped += originalSize
      if (unzipped > MAX_UNZIPPED_BYTES) throw new AppError(413, 'error.excel_too_big')
      return true
    },
  })
  if (!parts['xl/workbook.xml']) throw new Error('missing workbook')

  const targets = new Map<string, string>()
  parseXml(parts['xl/_rels/workbook.xml.rels'], {
    open(name, attrs) {
      if (name !== 'Relationship') return
      const { Id, Target = '' } = attrs()
      if (Id) targets.set(Id, Target.startsWith('/') ? Target.slice(1) : `xl/${Target}`)
    },
  })

  const found: { name: string; path: string }[] = []
  parseXml(parts['xl/workbook.xml'], {
    open(name, attrs) {
      if (name !== 'sheet') return
      const a = attrs()
      const id = Object.entries(a).find(([key]) => key.endsWith(':id'))?.[1]
      const path = id && targets.get(id)
      if (path && parts[path]) found.push({ name: a.name ?? '', path })
    },
  })
  if (found.length > MAX_SHEETS) throw new AppError(422, 'error.excel_sheets', { params: { max: MAX_SHEETS } })

  const strings: string[] = []
  let phonetic = 0
  let reading = false
  parseXml(parts['xl/sharedStrings.xml'], {
    open(name) {
      if (name === 't') reading = true
      if (name === 'si') strings.push('')
      if (name === 'rPh') phonetic++
    },
    close(name) {
      if (name === 't') reading = false
      if (name === 'rPh') phonetic--
    },
    // Bỏ phần phiên âm mà Excel tiếng Nhật ghi kèm chữ Hán.
    text(value) {
      if (reading && !phonetic && strings.length) strings[strings.length - 1] += value
    },
  })

  // Định dạng số của từng kiểu ô. 0 là General, 1 đến 4 là số thường (0, 0.00, #,##0, #,##0.00), 49 là Text:
  // giá trị lưu cùng nghĩa với chữ hiển thị.
  const plainStyles: boolean[] = []
  let inCellXfs = false
  parseXml(parts['xl/styles.xml'], {
    open(name, attrs) {
      if (name === 'cellXfs') inCellXfs = true
      if (inCellXfs && name === 'xf') plainStyles.push(['0', '1', '2', '3', '4', '49'].includes(attrs().numFmtId ?? '0'))
    },
    close(name) {
      if (name === 'cellXfs') inCellXfs = false
    },
  })

  return found.map(({ name, path }) => readSheet(name, parts[path]!, strings, plainStyles))
}

function readSheet(name: string, source: Uint8Array, strings: string[], plainStyles: boolean[]): Sheet {
  const sheet: Sheet = { name, rows: [], formatted: new Map(), outOfBounds: false }
  let row = -1
  let column = -1
  let cell: Attrs | null = null
  let value = ''
  let reading = false
  let phonetic = 0
  parseXml(source, {
    open(tag, attrs) {
      if (tag === 'row') {
        row = Number(attrs().r ?? row + 2) - 1
        column = -1
      } else if (tag === 'c') {
        cell = attrs()
        column = cell.r ? columnIndex(cell.r) : column + 1
        value = ''
      } else if (tag === 'rPh') phonetic++
      else if (cell && (tag === 'v' || tag === 't')) reading = true
    },
    text(text) {
      if (reading && !phonetic) value += text
    },
    close(tag) {
      if (tag === 'v' || tag === 't') reading = false
      else if (tag === 'rPh') phonetic--
      else if (tag === 'c' && cell) {
        const type = cell.t ?? 'n'
        let shown = value
        if (type === 's') shown = strings[Number(value)] ?? ''
        else if (type === 'b') shown = value === '1' ? 'TRUE' : 'FALSE'
        shown = unescapeControl(shown).trim()
        if (shown) {
          if (!(row >= 0 && row < MAX_ROWS && column >= 0 && column < MAX_COLUMNS)) sheet.outOfBounds = true
          else {
            ;(sheet.rows[row] ??= [])[column] = shown
            const plain = plainStyles[Number(cell.s ?? 0)] ?? true
            if (type === 'd' || (type === 'n' && !plain)) {
              if (!sheet.formatted.has(row)) sheet.formatted.set(row, new Map())
              sheet.formatted.get(row)!.set(column, cell.r ?? '')
            }
          }
        }
        cell = null
      }
    },
  })
  return sheet
}

// ---- Từ bảng tính thành bộ câu hỏi ----

const normalize = (s: string) => s.normalize('NFKC').trim().toLowerCase()

/** Tên cột và hình thức câu hỏi được hiểu ở mọi ngôn ngữ, không phụ thuộc ngôn ngữ của người nhập. */
const byLabel = <T>(entries: [MessageKey, T, Params?][]) =>
  new Map(entries.flatMap(([key, value, params]) => LANGS.map((lang) => [normalize(t(lang, key, params)), value] as const)))

const COLUMNS = byLabel<string>([
  ['excel.type', 'type'],
  ['excel.question', 'question'],
  ['excel.correct', 'correct'],
  ['excel.sample', 'sample'],
  ...OPTION_IDS.map((id): [MessageKey, string, Params] => ['excel.option', id, { id }]),
])
const HEADINGS = byLabel<'title' | 'description'>([
  ['excel.title', 'title'],
  ['excel.description', 'description'],
])
const TYPES = new Map([
  ...byLabel<'single' | 'multiple' | 'open'>([
    ['excel.type_single', 'single'],
    ['excel.type_multiple', 'multiple'],
    ['excel.type_open', 'open'],
  ]),
  ['single', 'single'] as const,
  ['multiple', 'multiple'] as const,
  ['open', 'open'] as const,
])

interface Problem {
  sheet: string
  /** Số dòng như trong Excel. */
  row?: number
  key: string
  params?: Params | ((lang: Lang) => Params)
}

/** Đọc file .xlsx, mỗi sheet thành một bộ câu hỏi. Có bất kỳ lỗi nào thì báo hết các lỗi và không trả về bộ nào. */
export function readQuizzes(file: Uint8Array): QuizInput[] {
  let sheets: Sheet[]
  try {
    sheets = readSheets(file)
  } catch (err) {
    if (err instanceof AppError) throw err
    throw new AppError(422, 'error.excel_unreadable')
  }
  const problems: Problem[] = []
  const quizzes = sheets.filter((s) => s.rows.length || s.outOfBounds).map((s) => toQuiz(s, problems))
  if (problems.length) {
    throw new AppError(422, 'error.excel_invalid', { details: (lang) => describe(problems, lang) })
  }
  if (!quizzes.length) throw new AppError(422, 'error.excel_empty')
  return quizzes as QuizInput[]
}

function describe(problems: Problem[], lang: Lang) {
  const lines = problems.slice(0, MAX_ERRORS_SHOWN).map(({ sheet, row, key, params }) => {
    const message = errorMessage(lang, key, typeof params === 'function' ? params(lang) : params)
    return row === undefined
      ? t(lang, 'excel.at_sheet', { sheet, message })
      : t(lang, 'excel.at_row', { sheet, row, message })
  })
  const more = problems.length - lines.length
  return more > 0 ? [...lines, t(lang, 'excel.more', { n: more })] : lines
}

function toQuiz(sheet: Sheet, problems: Problem[]): QuizInput | undefined {
  const { rows } = sheet
  const report = (key: MessageKey | (string & {}), row?: number, params?: Problem['params']) =>
    void problems.push({ sheet: sheet.name, row: row === undefined ? undefined : row + 1, key, params })

  if (sheet.outOfBounds) return report('error.excel_bounds')
  const fieldOf = (cell: string | undefined) => (cell ? COLUMNS.get(normalize(cell)) : undefined)
  // Dòng tiêu đề là dòng có cột Câu hỏi và ít nhất một cột khác, để không nhầm với tên bộ câu hỏi.
  const headerRow = rows.findIndex((r) => {
    const fields = r?.map(fieldOf).filter(Boolean) ?? []
    return fields.includes('question') && fields.length > 1
  })
  if (headerRow < 0) return report('error.excel_header', undefined, (lang) => ({ column: t(lang, 'excel.question') }))
  const columns = new Map<string, number>()
  rows[headerRow]!.forEach((cell, i) => {
    const field = fieldOf(cell)
    if (field && !columns.has(field)) columns.set(field, i)
  })

  const quiz: Record<string, unknown> = { title: sheet.name }
  for (const row of rows.slice(0, headerRow)) {
    const heading = row?.[0] && HEADINGS.get(normalize(row[0]))
    if (heading && row[1]) quiz[heading] = row[1]
  }

  const questions: object[] = []
  const rowOf: number[] = []
  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i]
    const get = (field: string) => row?.[columns.get(field) ?? -1] ?? ''
    if (![...columns.keys()].some(get)) continue
    // Chỉ xét các cột của mẫu: cột ghi chú thêm bên cạnh không được dùng tới.
    const cell = [...columns.values()].map((col) => sheet.formatted.get(i)?.get(col)).find((ref) => ref !== undefined)
    if (cell !== undefined) {
      report('error.excel_format', i, { cell })
      continue
    }
    const options = OPTION_IDS.map((id) => ({ id, text: get(id) })).filter((o) => o.text)
    const correct = get('correct').normalize('NFKC').toUpperCase().split(/[\s,;、،/]+/).filter(Boolean)
    const unknown = correct.find((id) => !options.some((o) => o.id === id))
    if (unknown) {
      report('error.excel_unknown_correct', i, { value: unknown })
      continue
    }
    const typed = get('type')
    // Bỏ trống hình thức thì suy ra từ đáp án.
    const type = typed ? TYPES.get(normalize(typed)) : !options.length ? 'open' : correct.length > 1 ? 'multiple' : 'single'
    if (!type) {
      report('error.excel_unknown_type', i, { value: typed })
      continue
    }
    rowOf.push(i)
    questions.push({
      type,
      text: get('question'),
      options: type === 'open' ? [] : options.map((o) => ({ text: o.text, correct: correct.includes(o.id as string) })),
      sampleAnswer: get('sample'),
    })
  }

  const parsed = quizSchema.safeParse({ ...quiz, questions })
  if (!parsed.success) {
    for (const issue of parsed.error.issues as z.core.$ZodIssue[]) {
      const [field, index] = issue.path
      report(issue.message, field === 'questions' && typeof index === 'number' ? rowOf[index] : undefined, issueParams(issue))
    }
    return undefined
  }
  if (!questions.length && !problems.some((p) => p.sheet === sheet.name)) return report('error.excel_no_questions') as undefined
  return parsed.data
}
