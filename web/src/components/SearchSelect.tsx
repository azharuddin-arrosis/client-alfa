import { useId, useMemo, useState } from 'react'
import { useCombobox } from 'downshift'
import { Icon } from './Icon'

export interface SelectOption {
  value: string
  label: string
  hint?: string
}

interface SearchSelectProps {
  label: string
  options: SelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  emptyText?: string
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
  emptyText = 'Tidak ada pilihan.',
}: SearchSelectProps) {
  const id = useId()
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
      {label ? (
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
          {...getInputProps({ id, placeholder: selected ? selected.label : placeholder })}
          className="combobox-input"
          aria-label={label}
        />
        <button
          type="button"
          className="combobox-caret"
          {...getToggleButtonProps({ 'aria-label': `Buka pilihan ${label}` })}
        >
          <Icon name="chevron" size={16} />
        </button>
      </div>

      <ul {...getMenuProps()} className={`combobox-menu ${isOpen ? 'is-open' : ''}`}>
        {isOpen && filtered.length === 0 && (
          <li className="combobox-empty">{emptyText}</li>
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
