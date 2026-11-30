import { Children, isValidElement, useMemo } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { SearchSelect } from './SearchSelect'
import type { SelectOption } from './SearchSelect'

interface SelectProps {
  id?: string
  name?: string
  value?: string | number
  defaultValue?: string | number
  onChange?: (event: {
    target: { value: string; name?: string }
    currentTarget: { value: string; name?: string }
  }) => void
  disabled?: boolean
  required?: boolean
  className?: string
  style?: CSSProperties
  placeholder?: string
  emptyText?: string
  children?: ReactNode
  'aria-label'?: string
  form?: string
  autoFocus?: boolean
}

/** Ambil teks dari option (string/number/JSX sederhana). */
function optionLabel(children: ReactNode): string {
  if (children === null || children === undefined || typeof children === 'boolean') return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(optionLabel).join('')
  if (isValidElement(children)) return optionLabel((children.props as { children?: ReactNode }).children)
  return ''
}

/** Kumpulkan semua <option> dari children (termasuk hasil .map / fragment). */
function collectOptions(children: ReactNode, list: SelectOption[] = []): SelectOption[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return

    const props = child.props as {
      value?: string | number
      disabled?: boolean
      children?: ReactNode
    }

    if (child.type === 'option') {
      list.push({
        value: String(props.value ?? optionLabel(props.children)),
        label: optionLabel(props.children).trim() || String(props.value ?? ''),
      })
      return
    }

    if (child.type === 'optgroup' || child.type === 'Fragment' || typeof child.type === 'symbol') {
      collectOptions(props.children, list)
    }
  })

  return list
}

/**
 * Drop-in pengganti <select> yang bisa dicari.
 * Cukup ganti tag `<select>` → `<Select>`; `onChange` tetap menerima
 * `event.target.value`, dan semua `<option>` anak otomatis dibaca.
 * Mesin combobox memakai SearchSelect (Downshift) yang sudah dipakai form lain.
 */
export function Select({
  id,
  name,
  value,
  defaultValue,
  onChange,
  disabled = false,
  className,
  style,
  placeholder,
  emptyText = 'Tidak ada pilihan.',
  children,
  'aria-label': ariaLabel,
}: SelectProps) {
  const options = useMemo(() => collectOptions(children), [children])
  const emptyOption = options.find((option) => option.value === '')
  const current = value !== undefined ? String(value ?? '') : String(defaultValue ?? '')

  return (
    <div className="select-combobox">
      <SearchSelect
        id={id}
        hideLabel
        label={ariaLabel ?? name ?? 'Pilih opsi'}
        ariaLabel={ariaLabel ?? name ?? 'Pilih opsi'}
        options={options}
        value={current}
        disabled={disabled}
        inputClassName={className}
        inputStyle={style}
        placeholder={placeholder ?? emptyOption?.label ?? 'Pilih…'}
        emptyText={emptyText}
        onChange={(next) =>
          onChange?.({
            target: { value: next, name },
            currentTarget: { value: next, name },
          })
        }
      />
    </div>
  )
}
