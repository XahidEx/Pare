interface PareMarkProps {
  className?: string
}

export function PareMark({ className = 'h-5 w-5' }: PareMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 text-[var(--pine)] ${className}`}
    >
      <path d="M0 0h5v24H0V0Z" fill="currentColor" />
      <path d="M9 0h15v16l-8 8H9V0Z" fill="currentColor" />
    </svg>
  )
}

interface PareWordmarkProps {
  size?: 'sm' | 'md'
}

export function PareWordmark({ size = 'sm' }: PareWordmarkProps) {
  if (size === 'md') {
    return (
      <span className="inline-flex items-center gap-2.5">
        <PareMark className="h-[22px] w-[22px]" />
        <span className="font-serif-editorial text-2xl font-medium leading-none tracking-tight text-[var(--ink)]">
          Pare
        </span>
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2">
      <PareMark className="h-[18px] w-[18px]" />
      <span className="font-serif-editorial text-[19px] font-medium leading-none tracking-tight text-[var(--ink)]">
        Pare
      </span>
    </span>
  )
}
