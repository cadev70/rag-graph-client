interface HtmlRendererProps {
  html: string
}

export function HtmlRenderer({ html }: HtmlRendererProps) {
  return (
    <iframe
      srcDoc={html}
      sandbox="allow-same-origin"
      className="w-full h-full border-0"
      title="Document preview"
    />
  )
}
