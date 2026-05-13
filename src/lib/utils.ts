import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Shortens a file path with a UUID prefix segment.
 * e.g. '2f3e5053-7f1c-47e6-905c-0b9821c50b5f/heros-journey.md'
 *   → '2f3e5...50b5f/heros-journey.md'
 */
export function shortenFileName(filePath: string, prefixChars = 5, suffixChars = 5): string {
  const slashIndex = filePath.indexOf('/')
  if (slashIndex === -1) return filePath

  const segment = filePath.slice(0, slashIndex)
  const rest = filePath.slice(slashIndex)

  if (segment.length <= prefixChars + suffixChars + 3) return filePath

  const shortened = `${segment.slice(0, prefixChars)}...${segment.slice(-suffixChars)}`
  return shortened + rest
}
