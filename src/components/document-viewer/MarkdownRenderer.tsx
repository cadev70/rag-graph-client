import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { ScrollArea } from '@/components/ui/scroll-area'

interface MarkdownRendererProps {
  text: string
}

export function MarkdownRenderer({ text }: MarkdownRendererProps) {
  return (
    <ScrollArea className="h-full">
      <div className="prose prose-sm dark:prose-invert max-w-none p-4">
        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeHighlight, rehypeKatex]}>
          {text}
        </ReactMarkdown>
      </div>
    </ScrollArea>
  )
}
