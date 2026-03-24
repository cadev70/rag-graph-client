import { Button } from '@/components/ui/button'
import { TagsCombobox } from '@/components/TagsCombobox'
import type { DocumentFilter } from '@/types'
import { DEFAULT_FILTER } from '@/types'

interface DocumentFilterBarProps {
  filter: DocumentFilter
  availableTags: string[]
  tagsLoading: boolean
  onChange: (patch: Partial<DocumentFilter>) => void
  onClear: () => void
}

const FORMAT_OPTIONS = ['pdf', 'md', 'html', 'txt', 'docx']

function isFilterActive(filter: DocumentFilter): boolean {
  return (
    filter.filename !== DEFAULT_FILTER.filename ||
    filter.format !== DEFAULT_FILTER.format ||
    filter.tags.length > 0 ||
    filter.ingestedAfter !== DEFAULT_FILTER.ingestedAfter ||
    filter.ingestedBefore !== DEFAULT_FILTER.ingestedBefore
  )
}

export function DocumentFilterBar({ filter, availableTags, tagsLoading, onChange, onClear }: DocumentFilterBarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3 items-end">
        {/* Filename search */}
        <div className="flex flex-col gap-1 min-w-[160px]">
          <label className="text-xs text-muted-foreground">Filename</label>
          <input
            type="text"
            placeholder="Search filename…"
            value={filter.filename}
            onChange={e => onChange({ filename: e.target.value })}
            className="h-8 rounded-md border bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {/* Format filter */}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted-foreground">Format</label>
          <select
            aria-label="Format"
            value={filter.format}
            onChange={e => onChange({ format: e.target.value })}
            className="h-8 rounded-md border bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">All formats</option>
            {FORMAT_OPTIONS.map(f => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        {/* Tags multi-select */}
        <div className="flex flex-col gap-1 min-w-[200px] flex-1">
          <label className="text-xs text-muted-foreground">Tags</label>
          <TagsCombobox
            value={filter.tags}
            onChange={tags => onChange({ tags })}
            availableTags={availableTags}
            loading={tagsLoading}
            fetchError={false}
          />
        </div>

        {/* Date range */}
        <div className="flex flex-col gap-1">
          <label htmlFor="ingested-after" className="text-xs text-muted-foreground">Ingested after</label>
          <input
            id="ingested-after"
            type="date"
            value={filter.ingestedAfter ? filter.ingestedAfter.slice(0, 10) : ''}
            onChange={e => {
              const val = e.target.value
              onChange({ ingestedAfter: val ? `${val}T00:00:00Z` : '' })
            }}
            className="h-8 rounded-md border bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="ingested-before" className="text-xs text-muted-foreground">Ingested before</label>
          <input
            id="ingested-before"
            type="date"
            value={filter.ingestedBefore ? filter.ingestedBefore.slice(0, 10) : ''}
            onChange={e => {
              const val = e.target.value
              onChange({ ingestedBefore: val ? `${val}T23:59:59Z` : '' })
            }}
            className="h-8 rounded-md border bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {isFilterActive(filter) && (
          <Button variant="ghost" size="sm" onClick={onClear} className="self-end">
            Clear filters
          </Button>
        )}
      </div>

      {/* Tag mode toggle — visible only when tags are selected */}
      {filter.tags.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Match:</span>
          <div className="flex rounded-md border overflow-hidden">
            <Button
              variant={filter.tagMode === 'any' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-none h-7 px-3 text-xs"
              onClick={() => onChange({ tagMode: 'any' })}
            >
              Any
            </Button>
            <Button
              variant={filter.tagMode === 'all' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-none h-7 px-3 text-xs"
              onClick={() => onChange({ tagMode: 'all' })}
            >
              All
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
