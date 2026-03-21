import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import { ScrollArea } from '@/components/ui/scroll-area'

interface MarkdownRendererProps {
  text: string
}

export function MarkdownRenderer({ text }: MarkdownRendererProps) {
  return (
    <ScrollArea className="h-full">
      <div className="p-4 text-sm [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-0.5 [&_p]:mb-2 [&_p:last-child]:mb-0 [&_a]:underline [&_strong]:font-semibold [&_code]:font-mono [&_code]:text-xs [&_pre]:overflow-x-auto">
        <ReactMarkdown rehypePlugins={[rehypeHighlight]}>
          {text}
        </ReactMarkdown>
      </div>
    </ScrollArea>
  )
}
