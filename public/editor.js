// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'
import { confirmDialog } from './confirm.js'
import { t } from './i18n.js'

const MAX_OPTIONS = 8
const form = /** @type {HTMLFormElement} */ (document.getElementById('editor'))
const list = document.getElementById('questions')
const saveState = document.querySelector('[data-save-state]')
const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('room-dialog'))

let quizId = form.dataset.quizId
let dirty = false

const stamp = (id) => document.getElementById(id).content.firstElementChild.cloneNode(true)

function markDirty() {
  dirty = true
  saveState.textContent = t('unsaved')
}

function addOption(question, focus = false) {
  const options = question.querySelector('.options-edit')
  if (options.children.length >= MAX_OPTIONS) return showError(question, t('max_options', { max: MAX_OPTIONS }))
  const option = stamp('option-template')
  options.append(option)
  if (focus) option.querySelector('[data-option]').focus()
}

function addQuestion(type) {
  const question = stamp('question-template')
  question.dataset.type = type
  question.querySelector('[data-field=type]').value = type
  for (let i = 0; i < 4; i++) addOption(question)
  list.append(question)
  question.querySelector('[data-field=text]').focus()
}

if (!list.children.length) {
  addQuestion('single')
  form.elements.title.focus()
}

form.addEventListener('input', markDirty)

form.addEventListener('change', (e) => {
  const question = e.target.closest('.question-edit')
  if (!question) return
  const boxes = [...question.querySelectorAll('[data-correct]')]
  if (e.target.matches('[data-field=type]')) {
    question.dataset.type = e.target.value
    // Từ nhiều đáp án về một đáp án: giữ lại đáp án đúng đầu tiên.
    if (e.target.value === 'single') boxes.filter((b) => b.checked).slice(1).forEach((b) => (b.checked = false))
    if (e.target.value !== 'open') while (question.querySelectorAll('[data-option]').length < 2) addOption(question)
  }
  if (e.target.matches('[data-correct]') && e.target.checked && question.dataset.type === 'single') {
    for (const box of boxes) box.checked = box === e.target
  }
})

form.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const question = button.closest('.question-edit')
  const { add, move } = button.dataset
  if (add) addQuestion(add)
  else if (move) {
    if (move === '-1') question.previousElementSibling?.before(question)
    else question.nextElementSibling?.after(question)
    button.focus()
  } else if (button.matches('[data-remove-question]')) {
    const filled = [...question.querySelectorAll('textarea, [data-option]')].some((el) => el.value.trim())
    if (filled) {
      const text = question.querySelector('[data-field=text]').value.trim()
      const message = text ? t('delete_question_text', { text }) : t('delete_question_untitled')
      if (!(await confirmDialog({ title: t('delete_question'), message, action: t('delete') }))) return
    }
    question.remove()
  } else if (button.matches('[data-add-option]')) addOption(question, true)
  else if (button.matches('[data-remove-option]')) {
    const option = button.closest('li')
    const text = option.querySelector('[data-option]').value.trim()
    if (text && !(await confirmDialog({ title: t('delete_option'), message: t('delete_option_text', { text }), action: t('delete') }))) return
    option.remove()
  } else return
  markDirty()
})

const read = () => ({
  title: form.elements.title.value,
  description: form.elements.description.value,
  questions: [...list.children].map((q) => {
    const type = q.dataset.type
    return {
      type,
      text: q.querySelector('[data-field=text]').value,
      sampleAnswer: q.querySelector('[data-field=sampleAnswer]').value,
      options:
        type === 'open'
          ? []
          : [...q.querySelectorAll('.options-edit li')]
              .map((li) => ({
                text: li.querySelector('[data-option]').value.trim(),
                correct: li.querySelector('[data-correct]').checked,
              }))
              // Bỏ qua các ô đáp án còn trống, trừ khi ô đó được đánh dấu là đúng.
              .filter((o) => o.text || o.correct),
    }
  }),
})

/** @returns {Promise<boolean>} true nếu đã lưu */
async function save() {
  for (const q of list.children) showError(q, '')
  const body = read()
  saveState.textContent = t('saving')
  dirty = false
  try {
    const quiz = await api(quizId ? 'PUT' : 'POST', quizId ? `/api/quizzes/${quizId}` : '/api/quizzes', body)
    if (!quizId) {
      quizId = quiz.id
      history.replaceState(null, '', `/admin/quizzes/${quizId}`)
    }
    // Người dùng có thể đã gõ tiếp trong lúc đang lưu.
    saveState.textContent = t(dirty ? 'unsaved' : 'saved')
    return true
  } catch (err) {
    dirty = true
    const question = err.path?.[0] === 'questions' ? list.children[err.path[1]] : null
    saveState.textContent = question ? t('save_failed') : err.message
    if (question) {
      showError(question, err.message)
      question.scrollIntoView({ block: 'center' })
    } else if (err.path?.[0] === 'title') form.elements.title.focus()
    return false
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  busy(form.querySelector('.page-head .secondary'), save)
})

addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault()
})

// ---- Mở phòng ----

const openButton = form.querySelector('[data-open-room]')
const roomForm = dialog.querySelector('form')
const seconds = roomForm.querySelector('.seconds')

openButton.addEventListener('click', () =>
  busy(openButton, async () => {
    if ((dirty || !quizId) && !(await save())) return
    showError(roomForm, '')
    dialog.showModal()
  }),
)
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
roomForm.addEventListener('change', () => (seconds.hidden = roomForm.elements.advance.value !== 'auto'))
roomForm.addEventListener('submit', (e) => {
  e.preventDefault()
  busy(roomForm.querySelector('.primary'), async () => {
    const { tracking, advance, showAnswers, maxParticipants } = roomForm.elements
    try {
      const room = await api('POST', `/api/quizzes/${quizId}/rooms`, {
        tracking: tracking.value,
        advance: advance.value,
        showAnswers: showAnswers.checked,
        maxParticipants: Number(maxParticipants.value),
        seconds: Number(roomForm.elements.seconds.value),
      })
      location.href = `/admin/rooms/${room.id}`
    } catch (err) {
      showError(roomForm, err.message)
    }
  })
})
