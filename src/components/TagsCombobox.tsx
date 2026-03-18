import { useState } from 'react'
import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { cn } from '@/lib/utils'

interface TagsComboboxProps {
  value: string[]
  onChange: (tags: string[]) => void
  disabled?: boolean
  availableTags: string[]
  loading: boolean
  fetchError: boolean
}

export function TagsCombobox({
  value,
  onChange,
  disabled,
  availableTags,
  loading,
  fetchError,
}: TagsComboboxProps) {
  const [open, setOpen] = useState(false)
  const [inputValue, setInputValue] = useState('')

  function addTag(tag: string) {
    const trimmed = tag.trim()
    if (!trimmed || value.includes(trimmed)) return
    onChange([...value, trimmed])
    setInputValue('')
  }

  function removeTag(tag: string) {
    onChange(value.filter(t => t !== tag))
  }

  function removeLastTag() {
    if (value.length === 0) return
    onChange(value.slice(0, -1))
  }

  const unselectedTags = availableTags.filter(t => !value.includes(t))

  const hasExactMatch = unselectedTags.some(
    t => t.toLowerCase() === inputValue.trim().toLowerCase(),
  )
  const showCreate = inputValue.trim().length > 0 && !hasExactMatch

  return (
    <Popover open={open && !disabled} onOpenChange={v => !disabled && setOpen(v)}>
      <PopoverTrigger asChild>
        <div
          role="combobox"
          aria-expanded={open}
          aria-label="Tags filter"
          onClick={() => !disabled && setOpen(true)}
          className={cn(
            'flex min-h-8 flex-wrap items-center gap-1 rounded-md border bg-background px-2 py-1 text-sm',
            'cursor-pointer focus-within:ring-1 focus-within:ring-ring',
            disabled && 'cursor-not-allowed opacity-50',
          )}
        >
          {value.map(tag => (
            <Badge
              key={tag}
              variant="secondary"
              className="flex items-center gap-1 pr-1"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={e => {
                  e.stopPropagation()
                  removeTag(tag)
                }}
                disabled={disabled}
                className="rounded-sm opacity-70 hover:opacity-100 disabled:pointer-events-none"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          {value.length === 0 && (
            <span className="text-muted-foreground">Search for one or more tags…</span>
          )}
        </div>
      </PopoverTrigger>

      <PopoverContent className="w-[280px] p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search tags…"
            value={inputValue}
            onValueChange={setInputValue}
            onKeyDown={e => {
              if (e.key === 'Backspace' && inputValue === '') {
                e.preventDefault()
                removeLastTag()
              }
            }}
          />
          <CommandList>
            {loading && (
              <div className="py-6 text-center text-sm text-muted-foreground">
                Loading tags…
              </div>
            )}

            {!loading && fetchError && (
              <div className="py-6 text-center text-sm text-muted-foreground">
                Failed to load tags — type to add manually
              </div>
            )}

            {!loading && !fetchError && (
              <>
                <CommandEmpty>
                  {inputValue.trim() ? null : 'No tags available'}
                </CommandEmpty>

                {unselectedTags.length > 0 && (
                  <CommandGroup>
                    {unselectedTags.map(tag => (
                      <CommandItem
                        key={tag}
                        value={tag}
                        onSelect={() => {
                          addTag(tag)
                          setOpen(false)
                        }}
                      >
                        <Badge variant="secondary">{tag}</Badge>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}

                {showCreate && (
                  <CommandGroup>
                    <CommandItem
                      value={`__create__${inputValue.trim()}`}
                      onSelect={() => {
                        addTag(inputValue.trim())
                        setOpen(false)
                      }}
                    >
                      {`Create "${inputValue.trim()}"`}
                    </CommandItem>
                  </CommandGroup>
                )}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
