import { ScrollArea } from '@/components/ui/scroll-area'

interface PlainTextRendererProps {
  text: string
}

export function PlainTextRenderer({ text }: PlainTextRendererProps) {
  return (
    <ScrollArea className="h-full">
      <pre className="p-4 text-sm whitespace-pre-wrap wrap-break-word font-mono">
        {text}
      </pre>
    </ScrollArea>
  )
}
