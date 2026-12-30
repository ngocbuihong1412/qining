import { z } from 'zod'

const text = (max: number, required: string) =>
  z.string().trim().min(1, required).max(max, `Tối đa ${max} ký tự.`)

export const OPTION_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const

export const registerSchema = z.object({
  name: text(80, 'Hãy nhập tên của bạn.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Email chưa đúng định dạng.').max(200)),
  password: z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự.').max(200),
})

export const profileSchema = registerSchema.pick({ name: true, email: true }).extend({
  /** Chỉ cần khi đổi email. */
  currentPassword: z.string().max(200).default(''),
})
export type ProfileInput = z.infer<typeof profileSchema>

export const passwordSchema = z.object({
  currentPassword: z.string().max(200),
  newPassword: registerSchema.shape.password,
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().max(200),
})

const questionSchema = z
  .object({
    type: z.enum(['single', 'multiple', 'open']),
    text: text(500, 'Câu hỏi chưa có nội dung.'),
    options: z
      .array(z.object({ text: text(200, 'Có đáp án đang để trống.'), correct: z.boolean().default(false) }))
      .max(OPTION_IDS.length, `Mỗi câu tối đa ${OPTION_IDS.length} đáp án.`)
      .default([]),
    sampleAnswer: z.string().trim().max(1000).default(''),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'open') return
    if (q.options.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Cần ít nhất 2 đáp án.' })
    }
    if (q.type === 'single' && q.options.filter((o) => o.correct).length > 1) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Câu một đáp án chỉ có một đáp án đúng.' })
    }
  })

export const quizSchema = z.object({
  title: text(150, 'Hãy đặt tên cho bộ câu hỏi.'),
  description: z.string().trim().max(500).default(''),
  questions: z.array(questionSchema).max(100, 'Mỗi bộ tối đa 100 câu hỏi.').default([]),
})
export type QuizInput = z.infer<typeof quizSchema>

export const roomSchema = z.object({
  tracking: z.enum(['anonymous', 'identified']).default('anonymous'),
  advance: z.enum(['manual', 'auto']).default('manual'),
  seconds: z.number().int().min(5, 'Tối thiểu 5 giây.').max(600, 'Tối đa 600 giây.').default(60),
  showAnswers: z.boolean().default(false),
})
export type RoomInput = z.infer<typeof roomSchema>

export const advanceSchema = z.object({ version: z.number().int() })

export const joinSchema = z.object({
  name: text(60, 'Hãy nhập tên của bạn.'),
  role: text(60, 'Hãy nhập chức vụ của bạn.'),
})

export const answerSchema = z.object({
  questionId: z.string().max(64),
  choices: z.array(z.string().max(4)).max(OPTION_IDS.length).default([]),
  text: z.string().trim().max(1000, 'Câu trả lời tối đa 1000 ký tự.').default(''),
})
export type AnswerInput = z.infer<typeof answerSchema>
