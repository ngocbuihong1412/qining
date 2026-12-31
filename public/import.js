// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const form = /** @type {HTMLFormElement} */ (document.getElementById('import'))
const input = form.elements.file
const submit = /** @type {HTMLButtonElement} */ (form.querySelector('[data-actions] .primary'))
const fileName = form.querySelector('[data-file-name]')
const problems = /** @type {HTMLTableElement} */ (form.querySelector('[data-problems]'))

function showProblems(message, details = []) {
  showError(form, message)
  problems.tBodies[0].replaceChildren(
    ...details.map((text) => {
      const row = document.createElement('tr')
      row.insertCell().textContent = text
      return row
    }),
  )
  problems.hidden = !details.length
}

input.addEventListener('change', () => {
  showProblems('')
  submit.disabled = !input.files.length
  if (input.files.length) fileName.textContent = input.files[0].name
})

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!input.files.length) return
  showProblems('')
  let failed = false
  await busy(submit, async () => {
    try {
      // Đọc file vào bộ nhớ trước: gửi thẳng một file vừa bị sửa trên đĩa sẽ lỗi như mất mạng.
      const content = new Blob([await input.files[0].arrayBuffer()], { type: XLSX_TYPE })
      const { quizzes } = await api('POST', '/api/quizzes/import', content)
      form.querySelector('[data-created]').replaceChildren(
        ...quizzes.map((quiz) => {
          const link = document.createElement('a')
          link.href = `/admin/quizzes/${quiz.id}`
          link.dir = 'auto'
          link.textContent = `${quiz.title} (${quiz.questionCount})`
          const li = document.createElement('li')
          li.append(link)
          return li
        }),
      )
      for (const part of ['template', 'upload', 'actions']) form.querySelector(`[data-${part}]`).hidden = true
      const done = form.querySelector('[data-done]')
      done.hidden = false
      done.querySelector('.primary').focus()
    } catch (err) {
      failed = true
      showProblems(err.message, err.details)
      // Chọn lại đúng file đó sau khi sửa vẫn phải được tính là một lần chọn mới.
      input.value = ''
    }
  })
  if (failed) submit.disabled = true
})
