import { useId, useMemo, useState } from 'react'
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

      <div className="combobox-control">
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

      <ul {...getMenuProps()} className={`combobox-menu ${isOpen ? 'is-open' : ''}`}>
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
              className={`combobox-item ${highlightedIndex === index ? 'is-active' : ''} ${
                option.value === value ? 'is-selected' : ''
              }`}
            >
              <span>{option.label}</span>
              {option.hint && <small>{option.hint}</small>}
            </li>
          ))}
      </ul>
    </div>
  )
}
