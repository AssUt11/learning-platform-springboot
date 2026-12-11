import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, GitBranch, RefreshCcw } from "lucide-react";
import { getCurrentLearningPlan } from "../api/planning";
import { nextLearningAction, routeProgress, routeState, routeStateText } from "../utils/learningRoute";
import LearningRoutePreview from "./LearningRoutePreview";

export default function LearningPlanSummary({ user, setPage }) {
  const [data, setData] = useState(null), [error, setError] = useState(""), [reload, setReload] = useState(0);
  const chain = useRef(null), activeNode = useRef(null);
  useEffect(() => {
    if (user?.role !== "student") return;
    let active = true;
    setError("");
    getCurrentLearningPlan().then(result => { if (active) setData(result); }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [user?.id, reload]);
  const path = data?.path, nodes = path?.nodes || [], answers = data?.profile?.answers || {};
  const next = nextLearningAction(path);
  const nextId = next?.nodeId ?? next?.id;
  const nextIndex = nodes.findIndex(node => String(node.id) === String(nextId));
  const completed = nodes.filter(node => routeState(node) === "done").length;
  // Design alternatives stay on explicit development preview links until one is selected.
  const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("planPreview") : null;
  useEffect(() => {
    if (!chain.current || !activeNode.current) return;
    const frame = chain.current.getBoundingClientRect(), item = activeNode.current.getBoundingClientRect();
    if (item.right > frame.right || item.left < frame.left) chain.current.scrollLeft += item.left - frame.left - 20;
  }, [nextId, nodes.length, !!data]);
  if (user?.role !== "student") return null;
  const open = node => {
    if (!node?.courseId || node.learningState === "课程已下架") return;
    const lessonId = node.lessonId || node.nextLessonId;
    setPage(lessonId ? "learn" : "course", { courseId: node.courseId, ...(lessonId ? { lessonId } : {}) });
  };
  const edges = path?.edges || path?.links || [];
  return <section className={`home-learning-plan learning-route${["A", "B"].includes(preview) ? " is-route-preview" : ""}`} aria-label="我的学习计划" aria-busy={!data && !error}>
    <header className="learning-route-heading">
      <div><h2>推荐学习路径</h2><p className="learning-route-basis">{answers.subject ? `推荐依据：你选择了 ${answers.subject} 方向${answers.dailyMinutes ? `，每天计划学习 ${answers.dailyMinutes} 分钟` : ""}。` : path?.summary || "根据你的学习目标和已发布课程安排学习。"}</p></div>
      <button onClick={() => setPage("planning")}>{path?.available ? "调整学习目标" : "开始规划"}<ArrowRight size={15} /></button>
    </header>
    {error ? <div className="inline-error-state" role="alert">学习路径加载失败：{error}<button onClick={() => setReload(v => v + 1)}>重试</button></div> : !data ? <p role="status">正在读取学习路线与课时进度…</p> : nodes.length && ["A", "B"].includes(preview) ? <LearningRoutePreview data={data} next={next} layout={preview} onOpen={open} setPage={setPage} /> : nodes.length ? <>
      <div className="learning-route-status"><span>共 {nodes.length} 步 · 已完成 {completed} 步{nextIndex >= 0 ? ` · 第 ${nextIndex + 1} 步${routeStateText(nodes[nextIndex])}` : ""}</span><div className="learning-route-legend"><span className="done">已完成</span><span className="current">进行中</span><span>待学习</span></div></div>
      <ol className="learning-route-chain" ref={chain} aria-label={`学习路径，共 ${nodes.length} 步`}>
        {nodes.map((node, index) => {
          const progress = routeProgress(node), state = routeState(node), isNext = state !== "done" && String(node.id) === String(nextId);
          const previous = nodes[index - 1];
          const edge = edges.find(item => item.source === previous?.id && item.target === node.id);
          const prerequisite = edge && ["prerequisite", "requires", "PREREQUISITE_OF"].includes(edge.relation || edge.type);
          return <li key={node.id}>
            {index > 0 && <span className={`learning-route-connector${prerequisite ? " is-prerequisite" : ""}`} aria-label={prerequisite ? `先修：${previous.title}` : `建议先学：${previous.title}`}><small>{prerequisite ? "先修" : "建议顺序"}</small><ArrowRight size={16} /></span>}
            <button type="button" ref={isNext ? activeNode : undefined} className={`learning-route-node is-${state}${isNext ? " is-current" : ""}`} aria-current={isNext ? "step" : undefined} disabled={!node.courseId || node.learningState === "课程已下架"} onClick={() => open(node)}>
              <span className="learning-route-node-top"><span>{state === "done" ? <CheckCircle2 size={17} /> : `节点 ${index + 1}`}</span><span>{routeStateText(node, state)}</span></span>
              <strong>{node.title}</strong><span className="learning-route-node-bottom"><span>{isNext ? "当前节点" : "课程进度"}</span><b>{progress}%</b></span><progress aria-label={`${node.title}学习进度`} value={progress} max="100" />
            </button>
          </li>;
        })}
      </ol>
      <div className="learning-route-next">
        <div><span>{next ? "下一步" : completed === nodes.length ? "路线学习已完成" : "暂无可学习节点"}</span><strong>{next?.lessonTitle || next?.title || "查看需要巩固的章节"}</strong>{next?.reason && <p>{next.reason}</p>}</div>
        <div className="learning-route-actions"><button onClick={() => setPage("graph", { view: "path", ...(path.pathId ? { pathId: path.pathId } : { courseId: next?.courseId || nodes[0]?.courseId }) })}><GitBranch size={16} />完整知识图谱</button>{next?.courseId ? <button className="primary-btn" onClick={() => open(next)}>继续学习<ArrowRight size={16} /></button> : <button className="primary-btn" onClick={() => setPage("report")}>查看学情分析<ArrowRight size={16} /></button>}</div>
      </div>
      {data.relatedCourses?.length > 0 && <div className="learning-route-related"><h3>同方向拓展</h3>{data.relatedCourses.map(course => <button key={course.id} title={course.reason} onClick={() => setPage("course", { courseId: course.id })}><span>{course.title}</span><small>{course.reason}</small><ArrowRight size={15} /></button>)}</div>}
    </> : <div className="learning-route-empty"><p>还没有可用路线。选择学习方向后，即可从已发布课程开始。</p><button className="primary-btn" onClick={() => setPage("planning")}>选择学习目标<ArrowRight size={16} /></button><button onClick={() => setPage("home")}>浏览课程</button></div>}
    {data && <button className="learning-route-refresh" onClick={() => setReload(v => v + 1)}><RefreshCcw size={13} />刷新学习进度</button>}
  </section>;
}
