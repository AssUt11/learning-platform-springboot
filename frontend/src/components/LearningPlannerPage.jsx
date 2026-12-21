import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Route } from "lucide-react";
import { adoptClassicRoute, getClassicRoutes } from "../api/planning";
import LearningPlanningPage from "./LearningPlanningPage";

export default function LearningPlannerPage({ user, categoryTree, onFinish, onLogout, setPage, mode = "home" }) {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState(""), [reload, setReload] = useState(0);
  const epoch = useRef(0);
  useEffect(() => { epoch.current++; setBusy(""); return () => { epoch.current++; }; }, [user.id, mode]);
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
      <article><BookOpen size={26} aria-hidden="true" /><h2>选择经典路线</h2><p>直接采用课程目录中的成熟学习顺序，从基础逐步进入项目实践。</p><ul><li>按技术方向选择</li><li>采用后立即打开自己的路径</li><li>保留历史规划，随时切换</li></ul><button className="primary-btn" type="button" onClick={() => choose("classic")}>选择经典路线<ArrowRight size={16} /></button></article>
      <article><Route size={26} aria-hidden="true" /><h2>按目标生成路线</h2><p>通过问答明确学习用途、已有基础和可投入的时间，再确认适合自己的路线。</p><ul><li>区分后端开发、数据分析等用途</li><li>结合已有学习与测验记录</li><li>生成后确认，直接进入我的学习</li></ul><button className="primary-btn" type="button" onClick={() => choose("personalized")}>按目标生成路线<ArrowRight size={16} /></button></article>
    </section> : <>
      <div className="planner-mode-heading"><button type="button" onClick={() => choose("home")}><ArrowLeft size={15} />返回规划方式</button><h2>选择经典路线</h2><p>路线只包含平台已经发布、可以学习的课程。</p></div>
      {loading && <p role="status">正在读取可用路线…</p>}
      {error && <div className="inline-error-state" role="alert">{error}<button type="button" onClick={() => setReload(value => value + 1)}>重新读取</button></div>}
      <section className="planner-classic-routes" aria-label="经典路线">{routes.map(route => <article key={route.id}>
        <header><h3>{route.title}</h3><span>{route.stepCount} 个学习步骤</span></header><p>{route.description}</p>
        <ol>{route.courses?.slice(0, 3).map(course => <li key={course.id}>{course.title.replace(/【功能演示】\s*/g, "")}</li>)}</ol>
        {route.notice && <p className="muted">{route.notice}</p>}
        <button type="button" className={route.available ? "primary-btn" : ""} disabled={!route.available || !!busy} onClick={() => adopt(route)}>{busy === route.id ? "正在保存路线…" : route.available ? "采用并打开路线" : "课程准备中"}{route.available && <ArrowRight size={15} />}</button>
      </article>)}</section>
      {!loading && !error && !routes.length && <p>暂无可用经典路线，可以选择按目标生成路线。</p>}
    </>}
  </main>;
}
