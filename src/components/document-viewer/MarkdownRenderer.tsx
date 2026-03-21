import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import { ScrollArea } from '@/components/ui/scroll-area'

interface MarkdownRendererProps {
  text: string
}

export function MarkdownRenderer({ text }: MarkdownRendererProps) {
  return (
    <ScrollArea className="h-full">
      <div className="prose prose-sm dark:prose-invert max-w-none p-4">
        <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
          {text}
        </ReactMarkdown>
      </div>
    </ScrollArea>
  )
}
