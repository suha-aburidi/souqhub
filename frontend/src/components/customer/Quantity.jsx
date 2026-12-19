import { useState } from 'react'

export default function Quantity({ value, max, onChange, label, disabled }) {
  // While typing, the field may be empty. Commit on blur or Enter.
  const [draft, setDraft] = useState(null)

  function commit() {
    const next = Math.min(Math.max(Math.trunc(Number(draft)), 1), Math.max(max, 1))
    if (draft !== null && draft !== '' && next !== value) onChange(next)
    setDraft(null)
  }

  return (
    <div className="shop-quantity" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" aria-label="Decrease quantity" disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}>−</button>
      <input inputMode="numeric" aria-label="Quantity" value={draft ?? value} disabled={disabled}
        onChange={event => setDraft(event.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      <button type="button" aria-label="Increase quantity" disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}
