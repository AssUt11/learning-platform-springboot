import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";

export default function GraphHierarchyList({ columns, selectedId, trail, onSelect, relations, autoReveal = true }) {
  const viewport = useRef(null), content = useRef(null);
  const marker = useId().replaceAll(":", "");
  const [geometry, setGeometry] = useState({ width: 0, height: 0, edges: [] });
  const nodes = useMemo(() => columns.flatMap(column => column.items), [columns]);
  const edges = useMemo(() => relations || nodes.filter(node => node.parentId).map(node => ({ source: node.parentId, target: node.id, course: node.node.type === "course" })), [nodes, relations]);

  useLayoutEffect(() => {
    const root = viewport.current, body = content.current;
    if (!root || !body) return;
    let frame;
    const measure = () => {
      frame = undefined;
      const bounds = body.getBoundingClientRect(), clip = root.getBoundingClientRect();
      const sticky = (body.querySelector('[data-hierarchy-column="categories"]') || body.querySelector('[data-hierarchy-column="root"]'))?.getBoundingClientRect();
      const cards = new Map([...body.querySelectorAll("[data-graph-list-node]")].map(card => [card.dataset.graphListNode, card]));
      const paths = edges.flatMap(edge => {
        const source = cards.get(String(edge.source)), target = cards.get(String(edge.target));
        if (!source || !target) return [];
        const from = source.getBoundingClientRect(), to = target.getBoundingClientRect();
        const targetClip = target.closest("ul").getBoundingClientRect(), sourceClip = source.closest("ul").getBoundingClientRect();
        const center = to.top + to.height / 2, sourceCenter = from.top + from.height / 2;
        if (center < targetClip.top || center > targetClip.bottom || sourceCenter < sourceClip.top || sourceCenter > sourceClip.bottom) return [];
        const targetColumn = target.closest("[data-hierarchy-column]").dataset.hierarchyColumn;
        if (!["root", "categories"].includes(targetColumn) && (to.left < (sticky?.right || clip.left) || to.left > clip.right)) return [];
        if (from.right > to.left) {
          if (source.closest("[data-hierarchy-column]") !== target.closest("[data-hierarchy-column]")) return [];
          const x = from.right - bounds.left, y = sourceCenter - bounds.top, endY = center - bounds.top;
          return [{ ...edge, d: `M ${x} ${y} C ${x + 28} ${y} ${x + 28} ${endY} ${x + 5} ${endY}` }];
        }
        const x = from.right - bounds.left, y = sourceCenter - bounds.top;
        const endX = to.left - bounds.left - 5, endY = center - bounds.top, turn = (x + endX) / 2;
        return [{ ...edge, d: `M ${x} ${y} C ${turn} ${y} ${turn} ${endY} ${endX} ${endY}` }];
      });
      const next = { width: body.offsetWidth, height: body.offsetHeight, edges: paths };
      setGeometry(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    const schedule = () => { if (frame === undefined) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(root); observer.observe(body);
    body.querySelectorAll("[data-graph-list-node]").forEach(card => observer.observe(card));
    root.addEventListener("scroll", schedule, { capture: true, passive: true });
    measure();
    return () => { observer.disconnect(); root.removeEventListener("scroll", schedule, true); if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [edges]);

  const lastColumn = columns.at(-1)?.id;
  useLayoutEffect(() => {
    const root = viewport.current;
    const column = content.current?.querySelector(".knowledge-hierarchy-column:last-child");
    if (!root || !column || !autoReveal) return;
    const reveal = () => { root.scrollLeft = Math.max(0, column.offsetLeft + column.offsetWidth - root.clientWidth + 22); };
    const observer = new ResizeObserver(reveal);
    observer.observe(root);
    reveal();
    return () => observer.disconnect();
  }, [lastColumn, autoReveal]);

  const move = (event, item, column) => {
    let next;
    const index = column.items.indexOf(item);
    if (event.key === "ArrowRight") next = edges.find(edge => edge.source === item.id)?.target;
    else if (event.key === "ArrowLeft") next = edges.find(edge => edge.target === item.id)?.source;
    else if (event.key === "ArrowDown") next = column.items[(index + 1) % column.items.length]?.id;
    else if (event.key === "ArrowUp") next = column.items[(index + column.items.length - 1) % column.items.length]?.id;
    else if (event.key === "Home") next = column.items[0]?.id;
    else if (event.key === "End") next = column.items.at(-1)?.id;
    else return;
    event.preventDefault();
    if (next) [...content.current.querySelectorAll("[data-graph-list-node]")].find(card => card.dataset.graphListNode === String(next))?.focus();
  };

  return <div ref={viewport} className="knowledge-hierarchy" style={{ "--hierarchy-column-count": columns.length }} role="list" aria-label="当前图谱节点">
    <div ref={content} className="knowledge-hierarchy-content">
      <svg className="knowledge-hierarchy-lines" width={geometry.width} height={geometry.height} aria-hidden="true">
        <defs><marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L7,3.5 L0,7 Z" fill="context-stroke" /></marker></defs>
        {geometry.edges.map(edge => <path key={`${edge.source}-${edge.target}`} data-source={edge.source} data-target={edge.target} data-relation={edge.type} className={`knowledge-hierarchy-edge${trail.has(edge.target) || edge.target === selectedId || edge.source === selectedId ? " is-active" : ""}${edge.course ? " is-course" : ""}`} d={edge.d} markerEnd={`url(#${marker})`} />)}
      </svg>
      <div className="knowledge-hierarchy-columns">
        {columns.map(column => <div className={`knowledge-hierarchy-column kind-${column.kind}`} data-hierarchy-column={column.id} role="listitem" key={column.id}>
          {column.label && <h3>{column.label}</h3>}
          <ul aria-label={column.label || "全部大类入口"}>
            {column.items.map(item => <li key={item.id}>
              <button type="button" className={`knowledge-hierarchy-node${trail.has(item.id) ? " is-ancestor" : ""} learning-${item.state || "unmapped"}`} data-graph-list-node={item.id} data-graph-parent-id={item.parentId} aria-pressed={selectedId === item.id} aria-label={[item.title, item.status, item.progress == null ? "" : `学习进度 ${item.progress}%`, item.detail].filter(Boolean).join("，")} title={item.relation || item.title} onKeyDown={event => move(event, item, column)} onClick={event => onSelect(item.node, event)}>
                <span className="knowledge-hierarchy-node-main">{column.kind === "course" ? <BookOpen size={15} aria-hidden="true" /> : column.kind !== "root" && <i className="hierarchy-status-dot" aria-hidden="true" />}<strong>{item.title}</strong>{item.progress != null && <span className="hierarchy-node-percent">{item.progress}%</span>}{column.kind === "course" && <ArrowUpRight size={15} aria-hidden="true" />}</span>
                {column.kind === "root" && <progress value={item.progress} max="100" aria-label={`${item.title}学习进度`} />}
                {item.detail && column.kind === "course" && <span className="hierarchy-course-lesson">{item.detail}</span>}
              </button>
            </li>)}
          </ul>
          {!column.items.length && <p className="hierarchy-branch-message" role="status">{column.message || "暂无匹配分类"}</p>}
          {column.action && <button className="hierarchy-branch-action" type="button" onClick={event => onSelect(column.action.node, event)}>{column.action.label}</button>}
        </div>)}
      </div>
    </div>
  </div>;
}
