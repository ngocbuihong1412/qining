// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'
import { confirmDialog } from './confirm.js'
import { t } from './i18n.js'

const MAX_OPTIONS = 8
const form = /** @type {HTMLFormElement} */ (document.getElementById('editor'))
const list = document.getElementById('questions')
const index = document.getElementById('question-list')
const saveState = document.querySelector('[data-save-state]')

let quizId = form.dataset.quizId
let dirty = false
/** Câu đang mở ở khung bên phải. */
let selected = /** @type {HTMLElement | null} */ (null)

const stamp = (id) => document.getElementById(id).content.firstElementChild.cloneNode(true)
const pad = (n) => String(n).padStart(2, '0')
const textOf = (question) => question.querySelector('[data-field=text]').value.trim()

function markDirty() {
  dirty = true
  saveState.textContent = t('unsaved')
}

/** Vẽ lại danh sách câu bên trái theo thứ tự hiện tại, và chỉ hiện câu đang chọn. */
function refresh() {
  const questions = [...list.children]
  if (!questions.includes(selected)) selected = questions[0] ?? null
  index.replaceChildren(
    ...questions.map((question, i) => {
      question.hidden = question !== selected
      question.querySelector('[data-number]').textContent = pad(i + 1)
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.select = String(i)
      if (question === selected) button.setAttribute('aria-current', 'true')
      const number = document.createElement('span')
      number.textContent = pad(i + 1)
      const text = document.createElement('bdi')
      text.textContent = textOf(question) || t('untitled_question')
      button.append(number, text)
      const item = document.createElement('li')
      item.append(button)
      return item
    }),
  )
  form.querySelector('[data-question-count]').textContent = t('question_count', { n: questions.length })
  const at = questions.indexOf(selected)
  form.querySelector('[data-move="-1"]').disabled = at <= 0
  form.querySelector('[data-move="1"]').disabled = at < 0 || at === questions.length - 1
}

function addOption(question, focus = false) {
  const options = question.querySelector('.options-edit')
  if (options.children.length >= MAX_OPTIONS) return showError(question, t('max_options', { max: MAX_OPTIONS }))
  const option = stamp('option-template')
  options.append(option)
  if (focus) option.querySelector('[data-option]').focus()
}

function addQuestion() {
  const question = stamp('question-template')
  for (let i = 0; i < 4; i++) addOption(question)
  list.append(question)
  selected = question
  refresh()
  question.querySelector('[data-field=text]').focus()
}

function setType(question, type) {
  question.dataset.type = type
  for (const button of question.querySelectorAll('[data-type-button]')) {
    button.setAttribute('aria-pressed', String(button.dataset.typeButton === type))
  }
  // Từ nhiều đáp án về một đáp án: giữ lại đáp án đúng đầu tiên.
  if (type === 'single') [...question.querySelectorAll('[data-correct]:checked')].slice(1).forEach((box) => (box.checked = false))
  if (type !== 'open') while (question.querySelectorAll('[data-option]').length < 2) addOption(question)
}

if (list.children.length) refresh()
else {
  addQuestion()
  form.elements.title.focus()
}

form.addEventListener('input', (e) => {
  markDirty()
  if (e.target.matches('[data-field=text]')) {
    index.querySelector('[aria-current] bdi').textContent = e.target.value.trim() || t('untitled_question')
  }
})

// Tên bộ câu hỏi là một dòng: ô nhiều dòng chỉ để tên dài tự xuống hàng.
form.elements.title.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) e.preventDefault()
})

form.addEventListener('change', (e) => {
  const question = e.target.closest('.question-edit')
  if (question?.dataset.type === 'single' && e.target.matches('[data-correct]') && e.target.checked) {
    for (const box of question.querySelectorAll('[data-correct]')) box.checked = box === e.target
  }
})

form.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const question = button.closest('.question-edit')
  const { add, move, select, typeButton } = button.dataset
  if (select !== undefined) {
    selected = /** @type {HTMLElement} */ (list.children[Number(select)])
    refresh()
    index.querySelector('[aria-current]').focus({ preventScroll: true })
    // Màn hình hẹp: khung soạn nằm dưới danh sách.
    if (matchMedia('(max-width: 1000px)').matches) selected.scrollIntoView({ block: 'start' })
    return
  }
  if (add !== undefined) addQuestion()
  else if (move) {
    if (move === '-1') selected.previousElementSibling?.before(selected)
    else selected.nextElementSibling?.after(selected)
    refresh()
  } else if (typeButton) setType(question, typeButton)
  else if (button.matches('[data-remove-question]')) {
    const filled = [...question.querySelectorAll('textarea, [data-option]')].some((el) => el.value.trim())
    if (filled) {
      const text = textOf(question)
      const message = text ? t('delete_question_text', { text }) : t('delete_question_untitled')
      if (!(await confirmDialog({ title: t('delete_question'), message, action: t('delete') }))) return
    }
    selected = /** @type {HTMLElement | null} */ (question.nextElementSibling ?? question.previousElementSibling)
    question.remove()
    refresh()
    index.querySelector('[aria-current]')?.focus()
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
      selected = question
      refresh()
      showError(question, err.message)
      question.querySelector('[data-error]').scrollIntoView({ block: 'center' })
    } else if (err.path?.[0] === 'title') form.elements.title.focus()
    return false
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  busy(form.querySelector('[data-save]'), save)
})

addEventListener('beforeunload', (e) => {
  if (dirty) e.preventDefault()
})

const openButton = form.querySelector('[data-open-room]')
openButton.addEventListener('click', () =>
  busy(openButton, async () => {
    if ((dirty || !quizId) && !(await save())) return
    location.href = `/admin/quizzes/${quizId}/room`
  }),
)
