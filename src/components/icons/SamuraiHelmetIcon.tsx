interface SamuraiHelmetIconProps {
  className?: string
}

export function SamuraiHelmetIcon({ className }: SamuraiHelmetIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Dome — wider and taller */}
      <path d="M5 14 C5 8 8.5 5 12 5 C15.5 5 19 8 19 14" />

      {/* Kuwagata — 30° V, large */}
      <path d="M7 0.5 C9.5 5 11 9 12 12 C13 9 14.5 5 17 0.5 L15.5 0 C13.5 5 12.5 9 12 10.5 C11.5 9 10.5 5 8.5 0 Z" fill="none" />

      {/* Brim */}
      <path d="M4 14 H20" />

      {/* Shikoro layer 1 — flares out 1.5 each side */}
      <path d="M5 13 L3.5 16 H20.5 L19 13" />

      {/* Shikoro layer 2 — flares out another 2 each side */}
      <path d="M3.5 16 L1.5 19.5 H22.5 L20.5 16" />

      {/* Bottom edge */}
      <path d="M1.5 19.5 H22.5" />
    </svg>
  )
}
