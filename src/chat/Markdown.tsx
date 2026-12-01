import ReactMarkdown from "react-markdown";

/** Assistant text. Raw HTML in the reply is shown as text, never rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-chat space-y-2 leading-relaxed">
      <ReactMarkdown
        skipHtml
        components={{
          a: ({ href, children: label }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 underline"
            >
              {label}
            </a>
          ),
          ul: ({ children: items }) => <ul className="list-disc pl-5">{items}</ul>,
          ol: ({ children: items }) => <ol className="list-decimal pl-5">{items}</ol>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
