import { lazy, Suspense } from "react";
import AiMarkdownBody from "./AiMarkdownBody";
const AiMathText = lazy(() => import("./AiMathText"));
export default function AiRichText({ content }) {
  const hasMath = /(^|[^\\])\$\$?[\s\S]+?\$/m.test(content);
  return hasMath ? (
    <Suspense fallback={<AiMarkdownBody content={content} />}>
      <AiMathText content={content} />
    </Suspense>
  ) : (
    <AiMarkdownBody content={content} />
  );
}
