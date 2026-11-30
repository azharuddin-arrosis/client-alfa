import { useEffect } from 'react'
import { Icon } from './Icon'

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(onDone, 3200)
    return () => clearTimeout(timer)
  }, [message, onDone])

  if (!message) return null

  return (
    <div className="toast" role="status">
      <Icon name="check" size={18} />
      <span>{message}</span>
    </div>
  )
}
