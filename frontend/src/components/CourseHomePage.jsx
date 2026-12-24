import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BarChart3, BookOpen, ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import CourseCard from "./CourseCard";
import CourseThemeShowcase from "./CourseThemeShowcase";
import { getCourses } from "../api/course";
import { getCourseLearningProgress, getLearningSummary, getResumeLearning } from "../api/learning";
import { LEARNING_STAGES } from "../utils/learningStages";
import { examSubjectLabel, isExamCategory } from "../utils/courseCategories";
import CourseCover from "./CourseCover";

function LearningStrip({ user, setPage }) {
  const [data, setData] = useState(null);
  const [resume, setResume] = useState(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setResume(null);
    getLearningSummary().then(summary => {
      if (active) setData(summary?.summary || {});
    }).catch(() => {});
    getResumeLearning().then(recent => {
      if (active && recent?.available && recent.courseId && recent.lessonId) setResume(recent);
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);
  const number = (key, fallback) => data ? Number(data[key] ?? data[fallback] ?? 0) : "—";
  return <section className="learning-strip" aria-label="学习概况">
    <div className="learning-strip-resume">
      <span>{resume ? resume.courseTitle || "上次学习的课时" : "个人学习记录"}</span>
      {resume?.lessonTitle && <strong>{resume.lessonTitle}</strong>}
      <button className={resume ? "primary-btn resume-lesson-button" : undefined} onClick={() => resume ? setPage("learn", { courseId: resume.courseId, lessonId: resume.lessonId }) : setPage("learning")}>
        {resume ? "接着上次学" : "查看我的学习"}<ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
    <dl>
      <div><dt>已学课程</dt><dd>{number("learnedResourceCount", "learnedresourcecount")}</dd></div>
      <div><dt>已完成</dt><dd>{number("completedResourceCount", "completedresourcecount")}</dd></div>
      <div><dt>课程收藏</dt><dd>{number("favoriteCount", "favoritecount")}</dd></div>
    </dl>
    <button className="learning-strip-analysis" onClick={() => setPage("report")}><BarChart3 size={20} /><span><strong>完整学情报告</strong></span><ArrowRight size={16} /></button>
  </section>;
}

export default function CourseHomePage({ user, resources = [], setResources, resourceMeta, setResourceMeta, platformCategories = [], preferences = [], setPage, setSelectedSubject }) {
  const initial = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(() => initial.get("subject") || "");
  const [selection, setSelection] = useState(() => ({ keyword: initial.get("subject") || "", categoryId: "", directionId: "", track: "", learningStage: initial.get("stage") || "" }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recommended, setRecommended] = useState([]);
  const [recommendationTab, setRecommendationTab] = useState("popular");
  const mounted = useRef(true);
  const requestId = useRef(0);
  const selectionRef = useRef(selection);
  const lastPage = useRef(1);
  const categoryRef = useRef(null);
  const load = async (next = selectionRef.current, page = 1) => {
    const chosenCategory = platformCategories.find(item => String(item.id) === String(next.categoryId));
    if (isExamCategory(chosenCategory)) next = { ...next, learningStage: "" };
    const id = ++requestId.current;
    selectionRef.current = next;
    lastPage.current = page;
    setSelection(next);
    setLoading(true);
    setError("");
    try {
      const result = await getCourses({ ...next, pageNum: page, pageSize: 12 });
      if (mounted.current && !next.keyword && !next.categoryId && !next.directionId && !next.learningStage && !next.track && page === 1) setRecommended(result.list || []);
      if (id !== requestId.current) return;
      setResources(result.list || []);
      setResourceMeta({ page: result.pageNum || page, size: result.pageSize || 12, total: result.total || 0, totalPages: result.totalPages || 1 });
    } catch (cause) {
      if (id === requestId.current) setError(cause.message || "课程暂时无法加载，请重试。");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };
  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; requestId.current++; };
  }, []);
  useEffect(() => {
    if (query.trim() === selectionRef.current.keyword) return;
    const timer = setTimeout(() => load({ ...selectionRef.current, keyword: query.trim() }), 400);
    return () => clearTimeout(timer);
  }, [query]);
  const courses = useMemo(() => [...new Map(resources.map(item => [String(item.id), item])).values()], [resources]);
  const category = platformCategories.find(item => String(item.id) === String(selection.categoryId));
  const examCategory = isExamCategory(category);

  const categories = [{ id: "", name: "全部课程" }, ...platformCategories];
  const selectCategory = (id) => {
    setQuery("");
    load({ ...selectionRef.current, keyword: "", categoryId: id, directionId: "", track: "" });
  };
  const categoryKeyboard = (event, index) => {
    const next = event.key === "ArrowRight" ? (index + 1) % categories.length : event.key === "ArrowLeft" ? (index - 1 + categories.length) % categories.length : event.key === "Home" ? 0 : event.key === "End" ? categories.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    selectCategory(categories[next].id);
    categoryRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };
  const openGraph = (subject) => { setSelectedSubject(subject); setPage("graph", { view: "catalog", mode: "knowledge" }); };
  const openCourseGraph = (course) => setPage("graph", { view: "path", courseId: course.id });
  const resumeCourse = async (course, options) => {
    const progress = await getCourseLearningProgress(course.id, options);
    if (options.signal.aborted) return;
    setPage(progress?.lastLessonId ? "learn" : "course", {
      courseId: course.id,
      ...(progress?.lastLessonId ? { lessonId: progress.lastLessonId } : {})
    });
  };
  const interests = new Set([...preferences, ...recommended.filter(course => course.favorited || Number(course.progress) > 0).map(course => course.subject)]);
  const recommendationCourses = [...recommended].sort((a, b) => recommendationTab === "popular" ? Number(b.learnerCount || 0) - Number(a.learnerCount || 0) : recommendationTab === "interest" && interests.size ? Number(interests.has(b.subject)) - Number(interests.has(a.subject)) : Number(b.learningStage === "foundation") - Number(a.learningStage === "foundation")).slice(0, 4);
  return <main className="content course-home">
    <div className="course-home-about">
      <CourseThemeShowcase
        onOpenGraph={() => openGraph(category?.name || "软件工程")}
        onOpenPlanning={() => setPage("planning", { mode: "home" })}
        onOpenReport={() => setPage("report")}
        onOpenChat={() => setPage("chat")}
      />
    </div>
    <header className="course-home-heading">
      <h1>课程中心</h1>
      <div className="course-home-tracks" role="group" aria-label="开发方向分类">{[{ id: "", label: "全部开发方向" }, { id: "frontend", label: "前端开发" }, { id: "backend", label: "后端开发" }, { id: "mobile", label: "移动开发" }].map(track => <button key={track.id} type="button" aria-pressed={selection.track === track.id} onClick={() => load({ ...selectionRef.current, track: track.id, categoryId: "", directionId: "" })}>{track.label}</button>)}</div>
      <form className="course-home-search" onSubmit={event => { event.preventDefault(); load({ ...selectionRef.current, keyword: query.trim() }); }}>
        <Search size={18} /><input aria-label="搜索课程或知识点" placeholder="搜索课程、方向或知识点" value={query} onChange={event => setQuery(event.target.value)} /><button type="submit" aria-label="搜索课程"><ArrowRight size={18} /></button>
      </form>
    </header>
    <LearningStrip user={user} setPage={setPage} />
    <section className="home-recommendations" aria-label="推荐课程">
      <header><h2>推荐课程</h2><div role="group" aria-label="课程推荐方式">{[["popular","热门课程"],["featured","精选课程"],["interest","兴趣推荐"]].map(([id,label]) => <button key={id} aria-pressed={recommendationTab === id} onClick={() => setRecommendationTab(id)}>{label}</button>)}</div><span>{recommendationTab === "popular" ? "按在学人数排序" : recommendationTab === "featured" ? "从基础开始，循序学习" : interests.size ? "结合已学与收藏方向推荐" : "先从基础课程开始，学习后发现更多兴趣"}</span></header>
      {recommendationCourses.length ? <div className="home-recommendation-grid">{recommendationCourses.map(course => <article key={course.id}><button type="button" className="recommendation-cover" data-button-style="tile" onClick={() => setPage("course", { courseId: course.id })} aria-label={`推荐课程：${course.title}`}><CourseCover item={course} /></button><button type="button" onClick={() => setPage("course", { courseId: course.id })}><h3>{course.title.replace(/【功能演示】\s*/g, "")}</h3></button><span>{course.directionName || course.subject} · {course.lessonCount ?? "—"} 课时</span></article>)}</div> : <p role="status">{loading ? "正在读取推荐课程…" : "暂无可推荐课程，可在课程中心继续查找。"}</p>}
    </section>
    <section className="course-catalog" id="featured-courses" aria-label="课程目录" tabIndex={-1}>
      <div className="course-category-tabs" role="tablist" aria-label="课程学科分类" ref={categoryRef}>
        {categories.map((item, index) => <button type="button" role="tab" key={item.id} id={`course-category-${item.id || "all"}`} aria-selected={String(selection.categoryId) === String(item.id)} aria-controls="course-catalog-results" tabIndex={String(selection.categoryId) === String(item.id) ? 0 : -1} onKeyDown={event => categoryKeyboard(event, index)} onClick={() => selectCategory(item.id)}>{item.name}</button>)}
      </div>
      <div className="course-catalog-toolbar">
        {examCategory ? <div className="course-stage-filters" role="group" aria-label="考研课程科目">
          {[{ id: "", name: "全部科目" }, ...(category.directions || [])].map(subject => <button key={subject.id} aria-pressed={String(selection.directionId) === String(subject.id)} onClick={() => load({ ...selectionRef.current, directionId: subject.id, learningStage: "" })}>{examSubjectLabel(subject.name)}</button>)}
        </div> : <div className="course-stage-filters" role="group" aria-label="课程学习阶段">
          {[{ code: "", label: "全部阶段" }, ...LEARNING_STAGES].map(stage => <button key={stage.code} aria-pressed={selection.learningStage === stage.code} onClick={() => load({ ...selectionRef.current, learningStage: stage.code })}>{stage.label}</button>)}
        </div>}
        <div className="course-catalog-secondary">
          {!examCategory && category?.directions?.length > 0 && <label className="course-direction-select"><SlidersHorizontal size={14} /><select aria-label="课程学习方向" value={selection.directionId} onChange={event => load({ ...selectionRef.current, directionId: event.target.value })}><option value="">全部方向</option>{category.directions.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown size={13} /></label>}
          <span className="course-result-count" role="status">{loading ? "正在更新课程…" : `${resourceMeta?.total ?? courses.length} 门课程`}</span>
        </div>
      </div>
      {error && <div className="inline-error-state" role="alert"><span>{error}</span><button disabled={loading} onClick={() => load(selectionRef.current, lastPage.current)}>重新加载</button></div>}
      <div id="course-catalog-results" role="tabpanel" aria-labelledby={`course-category-${selection.categoryId || "all"}`} aria-busy={loading}>
        <div className="course-recommendation-heading"><h2>{selection.keyword ? "课程搜索结果" : "课程目录"}</h2></div>
        {loading && !courses.length ? <div className="course-grid-loading"><span role="status">正在读取课程目录…</span><div aria-hidden="true">{[1, 2, 3, 4].map(id => <i key={id} />)}</div></div> : <section className={`resource-grid studio-course-grid${loading ? " is-updating" : ""}`} aria-label="课程列表">
          {courses.map(item => <CourseCard item={item} key={item.id} onUpdate={(id, patch) => setResources(current => current.map(row => row.id === id ? { ...row, ...patch } : row))} onOpenCourse={course => setPage("course", { courseId: course.id })} onResume={user?.role === "student" ? resumeCourse : undefined} onOpenGraph={openCourseGraph} />)}
          {!courses.length && !loading && !error && <div className="course-no-results"><BookOpen size={26} /><h2>这个分类暂时没有匹配课程</h2><p>{examCategory ? "试试其他科目，或清除搜索条件。" : "试试其他阶段，或清除搜索条件。"}</p><button onClick={() => { setQuery(""); load({ keyword: "", categoryId: "", directionId: "", learningStage: "", track: "" }); }}>查看全部课程</button></div>}
        </section>}
      </div>
      {(resourceMeta?.totalPages || 1) > 1 && <div className="pager-row"><button disabled={loading || resourceMeta.page <= 1} onClick={() => load(selectionRef.current, resourceMeta.page - 1)}>上一页</button><span>{resourceMeta.page} / {resourceMeta.totalPages}</span><button disabled={loading || resourceMeta.page >= resourceMeta.totalPages} onClick={() => load(selectionRef.current, resourceMeta.page + 1)}>下一页</button></div>}
    </section>
    <footer className="course-home-footer"><button onClick={() => setPage("chat")}>向学习助手提问<ArrowRight size={14} /></button></footer>
  </main>;
}
