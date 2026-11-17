import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, FileText, GitBranch, PlayCircle, Search } from "lucide-react";
import { stageLabel } from "../utils/learningStages";
import "../curriculum-path.css";

export const KNOWLEDGE_STATES = { not_started: "未开始", learning: "学习中", learned: "已学完 · 待验证", review: "待巩固", mastered: "自测达标" };
const includes = (values, id) => (values || []).some(value => String(value) === String(id));
const quizLabel = lesson => lesson.quizScore == null ? "未自测" : lesson.quizScope === "course" ? `整课关联题 ${lesson.quizQuestionCount} 道 · ${lesson.quizScore} 分` : `自测 ${lesson.quizScore} 分`;

export default function CurriculumPathWorkspace({ data, path, selection = {}, setPage, compact = false }) {
  const focus = data.courses.find(course => String(course.courseId) === String(data.focusCourseId));
  const [activeId, setActiveId] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pageIndex, setPageIndex] = useState(0);
  const [width, setWidth] = useState(700);
  const canvas = useRef(null);
  const networkRef = useRef(null);
  const detailRef = useRef(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const marker = useId().replaceAll(":", "");
  const topics = useMemo(() => {
    const selected = new Set(data.topics.filter(topic => includes(topic.courseIds, focus?.courseId)).map(topic => topic.id));
    let changed;
    do {
      changed = false;
      for (const edge of data.relations) if (selected.has(edge.target) && !selected.has(edge.source)) { selected.add(edge.source); changed = true; }
    } while (changed);
    return data.topics.filter(topic => selected.has(topic.id));
  }, [data, focus?.courseId]);
  const lessons = useMemo(() => new Map(data.courses.flatMap(course => (course.lessons || []).map(lesson => [String(lesson.lessonId), { ...lesson, courseTitle: course.title }]))), [data]);
  const filtered = topics.filter(topic => (!query || topic.title.toLowerCase().includes(query.trim().toLowerCase())) && (filter === "all" || (filter === "review" ? topic.state === "review" : topic.progressPercent < 100)));
  const columns = width < 300 ? 1 : width < 650 ? 2 : 3;
  const pageSize = columns === 3 ? 12 : 6;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const active = topics.find(topic => topic.id === activeId) || topics[0];
  const height = visible.length ? 130 + Math.ceil(visible.length / columns) * 112 : 210;
  const nodeWidth = Math.min(240, (width - (columns + 1) * 18) / columns);
  const placed = new Map(visible.map((topic, index) => [topic.id, { x: (index % columns + .5) * width / columns, y: 142 + Math.floor(index / columns) * 112 }]));
  const selectTopic = id => {
    if (!topics.some(topic => topic.id === id)) {
      const other = data.topics.find(topic => topic.id === id);
      if (other?.courseIds?.length) setPage("graph", { view: "path", pathId: selection.pathId, courseId: other.courseIds[0], topicId: id });
      return;
    }
    setActiveId(id);
    setQuery("");
    setFilter("all");
    const index = topics.findIndex(topic => topic.id === id);
    if (index >= 0) setPageIndex(Math.floor(index / pageSize));
  };
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === element) setWidth(entry.contentRect.width);
        else setPanelHeight(Math.ceil(entry.target.getBoundingClientRect().height));
      }
    });
    observer.observe(element);
    if (networkRef.current) observer.observe(networkRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const lesson = lessons.get(String(selection.lessonId));
    const preferred = [selection.topicId, ...(lesson?.topicIds || []), data.recommendation?.topicId];
    const id = preferred.find(key => topics.some(topic => topic.id === key)) || topics[0]?.id;
    setActiveId(id);
    setQuery("");
    setFilter("all");
    setPageIndex(Math.max(0, Math.floor(topics.findIndex(topic => topic.id === id) / pageSize)));
  }, [data.focusCourseId, selection.topicId, selection.lessonId]);
  useEffect(() => {
    if (query || filter !== "all") return;
    const index = topics.findIndex(topic => topic.id === activeId);
    if (index >= 0) setPageIndex(Math.floor(index / pageSize));
  }, [pageSize]);
  useEffect(() => { if (detailRef.current) detailRef.current.scrollTop = 0; }, [active?.id]);
  const openLesson = (lesson, practice = false) => setPage("learn", { courseId: lesson.courseId, lessonId: lesson.lessonId, ...(practice ? { section: "lesson-practice" } : {}) });
  const switchCourse = id => setPage("graph", { view: "path", ...(selection.pathId ? { pathId: selection.pathId } : {}), courseId: Number(id) });
  const recommendation = data.recommendation || {};
  const prerequisites = data.relations.filter(edge => edge.target === active?.id);
  const followups = data.relations.filter(edge => edge.source === active?.id);
  const linkedLessons = (active?.lessonIds || []).map(id => lessons.get(String(id))).filter(Boolean).sort((a, b) => Number(b.courseId === focus?.courseId) - Number(a.courseId === focus?.courseId));

  return <div className={`curriculum-workspace${compact ? " is-embedded" : ""}`} style={panelHeight ? { "--curriculum-panel-height": `${panelHeight}px` } : undefined}>
    {!compact && <section className="curriculum-overview" aria-label="课程知识路径概况">
      <dl><div><dt>已关联课程</dt><dd>{data.courses.length}</dd></div><div><dt>知识点</dt><dd>{data.topics.length}</dd></div><div><dt>先修关系</dt><dd>{data.relations.length}</dd></div>{focus && <div><dt>当前课时完成</dt><dd>{focus.completedLessons}<small>/{focus.totalLessons}</small></dd></div>}</dl>
      <label>定位课程<select aria-label="定位课程知识图谱" value={focus?.courseId || ""} onChange={event => switchCourse(event.target.value)}><option value="" disabled>选择一门课程开始</option>{data.availableCourses.map(course => <option key={course.courseId} value={course.courseId}>{course.title}</option>)}</select></label>
    </section>}
    {!focus && <section className="curriculum-empty"><GitBranch size={28} /><h3>从一门真实课程开始连接知识</h3><p>选择上方课程后，就能查看知识点、可学课时与先修关系；学习计划可随时在“调整学习目标”中生成。</p></section>}
    {focus && <>
      {!compact && data.courses.length > 1 && <div className="curriculum-courses" aria-label="路径关联课程">{data.courses.map(course => <button key={course.courseId} className={`curriculum-course${course.courseId === focus.courseId ? " is-current" : ""}`} aria-pressed={course.courseId === focus.courseId} onClick={() => switchCourse(course.courseId)}><span>{stageLabel(course.learningStage)} · {course.inPlan ? "路径课程" : "知识关联课程"}</span><strong>{course.title}</strong><small>{course.completedLessons}/{course.totalLessons} 课时完成 · {course.progressPercent}%</small><progress value={course.progressPercent} max="100" aria-label={`${course.title}学习进度`} /></button>)}</div>}
      {recommendation.lessonId && <section className="curriculum-recommendation" aria-label="图谱学习建议"><GitBranch size={20} /><div><span>下一步，沿着知识关系学</span><h3>{recommendation.title}</h3><p>{recommendation.reason}</p></div><button onClick={() => openLesson(recommendation, recommendation.kind === "practice")}>{recommendation.kind === "practice" ? "进入课时自测" : "学习这节课"}<ArrowRight size={16} /></button></section>}
      <div className="curriculum-layout">
        <section className="curriculum-network" aria-label="课程知识网络" ref={networkRef}>
          <header><div><h3>课程与知识的连接</h3><p>点击知识点，查看对应课时与前后知识关系</p></div><button className="curriculum-course-link" onClick={() => setPage("course", { courseId: focus.courseId })}>课程详情<ArrowRight size={14} /></button></header>
          <div className="curriculum-tools"><label><Search size={15} /><input aria-label="搜索路径知识点" placeholder="搜索这门课的知识点" value={query} onChange={event => { setQuery(event.target.value); setPageIndex(0); }} /></label><select aria-label="知识学习状态" value={filter} onChange={event => { setFilter(event.target.value); setPageIndex(0); }}><option value="all">全部知识点</option><option value="unfinished">尚未学完</option><option value="review">需要巩固</option></select></div>
          <div className="curriculum-canvas" ref={canvas} style={{ height }}>
            <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="var(--color-complement-ink)" /></marker></defs>
              {visible.filter(topic => includes(topic.courseIds, focus.courseId)).map(topic => { const p = placed.get(topic.id); return <path key={`covers-${topic.id}`} d={`M${width / 2},68 C${width / 2},100 ${p.x},96 ${p.x},${p.y - 41}`} className="curriculum-coverage-edge" />; })}
              {data.relations.map(edge => {
                const from = placed.get(edge.source), to = placed.get(edge.target);
                if (!from || !to) return null;
                const sameRow = from.y === to.y;
                const d = sameRow ? `M${from.x},${from.y - 41} C${from.x},${from.y - 86} ${to.x},${to.y - 86} ${to.x},${to.y - 44}` : `M${from.x},${from.y + 41} C${from.x},${from.y + 58} ${to.x},${to.y - 58} ${to.x},${to.y - 44}`;
                return <path key={`${edge.source}-${edge.target}`} d={d} className={`curriculum-prerequisite-edge${edge.source === active?.id || edge.target === active?.id ? " is-selected" : ""}`} markerEnd={`url(#${marker})`} />;
              })}
            </svg>
            <button className="curriculum-root" style={{ left: width / 2 }} onClick={() => setPage("course", { courseId: focus.courseId })}><BookOpen size={16} /><strong>{focus.title}</strong><small>课程覆盖</small></button>
            {visible.map(topic => { const p = placed.get(topic.id); return <button key={topic.id} className={`curriculum-topic state-${topic.state}${active?.id === topic.id ? " is-active" : ""}`} style={{ left: p.x, top: p.y, width: nodeWidth }} aria-pressed={active?.id === topic.id} aria-label={`${topic.title}，${KNOWLEDGE_STATES[topic.state]}，学习进度${topic.progressPercent}%`} onClick={() => setActiveId(topic.id)}><strong title={topic.title}>{topic.title}</strong><span>{KNOWLEDGE_STATES[topic.state]}<b>{topic.progressPercent}%</b></span><progress value={topic.progressPercent} max="100" aria-label={`${topic.title}学习进度`} /></button>; })}
            {!visible.length && <p className="curriculum-no-topics">{topics.length ? "没有符合条件的知识点，可调整搜索或状态筛选。" : "本课程尚未配置可用的知识关联。"}</p>}
          </div>
          <footer className="curriculum-network-footer"><div className="curriculum-edge-legend"><span><i />课程覆盖</span><span><i />知识先修 →</span></div><div><button aria-label="上一页知识点" disabled={currentPage === 0} onClick={() => setPageIndex(currentPage - 1)}><ChevronLeft size={15} /></button><span>{currentPage + 1}/{pageCount} · {filtered.length} 个知识点</span><button aria-label="下一页知识点" disabled={currentPage >= pageCount - 1} onClick={() => setPageIndex(currentPage + 1)}><ChevronRight size={15} /></button></div></footer>
        </section>
        <aside className="curriculum-topic-detail" ref={detailRef} aria-label="知识点与课程课时详情" aria-live="polite">
          {active ? <><span className="curriculum-detail-caption">{active.directionName} · {stageLabel(active.learningStage)}</span><h3>{active.title}</h3><span className={`curriculum-state state-${active.state}`}>{KNOWLEDGE_STATES[active.state]}</span><dl className="curriculum-evidence"><div><dt>学习覆盖</dt><dd>{active.progressPercent}%</dd></div><div><dt>最近关联测验最低分</dt><dd>{active.quizScore == null ? "暂无自测" : `${active.quizScore} 分`}</dd></div></dl><p className="curriculum-progress-note">学习完成与自测达标分别记录；相同知识可通过关联课程学习。</p>
            <section className="curriculum-relation-list"><h4>先修知识 <span>{prerequisites.length}</span></h4>{prerequisites.length ? prerequisites.map(edge => { const topic = data.topics.find(item => item.id === edge.source); return topic && <button key={edge.source} onClick={() => selectTopic(topic.id)}><span>{topic.title}</span><small>{KNOWLEDGE_STATES[topic.state]}</small></button>; }) : <p>暂无已配置的先修关系。</p>}
              {followups.length > 0 && <><h4>接下来连接</h4>{followups.map(edge => { const topic = data.topics.find(item => item.id === edge.target); return topic && <button key={edge.target} onClick={() => selectTopic(topic.id)}><span>{topic.title}</span><ArrowRight size={13} /></button>; })}</>}
            </section>
            <section className="curriculum-lesson-list"><h4>对应课程课时 <span>{linkedLessons.length}</span></h4>{linkedLessons.length ? linkedLessons.map(lesson => <button key={lesson.lessonId} className={String(selection.lessonId) === String(lesson.lessonId) ? "is-located" : ""} onClick={() => openLesson(lesson)}>{lesson.completed ? <CheckCircle2 size={17} /> : lesson.lessonType === "video" ? <PlayCircle size={17} /> : <FileText size={17} />}<span><small>{lesson.courseTitle} / {lesson.chapterTitle}</small><strong>{lesson.title}</strong><small>{lesson.lessonType === "video" ? "视频" : "图文/资料"} · {lesson.progressPercent}% · {quizLabel(lesson)}</small></span><ArrowRight size={14} /></button>) : <p>此先修知识尚未关联可学课时，可向教师申请补充资源。</p>}</section>
          </> : <p>选择一个知识点，查看课程与学习记录。</p>}
        </aside>
      </div>
    </>}
    {!compact && <details className="curriculum-provenance"><summary>路径依据与关联说明</summary><p>课程与知识的连接来自已发布课时及教师配置的知识映射。实线箭头使用维护的先修关系，课程目录顺序不视为先修关系。</p><p>{data.graphAvailable ? `图服务可用，本次 ${data.graphRelationCount} 条关系经 Neo4j 课程覆盖关系查询核对。` : "图服务暂不可用，当前使用已维护的课程知识映射与先修关系。"}学习数据更新于 {new Date(data.updatedAt).toLocaleString("zh-CN")}。</p>{path?.available && <><h4>已采用的学习计划</h4><p>{path.summary}</p><ol>{(path.nodes || []).map(node => <li key={node.id}><strong>{node.title}</strong>：{node.goal || node.completionCriteria}{node.courseId && <button onClick={() => setPage("course", { courseId: node.courseId })}>查看课程</button>}</li>)}</ol></>}{(data.unmappedSteps || []).map((step, index) => <p key={index}>{step.title}：{step.reason}，可通过上方课程选择器定位实际课程。</p>)}</details>}
  </div>;
}
