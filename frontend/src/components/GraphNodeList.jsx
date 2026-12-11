import { ArrowDown, ArrowRight, CheckCircle2 } from "lucide-react";

export function GraphViewToggle({ value, onChange }) {
  return (
    <div className="graph-view-toggle" role="group" aria-label="图谱显示方式">
      <button type="button" aria-pressed={value === "graph"} onClick={() => onChange("graph")}>
        图谱视图
      </button>
      <button type="button" aria-pressed={value === "list"} onClick={() => onChange("list")}>
        列表视图
      </button>
    </div>
  );
}

// Knowledge graphs may have several parents or cycles. A list with explicit
// relation descriptions represents them honestly, without pretending to be a tree.
export default function GraphNodeList({ items, selectedId, onSelect, label = "当前图谱节点", layout = "grid", connect = true }) {
  const pathLayout = layout !== "grid";
  const ConnectorArrow = layout === "horizontal" ? ArrowRight : ArrowDown;
  const move = (event, index) => {
    const buttons = event.currentTarget.closest("ul").querySelectorAll("button");
    const next = ["ArrowDown", "ArrowRight"].includes(event.key)
      ? (index + 1) % buttons.length
      : ["ArrowUp", "ArrowLeft"].includes(event.key)
        ? (index + buttons.length - 1) % buttons.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? buttons.length - 1
            : -1;
    if (next >= 0) {
      event.preventDefault();
      buttons[next].focus();
    }
  };
  return (
    <ul className={`graph-node-list${pathLayout ? ` is-path is-${layout}` : ""}`} aria-label={label}>
      {items.map((item, index) => {
        const progress = item.progress != null && Number.isFinite(Number(item.progress)) ? Math.max(0, Math.min(100, Number(item.progress))) : null;
        const completed = ["mastered", "completed"].includes(item.state);
        const prerequisite = items[index + 1]?.prerequisiteIds?.some(id => String(id) === String(item.id));
        return <li key={item.id}>
          <button
            type="button"
            className={[completed ? "is-completed" : "", item.isAncestor ? "is-ancestor" : ""].filter(Boolean).join(" ") || undefined}
            data-graph-list-node={item.id}
            data-graph-parent-id={item.parentId}
            aria-pressed={String(selectedId) === String(item.id)}
            aria-label={pathLayout ? [item.title, item.status, progress == null ? "" : `学习进度 ${progress}%`, item.detail].filter(Boolean).join("，") : undefined}
            onKeyDown={(event) => move(event, index)}
            onClick={(event) => onSelect(item.node || item, event)}
          >
            {pathLayout && <span className="graph-list-node-top"><span>{completed ? <CheckCircle2 size={17} aria-hidden="true" /> : item.kicker || `节点 ${index + 1}`}</span><span>{item.status}</span></span>}
            <strong>{item.title}</strong>
            {item.detail && <span className="graph-list-node-detail" title={item.detail}>{item.detail}</span>}
            {pathLayout && progress != null && <><span className="graph-list-node-progress"><span>学习进度</span><b>{progress}%</b></span><progress value={progress} max="100" aria-label={`${item.title}学习进度`} /></>}
          </button>
          {pathLayout && connect && index < items.length - 1 && <span className={`graph-list-connector${prerequisite ? " is-prerequisite" : ""}`} aria-hidden="true" title={prerequisite ? "先修关系" : "列表顺序"}><ConnectorArrow size={22} />{prerequisite && <small>先修</small>}</span>}
        </li>
      })}
      {!items.length && (
        <li className="graph-list-empty">没有匹配的知识点，可调整搜索或筛选条件。</li>
      )}
    </ul>
  );
}
