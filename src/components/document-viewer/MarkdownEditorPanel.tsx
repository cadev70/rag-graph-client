import '@mdxeditor/editor/style.css'
import {
  MDXEditor,
  headingsPlugin,
  listsPlugin,
  quotePlugin,
  codeBlockPlugin,
  thematicBreakPlugin,
  linkPlugin,
  markdownShortcutPlugin,
} from '@mdxeditor/editor'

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
        plugins={[
          headingsPlugin(),
          listsPlugin(),
          quotePlugin(),
          codeBlockPlugin(),
          thematicBreakPlugin(),
          linkPlugin(),
          markdownShortcutPlugin(),
        ]}
        contentEditableClassName="prose dark:prose-invert max-w-none min-h-full px-6 py-4 focus:outline-none"
      />
    </div>
  )
}
