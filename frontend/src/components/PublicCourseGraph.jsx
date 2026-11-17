import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, GitBranch, Search } from "lucide-react";
import request from "../utils/request";
import { getCourses } from "../api/course";
import "../public-course-graph.css";

const STAGES = [
  { id: "foundation", name: "基础课程", detail: "建立概念，打好基础" },
  { id: "intermediate", name: "中级课程", detail: "连接知识，增加实践" },
  { id: "advanced", name: "进阶课程", detail: "深入原理，综合应用" }
];
const PAGE_SIZE = 8;
const sameId = (a, b) => String(a) === String(b);

export default function PublicCourseGraph({ selection, setPage, children }) {
  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [categoryError, setCategoryError] = useState("");
  const [courses, setCourses] = useState([]);
  const [courseLoading, setCourseLoading] = useState(false);
  const [courseError, setCourseError] = useState("");
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [pageNum, setPageNum] = useState(1);
  const [query, setQuery] = useState("");
  const [keyword, setKeyword] = useState("");
  const [reload, setReload] = useState(0);
  const [width, setWidth] = useState(0);
  const canvas = useRef(null);
  const expansionOrigin = useRef(null);
  const centerAnimation = useRef(null);
  const branchAnimations = useRef([]);
  const knowledgeMode = selection.mode === "knowledge";
  const Container = knowledgeMode ? "section" : "main";
  const category = categories.find(item => sameId(item.id, selection.categoryId));
  const direction = category?.directions?.find(item => sameId(item.id, selection.directionId));
  const stage = STAGES.find(item => item.id === selection.learningStage);
  const invalid = !categoryLoading && !categoryError && (
    (selection.categoryId && !category) || (selection.directionId && !direction) ||
    (selection.learningStage && (!stage || !direction))
  );
  const title = stage?.name || direction?.name || category?.name || "知度课程";
  const childKind = stage ? "course" : direction ? "stage" : category ? "direction" : "category";
  const childLabel = { category: "一级大类", direction: "学习方向", stage: "课程阶段", course: "课程" }[childKind];

  useEffect(() => {
    const abort = new AbortController();
    let alive = true;
    setCategoryLoading(true); setCategoryError("");
    request("/categories", { signal: abort.signal }).then(data => {
      if (alive) setCategories(Array.isArray(data) ? data : data?.list || []);
    }).catch(error => {
      if (alive && error.code !== "ERR_CANCELED") setCategoryError(error.message || "分类暂时无法读取");
    }).finally(() => { if (alive) setCategoryLoading(false); });
    return () => { alive = false; abort.abort(); };
  }, [reload]);
  useEffect(() => {
    setQuery(""); setKeyword(""); setPageNum(1);
  }, [selection.categoryId, selection.directionId, selection.learningStage]);
  useEffect(() => {
    const timer = setTimeout(() => { setKeyword(query.trim()); setPageNum(1); }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    const abort = new AbortController();
    let alive = true;
    setCourses([]); setCourseError("");
    if (!stage || !direction || invalid || knowledgeMode) { setCourseLoading(false); return () => abort.abort(); }
    setCourseLoading(true);
    getCourses({ categoryId: category.id, directionId: direction.id, learningStage: stage.id, keyword, pageNum, pageSize: PAGE_SIZE }, { signal: abort.signal })
      .then(data => {
        if (!alive) return;
        setCourses(data.list || []);
        setMeta({ total: data.total ?? 0, totalPages: Math.max(1, data.totalPages || 1) });
      }).catch(error => { if (alive && error.code !== "ERR_CANCELED") setCourseError(error.message || "课程暂时无法读取"); })
      .finally(() => { if (alive) setCourseLoading(false); });
    return () => { alive = false; abort.abort(); };
  }, [category?.id, direction?.id, stage?.id, invalid, knowledgeMode, keyword, pageNum, reload]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [knowledgeMode, !!categoryError, !!courseError, !!invalid]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stopMotion = () => {
      if (!media.matches) return;
      centerAnimation.current?.cancel();
      branchAnimations.current.forEach(animation => animation.cancel());
    };
    media.addEventListener("change", stopMotion);
    return () => media.removeEventListener("change", stopMotion);
  }, []);

  const navigate = (next = {}, origin = null) => {
    expansionOrigin.current = origin;
    setQuery(""); setKeyword(""); setPageNum(1);
    setPage("graph", { view: "catalog", ...next });
  };
  const up = () => navigate(!invalid && stage && direction ? { categoryId: category.id, directionId: direction.id } : !invalid && direction ? { categoryId: category.id } : {});
  const open = (item, event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const frame = canvas.current.getBoundingClientRect();
    const origin = { x: bounds.left + bounds.width / 2 - frame.left - frame.width / 2, y: bounds.top + bounds.height / 2 - frame.top - frame.height / 2, diameter: bounds.width };
    if (childKind === "category") navigate({ categoryId: item.id }, origin);
    else if (childKind === "direction") navigate({ categoryId: category.id, directionId: item.id }, origin);
    else if (childKind === "stage") navigate({ categoryId: category.id, directionId: direction.id, learningStage: item.id }, origin);
    else setPage("course", { courseId: item.id });
  };
  const baseNodes = stage ? courses : direction ? STAGES : category ? category.directions || [] : categories;
  const filtered = stage ? baseNodes : baseNodes.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const nodes = stage ? filtered : filtered.slice((pageNum - 1) * PAGE_SIZE, pageNum * PAGE_SIZE);
  const totalPages = stage ? meta.totalPages : Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const loading = categoryLoading || (stage && courseLoading);
  const error = categoryError || courseError;
  const total = stage ? meta.total : baseNodes.length;
  const diameter = width < 500 ? (stage ? 100 : 90) : stage ? 148 : 118;
  const centerDiameter = width < 500 ? 116 : 158;
  const height = nodes.length || loading ? width < 500 ? stage ? 600 : 540 : stage && width < 900 ? 600 : 500 : 290;
  const radiusX = Math.min(390, Math.max(0, width / 2 - diameter / 2 - 16));
  const radiusY = height / 2 - diameter / 2 - 18;
  const positions = nodes.map((item, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / Math.max(1, nodes.length);
    return { x: width / 2 + Math.cos(angle) * radiusX, y: height / 2 + Math.sin(angle) * radiusY };
  });
  const crumbs = [
    { label: "知度课程", options: {} },
    ...(category ? [{ label: category.name, options: { categoryId: category.id } }] : []),
    ...(direction ? [{ label: direction.name, options: { categoryId: category.id, directionId: direction.id } }] : []),
    ...(stage && direction ? [{ label: stage.name, options: { categoryId: category.id, directionId: direction.id, learningStage: stage.id } }] : [])
  ];
  const scopeKey = `${selection.categoryId || "root"}/${selection.directionId || ""}/${selection.learningStage || ""}`;
  const nodeKey = `${childKind}:${nodes.map(item => item.id).join(",")}`;

  // Center and branches have separate lifetimes: loading courses must not interrupt the selected node moving inward.
  useLayoutEffect(() => {
    const center = canvas.current?.querySelector(".public-course-center");
    const origin = expansionOrigin.current;
    expansionOrigin.current = null;
    if (!center || knowledgeMode || error || invalid) return;
    if (origin) center.focus({ preventScroll: true });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !center.animate) return;
    const scale = origin ? origin.diameter / center.getBoundingClientRect().width : 0.94;
    const animation = center.animate([
      { transform: `translate(-50%, -50%) translate(${origin?.x || 0}px, ${origin?.y || 0}px) scale(${scale})`, opacity: origin ? 1 : 0.45 },
      { transform: "translate(-50%, -50%) translate(0, 0) scale(1)", opacity: 1 }
    ], { duration: origin ? 420 : 240, easing: "cubic-bezier(.22,.8,.24,1)" });
    centerAnimation.current = animation;
    return () => { animation.cancel(); centerAnimation.current = null; };
  }, [scopeKey, knowledgeMode, !!error, !!invalid]);

  useLayoutEffect(() => {
    const frame = canvas.current;
    if (!frame || !width || loading || knowledgeMode || error || invalid || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !frame.animate) return;
    const branches = [...frame.querySelectorAll(".public-course-node")];
    const lines = [...frame.querySelectorAll("line")];
    const animations = [];
    branches.forEach((node, index) => {
      const offsetX = width / 2 - parseFloat(node.style.left);
      const offsetY = height / 2 - parseFloat(node.style.top);
      const timing = { duration: 560, delay: 120 + index * 28, easing: "cubic-bezier(.22,.8,.24,1)", fill: "backwards" };
      animations.push(node.animate([
        { transform: `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(.32)`, opacity: 0 },
        { transform: "translate(-50%, -50%) translate(0, 0) scale(1)", opacity: 1 }
      ], timing));
      if (lines[index]) animations.push(lines[index].animate([
        { strokeDasharray: "1", strokeDashoffset: "1", opacity: 0 },
        { strokeDasharray: "1", strokeDashoffset: "0", opacity: 1 }
      ], timing));
    });
    branchAnimations.current = animations;
    return () => { animations.forEach(animation => animation.cancel()); branchAnimations.current = []; };
  }, [scopeKey, nodeKey, width, height, !!loading, knowledgeMode, !!error, !!invalid]);

  return <>
    <Container className="public-course-graph">
      <header className="public-course-heading">
        <div className="graph-toolbar-title"><h1>{knowledgeMode ? "知识点关系图" : "公共课程图谱"}</h1><p>{knowledgeMode ? "查看知识关系与个人学习状态；按分类找课可返回课程目录。" : "从大类到方向，再按阶段找到课程。每次只展开下一层。"}</p></div>
        {knowledgeMode ? <button onClick={() => navigate()}>按分类找课程<ArrowRight size={16} /></button> : <button onClick={() => navigate({ mode: "knowledge" })}><GitBranch size={16} />查看知识点关系</button>}
      </header>
      {!knowledgeMode && <>
        <nav className="public-course-breadcrumb" aria-label="课程分类路径">{crumbs.map((item, index) => <span key={`${index}-${item.label}`}>
          {index > 0 && <ChevronRight size={14} aria-hidden="true" />}<button type="button" aria-current={index === crumbs.length - 1 ? "page" : undefined} onClick={() => navigate(item.options)}>{item.label}</button>
        </span>)}</nav>
        <section className="public-course-panel" aria-label="课程分类图谱" aria-busy={!!loading}>
          <div className="public-course-tools"><button type="button" disabled={!category && !invalid} onClick={up}><ArrowLeft size={15} />返回上一级</button><span role="status">{loading ? "正在读取目录…" : invalid ? "分类无法定位" : `${title} · ${stage ? total : filtered.length} ${childLabel === "课程" ? "门课程" : `个${childLabel}`}`}</span><label><Search size={16} /><input aria-label="搜索当前层级" placeholder={stage ? "搜索当前阶段课程" : "搜索当前层级"} value={query} onChange={event => { setQuery(event.target.value); setPageNum(1); }} /></label></div>
          {invalid ? <div className="public-course-empty" role="alert"><h2>当前分类不存在或已调整</h2><p>请使用上方“返回总分类”，重新选择学习方向。</p></div> : error ? <div className="public-course-empty" role="alert"><h2>目录暂时无法读取</h2><p>{error}</p><button onClick={() => setReload(value => value + 1)}>重新读取目录</button></div> : <div className="public-course-canvas" ref={canvas} style={{ height }}>
            {width > 0 && <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">{positions.map((point, index) => <line key={`${childKind}-${nodes[index].id}`} pathLength="1" x1={width / 2} y1={height / 2} x2={point.x} y2={point.y} />)}</svg>}
            <div className="public-course-center" tabIndex={-1} style={{ width: centerDiameter, height: centerDiameter }}><BookOpen size={22} aria-hidden="true" /><h2>{title}</h2><span>{stage ? direction?.name || "正在定位方向" : direction ? category.name : category ? "选择学习方向" : "选择一级大类"}</span></div>
            {width > 0 && !loading && nodes.map((item, index) => <button key={`${childKind}-${item.id}`} type="button" className={`public-course-node kind-${childKind}`} data-catalog-kind={childKind} aria-label={`${childKind === "course" ? "进入课程" : "打开"}：${item.name || item.title}`} title={item.name || item.title} style={{ left: positions[index].x, top: positions[index].y, width: diameter, height: diameter }} onClick={event => open(item, event)}><strong>{item.name || item.title}</strong><small>{childKind === "category" ? `${item.directions?.length || 0} 个学习方向` : childKind === "direction" ? "选择课程阶段" : childKind === "stage" ? item.detail : "点击进入课程"}</small></button>)}
            {loading && <p className="public-course-canvas-message" role="status">正在读取{stage ? "课程" : "分类"}…</p>}
            {!loading && !nodes.length && <p className="public-course-canvas-message">{query ? "没有匹配结果，试试其他关键词。" : stage ? "这个方向的当前阶段暂无已发布课程，可返回上一级选择其他阶段。" : "当前分类尚未配置下一层目录。"}</p>}
          </div>}
          {!invalid && !error && <footer className="public-course-footer"><span>{stage ? "点击课程，直接进入课程详情" : `点击外围节点，进入${childLabel}`}</span>{totalPages > 1 && <div><button disabled={loading || pageNum <= 1} onClick={() => setPageNum(value => value - 1)}>上一页</button><span>{pageNum}/{totalPages}</span><button disabled={loading || pageNum >= totalPages} onClick={() => setPageNum(value => value + 1)}>下一页</button></div>}</footer>}
        </section>
      </>}
    </Container>
    {knowledgeMode && children}
  </>;
}
