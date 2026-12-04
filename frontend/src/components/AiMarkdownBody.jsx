import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github.css";
import "../ai-rich-text.css";

function textOf(node) {
  return node?.type === "text" ? node.value : (node?.children || []).map(textOf).join("");
}

function CodeBlock({ node, children }) {
  const [status, setStatus] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textOf(node));
      setStatus("已复制");
    } catch {
      setStatus("请选中代码复制");
    }
  };
  return (
    <div className="ai-code-block">
      <button type="button" onClick={copy} aria-label="复制代码">
        {status || "复制代码"}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

export default function AiMarkdownBody({ content, mathPlugins = [], mathTransforms = [] }) {
  return (
    <div className="ai-markdown">
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm, ...mathPlugins]}
        rehypePlugins={[
          ...mathTransforms,
          [rehypeHighlight, { detect: false, ignoreMissing: true }]
        ]}
        components={{
          pre: CodeBlock,
          img: ({ alt }) => <span>{alt || "图片说明"}</span>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          )
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
