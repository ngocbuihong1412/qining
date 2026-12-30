// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const dialog = /** @type {HTMLDialogElement} */ (document.getElementById('import-dialog'))
const form = dialog.querySelector('form')
const problems = dialog.querySelector('[data-problems]')
const created = dialog.querySelector('[data-created]')

const item = (...children) => {
  const li = document.createElement('li')
  li.append(...children)
  return li
}
const clearErrors = () => {
  showError(form, '')
  problems.replaceChildren()
}

document.querySelector('[data-import]').addEventListener('click', () => {
  form.reset()
  clearErrors()
  dialog.showModal()
})
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
dialog.querySelector('[data-reload]').addEventListener('click', () => location.reload())
// Đóng bằng phím Esc sau khi nhập xong thì danh sách phía sau cũng phải có bộ mới.
dialog.addEventListener('close', () => created.children.length && location.reload())
form.elements.file.addEventListener('change', clearErrors)

form.addEventListener('submit', (e) => {
  e.preventDefault()
  clearErrors()
  busy(form.querySelector('[data-import-form] .primary'), async () => {
    const input = form.elements.file
    try {
      // Đọc file vào bộ nhớ trước: gửi thẳng một file vừa bị sửa trên đĩa sẽ lỗi như mất mạng.
      const content = new Blob([await input.files[0].arrayBuffer()], { type: XLSX_TYPE })
      const { quizzes } = await api('POST', '/api/quizzes/import', content)
      for (const quiz of quizzes) {
        const link = document.createElement('a')
        link.href = `/admin/quizzes/${quiz.id}`
        link.className = 'row-main'
        link.dir = 'auto'
        link.textContent = `${quiz.title} (${quiz.questionCount})`
        created.append(item(link))
      }
      dialog.querySelector('[data-import-form]').hidden = true
      dialog.querySelector('[data-import-done]').hidden = false
      dialog.querySelector('[data-reload]').focus()
    } catch (err) {
      showError(form, err.message)
      problems.replaceChildren(...(err.details ?? []).map((text) => item(text)))
      // Chọn lại đúng file đó sau khi sửa vẫn phải được tính là một lần chọn mới.
      input.value = ''
    }
  })
})
