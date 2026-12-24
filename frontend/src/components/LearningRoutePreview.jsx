import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, GitBranch, LocateFixed } from "lucide-react";
import { cleanLearningTitle, learningRouteModules, remainingRouteWeeks, routeProgress, routeState, routeStateText } from "../utils/learningRoute";
import "../learning-route-preview.css";

export default function LearningRoutePreview({ data, next, layout, onOpen, setPage }) {
  const { path, profile } = data;
  const nodes = path.nodes, answers = profile?.answers || {};
  const nextId = next?.nodeId ?? next?.id;
  const currentIndex = nodes.findIndex(node => String(node.id) === String(nextId));
  const done = nodes.filter(node => routeState(node) === "done").length;
  const percent = Math.round(done / nodes.length * 100);
  const weeks = remainingRouteWeeks(nodes, answers.dailyMinutes);
  const modules = useMemo(() => learningRouteModules(nodes), [nodes]);
  const currentModule = modules.find(group => group.items.some(node => String(node.id) === String(nextId))) || modules[0];
  const [selectedModule, setSelectedModule] = useState(null);
  const group = modules.find(item => item.id === selectedModule) || currentModule;
  const visible = layout === "A" ? group.items : nodes;
  const offset = layout === "A" ? group.offset : 0;
  const chain = useRef(null), active = useRef(null);
  const panelId = useId();
  const [range, setRange] = useState({ start: 1, end: 1, back: false, forward: false });

  const locate = () => {
    const root = chain.current, card = active.current;
    if (!root || !card) return;
    const previous = card.closest("li").previousElementSibling?.querySelector(".learning-route-node");
    const anchor = previous || card;
    root.scrollLeft += anchor.getBoundingClientRect().left - root.getBoundingClientRect().left;
  };

  useLayoutEffect(() => {
    const root = chain.current;
    if (!root || layout !== "B") return;
    let frame;
    const measure = () => {
      frame = undefined;
      const bounds = root.getBoundingClientRect();
      const shown = [...root.querySelectorAll(".learning-route-node")].filter(card => {
        const rect = card.getBoundingClientRect();
        return Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) > rect.width / 2;
      });
      const value = {
        start: Number(shown[0]?.dataset.routeIndex || 0) + 1,
        end: Number(shown.at(-1)?.dataset.routeIndex || 0) + 1,
        back: root.scrollLeft > 2,
        forward: root.scrollWidth - root.clientWidth - root.scrollLeft > 2
      };
      setRange(previous => JSON.stringify(previous) === JSON.stringify(value) ? previous : value);
    };
    const schedule = () => { if (frame === undefined) frame = requestAnimationFrame(measure); };
    locate();
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    root.addEventListener("scroll", schedule, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [layout, nextId, nodes]);

  useEffect(() => {
    const root = chain.current;
    if (!root || layout !== "B") return;
    const wheel = event => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? root.clientWidth : 1);
      const target = Math.max(0, Math.min(root.scrollWidth - root.clientWidth, root.scrollLeft + delta));
      if (Math.abs(target - root.scrollLeft) < 1) return;
      event.preventDefault();
      root.scrollLeft = target;
    };
    root.addEventListener("wheel", wheel, { passive: false });
    return () => root.removeEventListener("wheel", wheel);
  }, [layout]);

  const page = direction => {
    const root = chain.current;
    if (!root) return;
    root.scrollBy({ left: direction * Math.max(250, root.clientWidth - 250), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const tabKey = (event, index) => {
    const target = event.key === "ArrowRight" ? (index + 1) % modules.length : event.key === "ArrowLeft" ? (index + modules.length - 1) % modules.length : event.key === "Home" ? 0 : event.key === "End" ? modules.length - 1 : null;
    if (target === null) return;
    event.preventDefault();
    setSelectedModule(modules[target].id);
    event.currentTarget.parentElement.children[target].focus();
  };
  const edges = path.edges || path.links || [];
  const nextAction = <div className="route-preview-next">
      <div><span>{next ? "接着学 · 第 " + (currentIndex + 1) + " / " + nodes.length + " 步" : done === nodes.length ? "路线学习已完成" : "暂无可学习节点"}</span><strong>{cleanLearningTitle(next?.lessonTitle || next?.title) || "回顾已学内容，继续巩固知识"}</strong>{next?.reason && !next.reason.includes("演示") && <p>{next.reason}</p>}</div>
      <div className="learning-route-actions">
        <button type="button" onClick={() => setPage("graph", { view: "path", ...(path.pathId ? { pathId: path.pathId } : { courseId: next?.courseId || nodes[0]?.courseId }) })}><GitBranch size={15} />完整知识图谱</button>
        {next?.courseId ? <button type="button" className="primary-btn" data-action="primary" onClick={() => onOpen(next)}>继续学习<ArrowRight size={15} /></button> : <button type="button" className="primary-btn" data-action="primary" onClick={() => setPage("report")}>查看学情分析<ArrowRight size={15} /></button>}
      </div>
    </div>;
  return <div className={"learning-route-option route-option-" + layout.toLowerCase()} data-route-layout={layout}>
    {layout === "A" && nextAction}
    <div className="route-overview">
      <div className="route-overall-progress">
        <div><strong>{percent}<small>%</small></strong><span>路线已完成 <b>{done} / {nodes.length}</b> 步</span></div>
        <progress value={done} max={nodes.length} aria-label="学习路线完成比例" />
      </div>
      <p>还剩 <b>{nodes.length - done}</b> 步{weeks && <> · 每天 {answers.dailyMinutes} 分钟，预计约 {weeks} 周</>}</p>
      <div className="route-option-legend" aria-label="节点状态与连线说明">
        <span><CheckCircle2 size={13} />已完成</span><span><i className="is-current" />当前</span><span><i className="is-active" />学习中</span><span><i />未开始</span>
        <span className="route-edge-legend"><i />先修</span>
        <span className="route-edge-legend is-suggested"><i />建议顺序</span>
      </div>
    </div>

    {layout === "A" ? <>
      <div className="route-modules" role="tablist" aria-label="学习模块" style={{ gridTemplateColumns: "repeat(" + modules.length + ",minmax(0,1fr))" }}>
        {modules.map((item, index) => {
          const count = item.items.filter(node => routeState(node) === "done").length;
          const isCurrent = item.id === currentModule.id && !!next;
          return <button type="button" role="tab" id={panelId + "-tab-" + index} aria-controls={panelId} aria-selected={item.id === group.id} tabIndex={item.id === group.id ? 0 : -1} key={item.id} onClick={() => setSelectedModule(item.id)} onKeyDown={event => tabKey(event, index)}>
            <span className={"route-module-mark" + (count === item.items.length ? " is-done" : "")}>{count === item.items.length ? <CheckCircle2 size={18} /> : index + 1}</span>
            <span><strong>{item.label}</strong><small>{isCurrent ? "当前模块" : "已完成"} · {count}/{item.items.length} 步</small></span>
          </button>;
        })}
      </div>
      <div className="route-chain-caption"><p>模块 {modules.indexOf(group) + 1} / {modules.length}<strong>{group.label}</strong></p><span>第 {offset + 1}–{offset + visible.length} 步 · {visible.length} 个学习节点</span></div>
    </> : <div className="route-chain-caption">
      <p><strong>从当前节点继续</strong>{currentIndex >= 0 && <span>当前第 {currentIndex + 1} 步 / 共 {nodes.length} 步</span>}</p>
      <div className="route-paging" aria-label="路径翻页">
        <button type="button" className="route-locate" disabled={!next} onClick={locate}><LocateFixed size={14} />定位当前</button>
        <span aria-live="polite">第 {range.start}–{range.end} / {nodes.length} 步</span>
        <button type="button" aria-label="上一页学习节点" disabled={!range.back} onClick={() => page(-1)}><ArrowLeft size={16} /></button>
        <button type="button" aria-label="下一页学习节点" disabled={!range.forward} onClick={() => page(1)}><ArrowRight size={16} /></button>
      </div>
    </div>}

    <div role={layout === "A" ? "tabpanel" : undefined} id={panelId} aria-labelledby={layout === "A" ? panelId + "-tab-" + modules.indexOf(group) : undefined}>
      <ol className={"learning-route-chain route-preview-chain" + (range.forward && layout === "B" ? " has-more-right" : "") + (range.back && layout === "B" ? " has-more-left" : "")} ref={chain} aria-label={"学习路径，共 " + nodes.length + " 步"} style={{ "--route-visible-count": visible.length }}>
        {visible.map((node, localIndex) => {
          const index = localIndex + offset, state = routeState(node), progress = routeProgress(node);
          const current = state !== "done" && String(node.id) === String(nextId);
          const previous = nodes[index - 1];
          const edge = edges.find(item => item.source === previous?.id && item.target === node.id);
          const prerequisite = edge && ["prerequisite", "requires", "PREREQUISITE_OF"].includes(edge.relation || edge.type);
          const title = cleanLearningTitle(node.title);
          return <li key={node.id}>
            {localIndex > 0 && <><span className={"learning-route-connector" + (prerequisite ? " is-prerequisite" : "")} title={(prerequisite ? "先修：" : "建议先学：") + cleanLearningTitle(previous.title)} aria-hidden="true"><ArrowRight size={13} /></span><span className="route-sr-only">{prerequisite ? "先修" : "建议先学"}：{cleanLearningTitle(previous.title)}。</span></>}
            <button type="button" className={"learning-route-node is-" + state + (current ? " is-current" : "")} data-route-index={index} data-route-state={state} aria-current={current ? "step" : undefined} aria-label={"第 " + (index + 1) + " 步，" + title + "，" + routeStateText(node, state) + "，" + progress + "%" + (current ? "，当前学习节点" : "")} title={title} ref={current ? active : undefined} disabled={!node.courseId || node.learningState === "课程已下架"} onClick={() => onOpen(node)}>
              <span className="learning-route-node-top"><span className="route-node-number">{state === "done" ? <CheckCircle2 size={14} /> : <i />}{index + 1}</span><span className={"route-state-pill" + (current ? " is-current" : "")}>{current && state === "active" ? "继续学习" : routeStateText(node, state)}</span></span>
              <strong>{title}</strong>
              <span className="learning-route-node-bottom">{state === "quiz" || state === "review" ? "课时进度" : ""}<b>{progress}%</b></span>
              {progress > 0 ? <progress value={progress} max="100" aria-label={title + "学习进度"} /> : <span className="route-progress-empty" aria-hidden="true" />}
            </button>
          </li>;
        })}
      </ol>
    </div>

    {layout === "B" && nextAction}
  </div>;
}
