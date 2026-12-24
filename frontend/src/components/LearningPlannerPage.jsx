import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Route } from "lucide-react";
import { adoptClassicRoute, getClassicRoutes } from "../api/planning";
import LearningPlanningPage from "./LearningPlanningPage";

export default function LearningPlannerPage({ user, categoryTree, onFinish, onLogout, setPage, mode = "home" }) {
  const [routes, setRoutes] = useState([]);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState(""), [reload, setReload] = useState(0);
  const epoch = useRef(0);
  useEffect(() => { epoch.current++; setBusy(""); setPreview(null); return () => { epoch.current++; }; }, [user.id, mode]);
  useEffect(() => {
    if (mode !== "classic") return;
    let active = true;
    setLoading(true); setError("");
    getClassicRoutes().then(data => { if (active) setRoutes(Array.isArray(data) ? data : []); })
      .catch(cause => { if (active) setError(cause.message || "经典路线暂时无法读取。"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, reload, user.id]);
  const choose = next => setPage("planning", { mode: next, preserveScroll: true });
  const adopt = async route => {
    if (busy) return;
    setBusy(route.id); setError("");
    const requestEpoch = epoch.current;
    try {
      const path = await adoptClassicRoute(route.id);
      if (requestEpoch !== epoch.current) return;
      onFinish({ path, answers: path.studyIntent || { subject: route.subject, purpose: route.purpose } });
    } catch (cause) { if (requestEpoch === epoch.current) setError(cause.message || "路线暂时无法采用，请重试。"); }
    finally { if (requestEpoch === epoch.current) setBusy(""); }
  };
  if (mode === "personalized") return <LearningPlanningPage user={user} categoryTree={categoryTree} onFinish={onFinish} onLogout={onLogout} embedded onBack={() => choose("home")} />;
  return <main className="content planner-workspace">
    <header className="student-page-heading"><div><h1>学习路径规划师</h1><p>从经典路线开始，或按自己的学习用途生成路线。</p></div><button type="button" onClick={() => setPage("learning")}>打开我的学习<ArrowRight size={16} /></button></header>
    {mode === "home" ? <section className="planner-entry-grid" aria-label="选择规划方式">
      <article><BookOpen size={26} aria-hidden="true" /><h2>选择经典路线</h2><p>先浏览完整学习顺序，再选择适合自己的路线。</p><ul><li>按技术方向选择</li><li>预览各阶段课程，确认后采用</li><li>保留历史规划，随时切换</li></ul><button className="primary-btn" data-action="primary" type="button" onClick={() => choose("classic")}>选择经典路线<ArrowRight size={16} /></button></article>
      <article><Route size={26} aria-hidden="true" /><h2>按目标生成路线</h2><p>通过问答明确学习用途、已有基础和可投入的时间，再确认适合自己的路线。</p><ul><li>区分后端开发、数据分析等用途</li><li>结合已有学习与测验记录</li><li>生成后确认，直接进入我的学习</li></ul><button className="primary-btn" data-action="primary" type="button" onClick={() => choose("personalized")}>按目标生成路线<ArrowRight size={16} /></button></article>
    </section> : <>
      <div className="planner-mode-heading"><button type="button" disabled={!!busy} onClick={() => preview ? setPreview(null) : choose("home")}><ArrowLeft size={15} />{preview ? "返回经典路线" : "返回规划方式"}</button><h2>{preview ? "路径详情预览" : "选择经典路线"}</h2><p>{preview ? "确认采用后，路线会加入我的学习。" : "路线只包含平台已经发布、可以学习的课程。"}</p></div>
      {loading && <p role="status">正在读取可用路线…</p>}
      {error && <div className="inline-error-state" role="alert">{error}<button type="button" onClick={() => setReload(value => value + 1)}>重新读取</button></div>}
      {preview ? <section className="classic-route-preview" aria-label="经典路径详情">
        <header><div><span className="classic-preview-label">经典路线 · {preview.stepCount} 门课程</span><h2>{preview.title}</h2><p>{preview.description}</p></div><button type="button" data-action="primary" disabled={!!busy} onClick={() => adopt(preview)}>{busy ? "正在保存路线…" : "采用此路径"}<ArrowRight size={16} /></button></header>
        <dl className="classic-route-purpose"><div><dt>适用人群</dt><dd>{preview.audience || `希望系统学习${preview.subject || "该方向"}的学生`}</dd></div><div><dt>学习目标</dt><dd>{preview.goal || preview.description}</dd></div></dl>
        <ol className="classic-route-sequence">{(preview.courses || []).map((course, index) => <li key={course.id}><span className="classic-course-order">{String(index + 1).padStart(2, "0")}</span><div><span>{({foundation:"基础阶段",intermediate:"提升阶段",advanced:"实践阶段"})[course.learningStage] || "学习课程"}</span><h3>{String(course.title || "").replace(/【功能演示】\s*/g, "")}</h3>{course.estimatedMinutes > 0 && <p>预计 {course.estimatedMinutes} 分钟</p>}</div></li>)}</ol>
      </section> : <section className="planner-classic-routes" aria-label="经典路线">{routes.map(route => <article key={route.id}>
        <header><h3>{route.title}</h3><span>{route.stepCount} 个学习步骤</span></header><p>{route.description}</p>
        <ol>{route.courses?.slice(0, 3).map(course => <li key={course.id}>{course.title.replace(/【功能演示】\s*/g, "")}</li>)}</ol>
        {route.notice && <p className="muted">{route.notice}</p>}
        <button type="button" className={route.available ? "primary-btn" : ""} disabled={!route.available || !!busy} onClick={() => { setError(""); setPreview(route); }}>{route.available ? "查看路径详情" : "课程准备中"}{route.available && <ArrowRight size={15} />}</button>
      </article>)}</section>}
      {!loading && !error && !routes.length && <p>暂无可用经典路线，可以选择按目标生成路线。</p>}
    </>}
  </main>;
}
