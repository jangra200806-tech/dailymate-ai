import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";

type Props = {
  content: string;
  className?: string;
};

/**
 * Renders AI output as Markdown. Raw HTML is not rendered (react-markdown's
 * default), so model output can never inject markup into the page.
 */
export function Markdown({ content, className }: Props) {
  return (
    <div className={cn("md-body", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node, ...rest }) => {
            void node;
            return <a {...rest} target="_blank" rel="noopener noreferrer" />;
          },
          table: ({ node, ...rest }) => {
            void node;
            return (
              <div className="md-table-wrap">
                <table {...rest} />
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
