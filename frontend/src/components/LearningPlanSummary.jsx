import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, GitBranch, RefreshCcw } from "lucide-react";
import { activateLearningPlan, getCurrentLearningPlan } from "../api/planning";
import CompactRecordList from "./CompactRecordList";
import { cleanLearningTitle, nextLearningAction, routeProgress, routeState, routeStateText } from "../utils/learningRoute";
import LearningRoutePreview from "./LearningRoutePreview";

export default function LearningPlanSummary({ user, setPage }) {
  const [data, setData] = useState(null), [error, setError] = useState(""), [reload, setReload] = useState(0);
  const [switching, setSwitching] = useState(false);
  const chain = useRef(null), activeNode = useRef(null);
  const epoch = useRef(0);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    epoch.current++; setData(null); setSwitching(false); setError("");
    getCurrentLearningPlan().then(result => { if (active) setData(result); }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; epoch.current++; };
  }, [user?.id, reload]);
  const path = data?.path, nodes = path?.nodes || [], answers = data?.profile?.answers || {};
  const next = nextLearningAction(path);
  const nextId = next?.nodeId ?? next?.id;
  const nextIndex = nodes.findIndex(node => String(node.id) === String(nextId));
  const completed = nodes.filter(node => routeState(node) === "done").length;
  const history = Array.isArray(data?.paths) ? data.paths : [];
  const switchPath = async pathId => {
    if (!pathId || pathId === path?.pathId || switching) return;
    setSwitching(true); setError("");
    const requestEpoch = epoch.current;
    try { const result = await activateLearningPlan(pathId); if (requestEpoch === epoch.current) setData(result); }
    catch (cause) { if (requestEpoch === epoch.current) setError(cause.message || "路线切换失败，请重试。"); }
    finally { if (requestEpoch === epoch.current) setSwitching(false); }
  };
  // Design alternatives stay on explicit development preview links until one is selected.
  const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("planPreview") : null;
  useEffect(() => {
    const root = chain.current;
    if (!root) return;
    const current = activeNode.current?.closest("li");
    const anchor = current?.previousElementSibling || current;
    root.scrollLeft = anchor ? anchor.getBoundingClientRect().left - root.getBoundingClientRect().left + root.scrollLeft : 0;
    const updateEdges = () => {
      root.classList.toggle("has-left", root.scrollLeft > 2);
      root.classList.toggle("has-right", root.scrollWidth - root.clientWidth - root.scrollLeft > 2);
    };
    const scrollHorizontally = event => {
      if (!event.deltaY || event.deltaX || event.ctrlKey || event.shiftKey) return;
      const direction = event.deltaY < 0 ? "has-left" : "has-right";
      if (!root.classList.contains(direction)) return;
      event.preventDefault();
      root.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    };
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(root);
    root.addEventListener("scroll", updateEdges);
    root.addEventListener("wheel", scrollHorizontally, { passive: false });
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", updateEdges);
      root.removeEventListener("wheel", scrollHorizontally);
    };
  }, [nextId, nodes.length, path?.pathId, preview]);
  if (!user?.id || user.role === "admin") return null;
  const open = node => {
    if (!node?.courseId || node.learningState === "课程已下架") return;
    const lessonId = node.lessonId || node.nextLessonId;
    setPage(lessonId ? "learn" : "course", { courseId: node.courseId, ...(lessonId ? { lessonId } : {}) });
  };
  const edges = path?.edges || path?.links || [];
  return <section className={`home-learning-plan learning-route${["A", "B"].includes(preview) ? " is-route-preview" : ""}`} aria-label="我的学习计划" aria-busy={!data && !error}>
    <header className="learning-route-heading">
      <div><h2>当前学习路径</h2><p className="learning-route-basis">{answers.subject ? `推荐依据：你选择了 ${answers.subject} 方向${answers.purpose ? `，用于${answers.purpose}` : ""}${answers.dailyMinutes ? `，每天计划学习 ${answers.dailyMinutes} 分钟` : ""}。` : path?.summary || "根据你的学习目标和已发布课程安排学习。"}</p></div>
      <button onClick={() => setPage("planning", { mode: path?.available ? "personalized" : "home" })}>{path?.available ? "调整规划" : "打开学习路径规划师"}<ArrowRight size={15} /></button>
    </header>
    {data && <div className="learning-route-toolbar"><label>当前路线<select aria-label="切换学习路径" value={path?.pathId || ""} disabled={switching || !history.length} onChange={event => switchPath(event.target.value)}>{!history.some(item => item.pathId === path?.pathId) && <option value={path?.pathId || ""}>{path?.title || "尚未采用路线"}</option>}{history.map(item => <option key={item.pathId} value={item.pathId}>{item.title}</option>)}</select></label><CompactRecordList items={history} limit={0} label="历史规划" triggerLabel="历史规划" dialogTitle="历史规划" resetKey={`${user?.id}:${path?.pathId}`}>{item => <article className="learning-plan-history-row" key={item.pathId}><div><strong>{item.title}</strong><p>{item.kind === "classic" ? "经典路线" : "个性化规划"} · {item.stepCount} 步{item.createdAt ? ` · ${new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false })}` : ""}</p></div><button type="button" disabled={switching || item.pathId === path?.pathId} onClick={event => { event.currentTarget.closest("dialog")?.close(); switchPath(item.pathId); }}>{item.pathId === path?.pathId ? "当前路线" : "切换到此路线"}</button></article>}</CompactRecordList>{switching && <span role="status">正在切换路线…</span>}</div>}
    {error ? <div className="inline-error-state" role="alert">学习路径加载失败：{error}<button onClick={() => setReload(v => v + 1)}>重试</button></div> : !data ? <p role="status">正在读取学习路线与课时进度…</p> : nodes.length && ["A", "B"].includes(preview) ? <LearningRoutePreview data={data} next={next} layout={preview} onOpen={open} setPage={setPage} /> : nodes.length ? <>
      <div className="learning-route-status">
        <span>共 {nodes.length} 步 · 已完成 {completed} 步（含测验）{nextIndex >= 0 ? ` · 第 ${nextIndex + 1} 步${routeStateText(nodes[nextIndex])}` : ""}</span>
        <div className="learning-route-legend">
          <span className="edge">实线先修 · 虚线建议顺序</span>
          <span>未开始</span><span className="current">学习中</span><span className="quiz">待测验</span><span className="review">待巩固</span><span className="done">已完成</span>
        </div>
      </div>
      <div className="learning-route-next">
        <div><span>{next ? "下一步" : completed === nodes.length ? "路线学习已完成" : "暂无可学习节点"}</span><strong>{cleanLearningTitle(next?.lessonTitle || next?.title || "查看需要巩固的章节")}</strong>{next?.reason && <p>{next.reason}</p>}</div>
        <div className="learning-route-actions"><button onClick={() => setPage("graph", { view: "path", ...(path.pathId ? { pathId: path.pathId } : { courseId: next?.courseId || nodes[0]?.courseId }) })}><GitBranch size={16} />完整知识图谱</button>{next?.courseId ? <button className="primary-btn" data-action="primary" onClick={() => open(next)}>继续学习<ArrowRight size={16} /></button> : <button className="primary-btn" data-action="primary" onClick={() => setPage("report")}>查看学情分析<ArrowRight size={16} /></button>}</div>
      </div>
      <ol className="learning-route-chain" ref={chain} aria-label={`学习路径，共 ${nodes.length} 步`}>
        {nodes.map((node, index) => {
          const progress = routeProgress(node), state = routeState(node), isNext = state !== "done" && String(node.id) === String(nextId);
          const previous = nodes[index - 1];
          const edge = edges.find(item => item.source === previous?.id && item.target === node.id);
          const prerequisite = edge && ["prerequisite", "requires", "PREREQUISITE_OF"].includes(edge.relation || edge.type);
          const title = cleanLearningTitle(node.title);
          const relation = `${prerequisite ? "先修" : "建议先学"}：${cleanLearningTitle(previous?.title)}`;
          return <li key={node.id}>
            {index > 0 && <span className={`learning-route-connector${prerequisite ? " is-prerequisite" : ""}`} role="img" aria-label={relation} title={relation}><ArrowRight size={16} aria-hidden="true" /></span>}
            <button type="button" ref={isNext ? activeNode : undefined} className={`learning-route-node is-${state}${isNext ? " is-current" : ""}`} aria-current={isNext ? "step" : undefined} disabled={!node.courseId || node.learningState === "课程已下架"} onClick={() => open(isNext ? next : node)}>
              <span className="learning-route-node-top">
                <span>{state === "done" && <CheckCircle2 size={15} />}{String(index + 1).padStart(2, "0")}</span>
                <span className="route-state-label">{routeStateText(node, state)}</span>
              </span>
              <strong title={title}>{title}</strong>
              <span className="learning-route-node-bottom">
                <span>{isNext && progress < 100 ? "当前节点" : "课时进度"}</span><b>{progress}%</b>
              </span>
              <progress aria-label={`${title}学习进度`} value={progress} max="100" />
            </button>
          </li>;
        })}
      </ol>
      {data.relatedCourses?.length > 0 && <div className="learning-route-related"><h3>同方向拓展</h3>{data.relatedCourses.map(course => <button key={course.id} title={course.reason} onClick={() => setPage("course", { courseId: course.id })}><span>{cleanLearningTitle(course.title)}</span><small>{course.reason}</small><ArrowRight size={15} /></button>)}</div>}
    </> : <div className="learning-route-empty"><p>还没有可用路线。选择学习方向后，即可从已发布课程开始。</p><button className="primary-btn" onClick={() => setPage("planning")}>选择学习目标<ArrowRight size={16} /></button><button onClick={() => setPage("home")}>浏览课程</button></div>}
    {data && <button className="learning-route-refresh" onClick={() => setReload(v => v + 1)}><RefreshCcw size={13} />刷新学习进度</button>}
  </section>;
}
