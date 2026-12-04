const CODE_FENCE = /^\s*\x60{3}([\w+-]*)\s*$/;
const END_FENCE = /^\s*\x60{3}\s*$/;
const HEADING = /^(#{1,6})\s+(.+)$/;
const LIST_ITEM = /^(?:(\d+)(?:\.(?!\d)|[)）、])\s*|([-+*])\s+)(.+)$/;
const RESULT = /^(?:运行结果|输出结果|预期输出)[：:]\s*(.*)$/;

function inline(text) {
  return text.split(/(\x60[^\x60]+\x60)/).map((part, index) => (
    part.startsWith("`") && part.endsWith("`") ? <code key={index}>{part.slice(1, -1)}</code> : part
  ));
}

function readFence(lines, start) {
  let end = start;
  while (end < lines.length && !END_FENCE.test(lines[end])) end++;
  return { text: lines.slice(start, end).join("\n"), next: Math.min(end + 1, lines.length) };
}

/** Render authored lesson text without interpreting embedded HTML. */
export default function LessonReading({ text = "" }) {
  const lines = String(text).split(/\r?\n/);
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    const start = index;
    const line = lines[index++].trim();
    if (!line) continue;

    const fence = line.match(CODE_FENCE);
    const heading = line.match(HEADING);
    const item = line.match(LIST_ITEM);
    const result = line.match(RESULT);
    if (fence) {
      const code = readFence(lines, index);
      index = code.next;
      blocks.push(<figure className="lesson-code" key={start}>
        <figcaption>{fence[1] || "代码示例"}</figcaption>
        <pre tabIndex={0}><code>{code.text}</code></pre>
      </figure>);
    } else if (heading) {
      const Heading = heading[1].length <= 2 ? "h2" : "h3";
      blocks.push(<Heading key={start}>{inline(heading[2])}</Heading>);
    } else if (item) {
      const ordered = Boolean(item[1]);
      const List = ordered ? "ol" : "ul";
      const items = [item[3]];
      let next = lines[index]?.trim().match(LIST_ITEM);
      while (next && Boolean(next[1]) === ordered) {
        items.push(next[3]);
        next = lines[++index]?.trim().match(LIST_ITEM);
      }
      blocks.push(<List key={start} start={ordered ? Number(item[1]) : undefined}>
        {items.map((value, position) => <li key={position}>{inline(value)}</li>)}
      </List>);
    } else if (result) {
      let output = result[1];
      if (!output && /^\s*\x60{3}(?:text|output)?\s*$/i.test(lines[index] || "")) {
        const code = readFence(lines, index + 1);
        index = code.next;
        output = code.text;
      }
      blocks.push(output ? <figure className="lesson-output" key={start}>
        <figcaption>运行结果</figcaption><pre tabIndex={0}><samp>{output}</samp></pre>
      </figure> : <h3 key={start}>运行结果</h3>);
    } else if (line.startsWith("流程图：")) {
      blocks.push(<figure className="lesson-flow" key={start}>
        <figcaption>知识流程</figcaption>
        <ol>{line.slice(4).split("→").map((step, position) => <li key={position}>{step.trim()}</li>)}</ol>
      </figure>);
    } else {
      blocks.push(<p key={start}>{inline(line)}</p>);
    }
  }
  return <div className="lesson-reading">{blocks}</div>;
}
