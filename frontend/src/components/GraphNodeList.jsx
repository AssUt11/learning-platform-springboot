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
export default function GraphNodeList({ items, selectedId, onSelect, label = "当前图谱节点" }) {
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
    <ul className="graph-node-list" aria-label={label}>
      {items.map((item, index) => (
        <li key={item.id}>
          <button
            type="button"
            aria-pressed={String(selectedId) === String(item.id)}
            onKeyDown={(event) => move(event, index)}
            onClick={(event) => onSelect(item.node || item, event)}
          >
            <strong>{item.title}</strong>
            {item.detail && <span>{item.detail}</span>}
          </button>
        </li>
      ))}
      {!items.length && (
        <li className="graph-list-empty">没有匹配的知识点，可调整搜索或筛选条件。</li>
      )}
    </ul>
  );
}
