import { z } from 'zod'
import { LANGS, type MessageKey } from './i18n.js'

// Thông báo lỗi là khoá trong locales/. {max} và {min} lấy từ chính giới hạn của trường đó.
const m = (key: MessageKey) => key

const text = (max: number, required: MessageKey) => z.string().trim().min(1, required).max(max, m('valid.max_chars'))

export const OPTION_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const

export const registerSchema = z.object({
  name: text(80, 'valid.name'),
  email: z.string().trim().toLowerCase().pipe(z.email(m('valid.email')).max(200)),
  password: z.string().min(8, m('valid.password')).max(200),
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
    text: text(500, 'valid.question'),
    options: z
      .array(z.object({ text: text(200, 'valid.option'), correct: z.boolean().default(false) }))
      .max(OPTION_IDS.length, m('valid.max_options'))
      .default([]),
    sampleAnswer: z.string().trim().max(1000, m('valid.max_chars')).default(''),
  })
  .superRefine((q, ctx) => {
    if (q.type === 'open') return
    if (q.options.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: m('valid.min_options') })
    }
    if (q.type === 'single' && q.options.filter((o) => o.correct).length > 1) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: m('valid.one_correct') })
    }
  })

export const quizSchema = z.object({
  title: text(150, 'valid.title'),
  description: z.string().trim().max(500, m('valid.max_chars')).default(''),
  questions: z.array(questionSchema).max(100, m('valid.max_questions')).default([]),
})
export type QuizInput = z.infer<typeof quizSchema>

export const DEFAULT_PARTICIPANTS = 50
export const MAX_PARTICIPANTS = 1000
const participantLimit = z
  .number(m('valid.participants'))
  .int(m('valid.participants'))
  .min(1, m('valid.participants'))
  .max(MAX_PARTICIPANTS, m('valid.participants'))

export const settingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']),
  language: z.enum(LANGS),
  maxParticipants: participantLimit,
})
export type Settings = z.infer<typeof settingsSchema>

export const roomSchema = z.object({
  tracking: z.enum(['anonymous', 'identified']).default('anonymous'),
  advance: z.enum(['manual', 'auto']).default('manual'),
  seconds: z.number().int().min(5, m('valid.min_seconds')).max(600, m('valid.max_seconds')).default(60),
  showAnswers: z.boolean().default(false),
  /** Bỏ trống thì lấy số người mặc định trong cấu hình của chủ phòng. */
  maxParticipants: participantLimit.optional(),
})
export type RoomInput = z.infer<typeof roomSchema>

export const advanceSchema = z.object({ version: z.number().int() })

export const joinSchema = z.object({
  name: text(60, 'valid.name'),
  role: text(60, 'valid.role'),
})

export const answerSchema = z.object({
  questionId: z.string().max(64),
  choices: z.array(z.string().max(4)).max(OPTION_IDS.length).default([]),
  text: z.string().trim().max(1000, m('valid.max_answer')).default(''),
})
export type AnswerInput = z.infer<typeof answerSchema>
