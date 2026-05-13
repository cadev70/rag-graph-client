import '@mdxeditor/editor/style.css'
import {
  MDXEditor,
  headingsPlugin,
  listsPlugin,
  quotePlugin,
  codeBlockPlugin,
  codeMirrorPlugin, 
  thematicBreakPlugin,
  linkPlugin,
  markdownShortcutPlugin,
} from '@mdxeditor/editor'
import { languages } from '@codemirror/language-data'
import { toast } from 'sonner'

interface MarkdownEditorPanelProps {
  value: string
  onChange: (value: string) => void
}

export function MarkdownEditorPanel({ value, onChange }: MarkdownEditorPanelProps) {
  return (
    <div className="h-full overflow-auto mdx-editor-wrapper">
      <MDXEditor
        markdown={value}
        onChange={onChange}
        onError={() => toast.warning('Some content could not be parsed and may not display correctly.')}
        plugins={[
          headingsPlugin(),
          listsPlugin(),
          quotePlugin(),
          codeBlockPlugin({ defaultCodeBlockLanguage: 'json' }), 
          codeMirrorPlugin({ codeBlockLanguages: {
            js: 'javascript',
            ts: 'typescript',
            css: 'css',
            html: 'html',
            json: 'json',
            python: 'python',
          } }),
          thematicBreakPlugin(),
          linkPlugin(),
          markdownShortcutPlugin(),
        ]}
        contentEditableClassName="prose dark:prose-invert max-w-none min-h-full px-6 py-4 focus:outline-none"
      />
    </div>
  )
}
