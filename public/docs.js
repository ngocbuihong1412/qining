// @ts-check
import { t } from './i18n.js'

// Màn hình nhỏ: mục lục thu gọn sẵn để thấy ngay nội dung. Trang kết quả tìm kiếm không có mục lục.
const menu = document.querySelector('[data-menu]')
const narrow = matchMedia('(max-width: 800px)')
if (menu) {
  const syncMenu = () => (menu.open = !narrow.matches)
  narrow.addEventListener('change', syncMenu)
  syncMenu()
}

for (const pre of document.querySelectorAll('.markdown pre')) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'copy'
  button.textContent = t('copy_code')
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.querySelector('code').textContent.trimEnd())
      button.textContent = t('code_copied')
      setTimeout(() => (button.textContent = t('copy_code')), 2000)
    } catch {
      getSelection().selectAllChildren(pre.querySelector('code'))
    }
  })
  const box = document.createElement('div')
  box.className = 'code'
  pre.replaceWith(box)
  box.append(pre, button)
}

// Đánh dấu mục đang đọc trong cột bên phải.
const links = new Map([...document.querySelectorAll('.docs-toc a')].map((a) => [decodeURIComponent(a.hash.slice(1)), a]))
const headings = [...links.keys()].map((id) => document.getElementById(id))
if (headings.length) {
  const mark = () => {
    const current = headings.findLast((h) => h.getBoundingClientRect().top < 120) ?? headings[0]
    for (const [id, a] of links) a.toggleAttribute('data-current', id === current.id)
  }
  addEventListener('scroll', mark, { passive: true })
  mark()
}
