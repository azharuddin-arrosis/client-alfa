/**
 * Validasi form per-field (mirip jQuery Validate) berbasis constraint bawaan input:
 * required, type=email/number, min/max, minlength/maxlength, pattern, step.
 *
 * - Pesan muncul di bawah input setelah field disentuh (blur) atau saat submit gagal.
 * - Validasi ulang otomatis saat user mengetik setelah field error.
 * - Tidak perlu mengubah markup tiap halaman; cukup atribut HTML5 + `title` untuk pesan custom.
 */

const MESSAGES = {
  valueMissing: 'Wajib diisi.',
  typeMismatchEmail: 'Format email tidak valid (contoh: nama@resto.id).',
  typeMismatchUrl: 'Format tautan tidak valid.',
  typeMismatchNumber: 'Harus berupa angka.',
  patternMismatch: 'Format belum sesuai.',
  tooShort: (el: HTMLInputElement) => `Minimal ${el.minLength} karakter.`,
  tooLong: (el: HTMLInputElement) => `Maksimal ${el.maxLength} karakter.`,
  rangeUnderflow: (el: HTMLInputElement) => `Nilai minimal ${el.min}.`,
  rangeOverflow: (el: HTMLInputElement) => `Nilai maksimal ${el.max}.`,
  stepMismatch: 'Nilai tidak sesuai kelipatan yang diizinkan.',
  badInput: 'Nilai tidak valid.',
}

function messageFor(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  const validity = (el as HTMLInputElement).validity

  if (validity.valueMissing) {
    const label = el.dataset.label ?? ''
    const name = label || el.getAttribute('placeholder') || el.name || 'Field ini'
    return `${name} wajib diisi.`
  }

  if (validity.typeMismatch) {
    if ((el as HTMLInputElement).type === 'email') return MESSAGES.typeMismatchEmail
    if ((el as HTMLInputElement).type === 'url') return MESSAGES.typeMismatchUrl
    return 'Format tidak valid.'
  }

  if (validity.patternMismatch) return el.getAttribute('title') || MESSAGES.patternMismatch
  if (validity.tooShort) return MESSAGES.tooShort(el as HTMLInputElement)
  if (validity.tooLong) return MESSAGES.tooLong(el as HTMLInputElement)
  if (validity.rangeUnderflow) return MESSAGES.rangeUnderflow(el as HTMLInputElement)
  if (validity.rangeOverflow) return MESSAGES.rangeOverflow(el as HTMLInputElement)
  if (validity.stepMismatch) return MESSAGES.stepMismatch
  if (validity.badInput) return MESSAGES.badInput
  if (validity.customError) return (el as HTMLInputElement).validationMessage

  return ''
}

function errorNode(el: Element): HTMLParagraphElement {
  const id = `${el.id || el.getAttribute('name') || 'field'}-error`
  let node = document.getElementById(id) as HTMLParagraphElement | null

  if (!node) {
    node = document.createElement('p')
    node.id = id
    node.className = 'field-error inline'
    node.setAttribute('role', 'alert')
    el.insertAdjacentElement('afterend', node)
  }

  return node
}

function clear(el: Element): void {
  const id = `${el.id || el.getAttribute('name') || 'field'}-error`
  document.getElementById(id)?.remove()
  el.classList.remove('is-invalid')
  el.removeAttribute('aria-invalid')
  el.parentElement?.classList.remove('has-error')
}

function show(el: Element, message: string): void {
  const node = errorNode(el)
  node.textContent = message
  el.classList.add('is-invalid')
  el.setAttribute('aria-invalid', 'true')
  el.parentElement?.classList.add('has-error')
}

function validateField(el: Element): boolean {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
    return true
  }

  if (el.disabled || el.type === 'hidden') return true

  if (el.checkValidity()) {
    clear(el)
    return true
  }

  show(el, messageFor(el))
  return false
}

function fieldsOf(form: HTMLFormElement): Element[] {
  return Array.from(form.querySelectorAll('input, select, textarea')).filter(
    (el) => !(el as HTMLInputElement).disabled && (el as HTMLInputElement).type !== 'hidden',
  )
}

/** Matikan validasi native pada form yang akan di-submit. */
function markForm(el: Element | null): void {
  const form = el?.closest?.('form')
  if (form && !form.noValidate) form.noValidate = true
}

export function installFormValidation(): void {
  // Catatan performa: JANGAN memakai MutationObserver di seluruh body — setiap
  // render React akan memicu scan DOM dan membuat halaman berat/hang.
  // Cukup set noValidate tepat sebelum submit (klik tombol / Enter).
  const initial = () => document.querySelectorAll('form').forEach((form) => (form.noValidate = true))
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initial, { once: true })
  } else {
    initial()
  }

  document.addEventListener(
    'click',
    (event) => markForm(event.target as Element | null),
    true,
  )

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' || event.key === 'NumpadEnter') {
        markForm(event.target as Element | null)
      }
    },
    true,
  )

  // Matikan bubble bawaan browser; kita tampilkan pesan sendiri di bawah field.
  document.addEventListener(
    'invalid',
    (event) => {
      event.preventDefault()
    },
    true,
  )

  // Tampilkan error saat field ditinggalkan (blur), bukan saat baru mengetik.
  document.addEventListener(
    'blur',
    (event) => {
      const target = event.target as Element | null
      if (!target || !target.closest('form')) return
      validateField(target)
    },
    true,
  )

  // Setelah error tampil, validasi ulang langsung saat user memperbaiki.
  document.addEventListener(
    'input',
    (event) => {
      const target = event.target as Element | null
      if (!target || !target.classList.contains('is-invalid')) return
      validateField(target)
    },
    true,
  )

  document.addEventListener(
    'change',
    (event) => {
      const target = event.target as Element | null
      if (!target || !target.classList.contains('is-invalid')) return
      validateField(target)
    },
    true,
  )

  // Submit: tampilkan semua error inline, fokus ke field pertama yang salah.
  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target as HTMLFormElement
      if (!(form instanceof HTMLFormElement)) return

      const invalid = fieldsOf(form).filter((el) => !validateField(el))

      if (invalid.length > 0) {
        event.preventDefault()
        event.stopImmediatePropagation()
        ;(invalid[0] as HTMLElement).focus()
      }
    },
    true,
  )
}
