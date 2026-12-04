import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import AiMarkdownBody from "./AiMarkdownBody";
import "katex/dist/katex.min.css";
export default function AiMathText({ content }) {
  return (
    <AiMarkdownBody
      content={content}
      mathPlugins={[remarkMath]}
      mathTransforms={[
        [rehypeKatex, { trust: false, throwOnError: false, maxExpand: 1000, maxSize: 20 }]
      ]}
    />
  );
}
