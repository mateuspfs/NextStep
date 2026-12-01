import { ButtonHTMLAttributes, ReactNode, useRef, useState } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'outline'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  /** Cooldown mínimo em ms para evitar duplo clique acidental (padrão: 400ms) */
  clickCooldownMs?: number
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  loading = false,
  clickCooldownMs = 400,
  onClick,
  ...props
}: ButtonProps) {
  const [isPending, setIsPending] = useState(false)
  const lastClickRef = useRef<number>(0)

  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none'

  const variants = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200 focus:ring-slate-500',
    outline: 'border border-slate-300 text-slate-700 hover:bg-slate-50 focus:ring-slate-500',
  }

  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  }

  const isDisabled = Boolean(disabled || loading || isPending)
  const effectiveCooldownMs =
    props.type === 'submit' ? Math.max(clickCooldownMs, 800) : clickCooldownMs

  const handleClick: ButtonHTMLAttributes<HTMLButtonElement>['onClick'] = (e) => {
    if (isDisabled) {
      e.preventDefault()
      return
    }

    const now = Date.now()
    if (effectiveCooldownMs > 0 && now - lastClickRef.current < effectiveCooldownMs) {
      e.preventDefault()
      return
    }
    lastClickRef.current = now

    if (!onClick) {
      if (props.type === 'submit' && effectiveCooldownMs > 0) {
        setIsPending(true)
        window.setTimeout(() => {
          setIsPending(false)
        }, effectiveCooldownMs)
      }
      return
    }

    const result = onClick(e) as unknown
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      setIsPending(true)
      Promise.resolve(result).finally(() => {
        setIsPending(false)
      })
    }
  }

  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={isDisabled}
      aria-busy={loading || isPending || undefined}
      onClick={handleClick}
      {...props}
    >
      {children}
    </button>
  )
}
