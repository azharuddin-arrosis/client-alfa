import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useCombobox } from 'downshift'
import { Icon } from './Icon'

export interface SelectOption {
  value: string
  label: string
  hint?: string
}

interface SearchSelectProps {
  label?: string
  options: SelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  emptyText?: string
  /** id untuk input (agar <label htmlFor> eksternal tetap bekerja). */
  id?: string
  disabled?: boolean
  ariaLabel?: string
  /** Sembunyikan label internal (dipakai komponen Select). */
  hideLabel?: boolean
  /** Class/style untuk elemen input (pengganti class pada <select> lama). */
  inputClassName?: string
  inputStyle?: React.CSSProperties
}

/**
 * Combobox ala select tapi bisa dicari (Downshift, WAI-ARIA compliant).
 */
export function SearchSelect({
  label,
  options,
  value,
  onChange,
  placeholder = 'Cari…',
  emptyText = 'Data belum bisa disajikan. Coba ubah pencarian atau filter.',
  id: providedId,
  disabled = false,
  ariaLabel,
  hideLabel = false,
  inputClassName,
  inputStyle,
}: SearchSelectProps) {
  const generatedId = useId()
  const id = providedId ?? generatedId
  const [inputValue, setInputValue] = useState('')
  const controlRef = useRef<HTMLDivElement>(null)
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({})
  const selected = options.find((option) => option.value === value) ?? null

  const filtered = useMemo(() => {
    const term = inputValue.trim().toLowerCase()
    if (!term || (selected && inputValue === selected.label)) return options

    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(term) ||
        (option.hint ?? '').toLowerCase().includes(term),
    )
  }, [options, inputValue, selected])

  const {
    isOpen,
    getLabelProps,
    getMenuProps,
    getInputProps,
    getItemProps,
    highlightedIndex,
    getToggleButtonProps,
  } = useCombobox<SelectOption>({
    items: filtered,
    itemToString: (item) => (item ? item.label : ''),
    selectedItem: selected,
    inputValue,
    onInputValueChange: ({ inputValue: next }) => setInputValue(next ?? ''),
    onSelectedItemChange: ({ selectedItem }) => {
      if (selectedItem) onChange(selectedItem.value)
    },
    onIsOpenChange: ({ isOpen: nowOpen }) => {
      if (!nowOpen) setInputValue('')
    },
  })

  useEffect(() => {
    if (!isOpen) return

    const place = () => {
      const rect = controlRef.current?.getBoundingClientRect()
      if (!rect) return
      const maxHeight = 240
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < maxHeight + 12 && rect.top > spaceBelow

      setMenuStyle({
        position: 'fixed',
        left: rect.left,
        width: rect.width,
        zIndex: 2000,
        maxHeight,
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + 6, top: 'auto' }
          : { top: rect.bottom + 6, bottom: 'auto' }),
      })
    }

    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [isOpen])

  return (
    <div className="combobox">
      {hideLabel ? (
        <span className="sr-only" {...getLabelProps()}>
          {label || ariaLabel || 'Pilih opsi'}
        </span>
      ) : label ? (
        <label className="combobox-label" {...getLabelProps()}>
          {label}
        </label>
      ) : (
        <span className="sr-only" {...getLabelProps()}>
          Pilih opsi
        </span>
      )}

      <div className="combobox-control" ref={controlRef}>
        <input
          {...getInputProps({
            id,
            disabled,
            placeholder: selected ? selected.label : placeholder,
          })}
          className={`combobox-input ${inputClassName ?? ''}`}
          style={inputStyle}
          aria-label={ariaLabel ?? label ?? 'Pilih opsi'}
        />
        <button
          type="button"
          className="combobox-caret"
          {...getToggleButtonProps({ 'aria-label': `Buka pilihan ${label ?? ariaLabel ?? ''}`, disabled })}
        >
          <Icon name="chevron" size={16} />
        </button>
      </div>

      {createPortal(
        <ul
          {...getMenuProps({}, { suppressRefError: true })}
          style={menuStyle}
          className={`combobox-menu ${isOpen ? 'is-open' : ''} combobox-menu-portal`}
        >
          {isOpen && filtered.length === 0 && (
            <li className="combobox-empty">
              <Icon name="kitchen" size={20} />
              <span>{emptyText}</span>
            </li>
          )}
          {isOpen &&
            filtered.map((option, index) => (
              <li
                key={option.value}
                {...getItemProps({ item: option, index })}
                onMouseDown={(event) => event.preventDefault()}
                className={`combobox-item ${highlightedIndex === index ? 'is-active' : ''} ${
                  option.value === value ? 'is-selected' : ''
                }`}
              >
                <span>{option.label}</span>
                {option.hint && <small>{option.hint}</small>}
              </li>
            ))}
        </ul>,
        document.body,
      )}
    </div>
  )
}
