import { GraphViewToggle } from "./GraphNodeList";
import CurriculumHierarchyList from "./CurriculumHierarchyList";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, Circle, CircleDashed, ClipboardCheck, RotateCcw, ChevronLeft, ChevronRight, GitBranch, Pause, Play, Search } from "lucide-react";
import { stageLabel } from "../utils/learningStages";
import { cleanLearningTitle } from "../utils/learningRoute";
import CurriculumCourseList from "./CurriculumCourseList";
import { curriculumCoveragePath, curriculumPageSize, curriculumPrerequisitePath, layoutCurriculumGraph } from "../utils/curriculumGraph";
import { graphEdgePath } from "../utils/stageGraph";
import useGraphMotion from "../utils/useGraphMotion";
import CurriculumCoursePicker from "./CurriculumCoursePicker";
import "../curriculum-path.css";

export const KNOWLEDGE_STATES = { not_started: "未开始", learning: "学习中", learned: "已学完 · 待测验", review: "待巩固", mastered: "已完成 · 自测达标" };
const includes = (values, id) => (values || []).some(value => String(value) === String(id));
const quizLabel = lesson => lesson.quizScore == null ? "未自测" : "已自测";
const NODE_STATE_LABELS = { ...KNOWLEDGE_STATES, learned: "待测验", mastered: "已完成" };
function KnowledgeStateMark({ state }) {
  const Icon = ({not_started: Circle, learning: CircleDashed, learned: ClipboardCheck, review: RotateCcw, mastered: CheckCircle2})[state] || Circle;
  return <span className="curriculum-status-marker" aria-hidden="true"><Icon size={14} /></span>;
}
const nodeStyle = ({ x, y, radius }) => ({ left: x, top: y, width: radius * 2, height: radius * 2 });
const orderedCourseCards = data => {
  const ranks = new Map((data.availableCourses || []).map((course, index) => [String(course.courseId), index]));
  return [...data.courses].sort((a, b) => (ranks.get(String(a.courseId)) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(String(b.courseId)) ?? Number.MAX_SAFE_INTEGER));
};
export default function CurriculumPathWorkspace({ data, path, selection = {}, setPage, compact = false }) {
  const [presentation, setPresentation] = useState("graph");
  const focus = data.courses.find(course => String(course.courseId) === String(data.focusCourseId));
  const hasFocus = Boolean(focus);
  const selectedCourseId = data.courses.some(course => String(course.courseId) === String(selection.courseId)) ? selection.courseId : focus?.courseId;
  const [courseCards, setCourseCards] = useState(() => orderedCourseCards(data));
  const [activeId, setActiveId] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [relatedTo, setRelatedTo] = useState(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [width, setWidth] = useState(700);
  const [motionPaused, setMotionPaused] = useState(false);
  const canvas = useRef(null);
  const draggingRef = useRef(null);
  const networkRef = useRef(null);
  const detailRef = useRef(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const marker = useId().replaceAll(":", "");
  useEffect(() => {
    setCourseCards(previous => {
      // A different focus can reveal extra related courses. Keep the current navigation row
      // intact when its cards are clicked; only a course outside that row starts a new group.
      if (!previous.some(course => String(course.courseId) === String(data.focusCourseId))) return orderedCourseCards(data);
      const latest = new Map(data.courses.map(course => [String(course.courseId), course]));
      const available = new Set(data.availableCourses.map(course => String(course.courseId)));
      return previous.filter(course => available.has(String(course.courseId))).map(course => latest.get(String(course.courseId)) || course);
    });
  }, [data]);
  const topics = useMemo(() => {
    const selected = new Set(data.topics.filter(topic => includes(topic.courseIds, focus?.courseId)).map(topic => topic.id));
    if (relatedTo) for (const edge of data.relations) if (edge.source === relatedTo || edge.target === relatedTo) { selected.add(edge.source); selected.add(edge.target); }
    let changed;
    do {
      changed = false;
      for (const edge of data.relations) if (selected.has(edge.target) && !selected.has(edge.source)) { selected.add(edge.source); changed = true; }
    } while (changed);
    return data.topics.filter(topic => selected.has(topic.id));
  }, [data, focus?.courseId, relatedTo]);
  const lessons = useMemo(() => new Map(data.courses.flatMap(course => (course.lessons || []).map(lesson => [String(lesson.lessonId), { ...lesson, courseTitle: course.title }]))), [data]);
  // 分页时按先修层级和课时顺序呈现知识点。
  const depth = useMemo(() => {
    const map = new Map(topics.map(topic => [topic.id, 0]));
    const edges = data.relations.filter(edge => map.has(edge.source) && map.has(edge.target));
    for (let round = 0; round < topics.length; round += 1) {
      let moved = false;
      for (const edge of edges) {
        const next = map.get(edge.source) + 1;
        if (next > map.get(edge.target) && next < topics.length) { map.set(edge.target, next); moved = true; }
      }
      if (!moved) break;
    }
    return map;
  }, [topics, data.relations]);
  const ordered = useMemo(() => {
    const index = new Map(topics.map((topic, position) => [topic.id, position]));
    const order = new Map((focus?.lessons || []).map((lesson, position) => [String(lesson.lessonId), position]));
    // 同层用课时顺序兜底：目录顺序不当作先修，只用于让同章概念靠在一起。
    const sequence = new Map(topics.map(topic => {
      const positions = (topic.lessonIds || []).map(id => order.get(String(id))).filter(position => position != null);
      return [topic.id, positions.length ? Math.min(...positions) : Number.MAX_SAFE_INTEGER];
    }));
    return [...topics].sort((a, b) => (depth.get(a.id) - depth.get(b.id)) || (sequence.get(a.id) - sequence.get(b.id)) || (index.get(a.id) - index.get(b.id)));
  }, [topics, depth, focus]);
  const relatedIds = relatedTo ? new Set([relatedTo, ...data.relations.filter(edge => edge.source === relatedTo || edge.target === relatedTo).flatMap(edge => [edge.source, edge.target])]) : null;
  const filtered = ordered.filter(topic => (!relatedIds || relatedIds.has(topic.id)) && (!query || topic.title.toLowerCase().includes(query.trim().toLowerCase())) && (filter === "all" || (filter === "review" ? topic.state === "review" : topic.progressPercent < 100)));
  const pageSize = curriculumPageSize(width);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const visibleIdSet = new Set(visible.map(topic => topic.id));
  const active = visible.find(topic => topic.id === activeId) ||
    visible.find(topic => topic.id === data.recommendation?.topicId) ||
    visible[0] || ordered.find(topic => topic.id === activeId) || ordered[0];
  const visiblePrerequisites = data.relations.filter(edge => edge.source !== edge.target && visibleIdSet.has(edge.source) && visibleIdSet.has(edge.target));
  const graph = layoutCurriculumGraph(width, visible, visiblePrerequisites);
  const hubId = `course:${focus?.courseId}`;
  const graphNodes = Object.fromEntries(graph.nodes);
  const motionScope = JSON.stringify([hubId, ...visible.map(topic => topic.id)]);
  useGraphMotion(
    canvas,
    motionScope,
    focus?.courseId,
    !hasFocus,
    draggingRef,
    motionPaused || presentation === "list",
    (from, to, aspect, edge) => {
      if (edge.dataset.graphRelation === "prerequisite") {
        return curriculumPrerequisitePath(
          { ...graphNodes[edge.dataset.graphSource], ...from },
          { ...graphNodes[edge.dataset.graphTarget], ...to },
          graph
        );
      }
      return graphEdgePath(from, to, aspect);
    }
  );
  const selectTopic = id => {
    setRelatedTo(null);
    if (!topics.some(topic => topic.id === id)) {
      const other = data.topics.find(topic => topic.id === id);
      if (other?.courseIds?.length) setPage("graph", { view: "path", pathId: selection.pathId, courseId: other.courseIds[0], topicId: id });
      return;
    }
    setActiveId(id);
    setQuery("");
    setFilter("all");
    const index = ordered.findIndex(topic => topic.id === id);
    if (index >= 0) setPageIndex(Math.floor(index / pageSize));
  };
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === element && entry.contentRect.width > 0) setWidth(entry.contentRect.width);
        else setPanelHeight(Math.ceil(entry.target.getBoundingClientRect().height));
      }
    });
    observer.observe(element);
    if (networkRef.current) observer.observe(networkRef.current);
    return () => observer.disconnect();
  }, [hasFocus]);
  useEffect(() => {
    const lesson = lessons.get(String(selection.lessonId));
    const preferred = [selection.topicId, ...(lesson?.topicIds || [])];
    const id = preferred.find(key => topics.some(topic => topic.id === key));
    setActiveId(id ?? null);
    setRelatedTo(null);
    setQuery("");
    setFilter("all");
    setPageIndex(Math.max(0, Math.floor(ordered.findIndex(topic => topic.id === id) / pageSize)));
  }, [data.focusCourseId, selection.topicId, selection.lessonId]);
  useEffect(() => {
    if (query || filter !== "all") return;
    const index = ordered.findIndex(topic => topic.id === activeId);
    if (index >= 0) setPageIndex(Math.floor(index / pageSize));
  }, [pageSize]);
  useEffect(() => { if (detailRef.current) detailRef.current.scrollTop = 0; }, [active?.id]);
  const openLesson = (lesson, practice = false) => setPage("learn", { courseId: lesson.courseId, lessonId: lesson.lessonId, ...(practice ? { section: "lesson-practice" } : {}) });
  const switchCourse = id => setPage("graph", { view: "path", ...(selection.pathId ? { pathId: selection.pathId } : {}), courseId: Number(id), preserveScroll: true });
  const recommendation = data.recommendation || {};
  const prerequisites = data.relations.filter(edge => edge.target === active?.id);
  const followups = data.relations.filter(edge => edge.source === active?.id);
  const linkedLessons = (active?.lessonIds || []).map(id => lessons.get(String(id))).filter(Boolean).sort((a, b) => Number(b.courseId === focus?.courseId) - Number(a.courseId === focus?.courseId));
  const topicIdSet = new Set(topics.map(topic => topic.id));
  // 分页会把部分先修关系切到别的页，显式告知用户，避免误以为关系缺失。
  const hiddenRelations = data.relations.filter(edge => topicIdSet.has(edge.source) && topicIdSet.has(edge.target) && visibleIdSet.has(edge.source) !== visibleIdSet.has(edge.target)).length;
  const knownRelations = data.relations.filter(edge => topicIdSet.has(edge.source) && topicIdSet.has(edge.target)).length;
  const covered = visible.filter(topic => includes(topic.courseIds, focus?.courseId));
  const plannedIds = (data.path?.available ? data.path.nodes || [] : []).map(node => node.courseId);
  const pickerCourses = data.availableCourses.filter(course =>
    String(course.courseId) === String(focus?.courseId) || includes(plannedIds, course.courseId)
  );

  return <div className={`curriculum-workspace${compact ? " is-embedded" : ""}${presentation === "list" ? " is-list-view" : ""}`} style={panelHeight ? { "--curriculum-panel-height": `${panelHeight}px` } : undefined}>
    {!compact && <section className="curriculum-overview" aria-label="课程知识路径概况">
      <dl><div><dt>已关联课程</dt><dd>{courseCards.length}</dd></div><div><dt>知识点</dt><dd>{data.topics.length}</dd></div><div><dt>先修关系</dt><dd>{data.relations.length}</dd></div>{focus && <div><dt>当前课时完成</dt><dd>{focus.completedLessons}<small>/{focus.totalLessons}</small></dd></div>}</dl>
      <CurriculumCoursePicker
        courses={data.availableCourses}
        preferred={pickerCourses}
        preferredLabel={pickerCourses.some(course => includes(plannedIds, course.courseId)) ? "当前与路径" : "当前课程"}
        current={focus}
        onSelect={switchCourse}
      />
    </section>}
    {!focus && <section className="curriculum-empty"><GitBranch size={28} /><h3>从一门真实课程开始连接知识</h3><p>选择上方课程后，就能查看知识点、可学课时与先修关系；学习计划可随时在“调整学习目标”中生成。</p></section>}
    {focus && <>
      <div className="curriculum-layout">
        <section className="curriculum-network" aria-label="课程知识网络" ref={networkRef}>
          {!compact && <header><div><h3>课程知识图谱</h3></div><button className="curriculum-course-link" onClick={() => setPage("course", { courseId: focus.courseId })}>课程详情<ArrowRight size={14} aria-hidden="true" /></button></header>}
          <div className="curriculum-tools"><label><Search size={15} /><input aria-label="搜索路径知识点" placeholder="搜索这门课的知识点" value={query} onChange={event => { setQuery(event.target.value); setPageIndex(0); }} /></label><select aria-label="知识学习状态" value={filter} onChange={event => { setFilter(event.target.value); setPageIndex(0); }}><option value="all">全部知识点</option><option value="unfinished">尚未学完</option><option value="review">需要巩固</option></select></div>
          <div className="curriculum-network-footer" role="group" aria-label="课程图谱图例与分页">
            <div className="curriculum-edge-legend">
              {covered.length > 0 && <span className="is-coverage"><i />课程覆盖</span>}
              <span className="is-prerequisite"><i />知识先修 →</span>
              {hiddenRelations > 0 && <span className="curriculum-hidden-edges">另有 {hiddenRelations} 条先修关系通往当前画布之外的知识点</span>}
              {!hiddenRelations && knownRelations <= 1 && <span>已配置 {knownRelations} 条先修关系</span>}
            </div>
            <div>
              {presentation === "graph" && <button
                type="button"
                aria-label={motionPaused ? "继续动效" : "暂停动效"}
                title={motionPaused ? "继续动效" : "暂停动效"}
                aria-pressed={motionPaused}
                onClick={() => setMotionPaused(value => !value)}
              >
                {motionPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
              </button>}
              <button aria-label="上一页知识点" disabled={currentPage === 0} onClick={() => setPageIndex(currentPage - 1)}><ChevronLeft size={15} /></button>
              <span>{currentPage + 1}/{pageCount} · {filtered.length} 个知识点</span>
              <button aria-label="下一页知识点" disabled={currentPage >= pageCount - 1} onClick={() => setPageIndex(currentPage + 1)}><ChevronRight size={15} /></button>
            </div>
          </div>
          <><GraphViewToggle value={presentation} onChange={setPresentation} /><div hidden={presentation === "list"} className="curriculum-canvas" ref={canvas} style={{ height: graph.height }}>
            <svg viewBox={`0 0 ${width} ${graph.height}`} preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
                  <path d="M0,0 L8,4 L0,8 Z" fill="var(--color-complement-ink)" />
                </marker>
              </defs>
              {covered.map(topic => <g
                key={`covers-${topic.id}`}
                data-graph-source={hubId}
                data-graph-target={topic.id}
              >
                <path
                  d={curriculumCoveragePath(graph.center, graph.nodes.get(topic.id))}
                  className={`curriculum-coverage-edge${active?.id === topic.id ? " is-focus" : ""}`}
                />
              </g>)}
              {visiblePrerequisites.map(edge => <g
                key={`${edge.source}-${edge.target}`}
                data-graph-source={edge.source}
                data-graph-target={edge.target}
                data-graph-relation="prerequisite"
              >
                <path
                  d={curriculumPrerequisitePath(graph.nodes.get(edge.source), graph.nodes.get(edge.target), graph)}
                  className={`curriculum-prerequisite-edge${edge.source === active?.id || edge.target === active?.id ? " is-selected" : ""}`}
                  markerEnd={`url(#${marker})`}
                />
              </g>)}
            </svg>
            <button type="button" className="curriculum-root" data-graph-node-id={hubId} data-graph-pinned="" style={nodeStyle(graph.center)} title={focus.title} onClick={() => setPage("course", { courseId: focus.courseId })}>
              <BookOpen size={18} aria-hidden="true" />
              <strong>{focus.title}</strong>
              <small>课程中心</small>
            </button>
            {graph.orderedTopics.map(topic => <button
              type="button"
              key={topic.id}
              data-graph-node-id={topic.id}
              className={`curriculum-topic state-${topic.state}${active?.id === topic.id ? " is-active" : ""}`}
              style={nodeStyle(graph.nodes.get(topic.id))}
              aria-pressed={active?.id === topic.id}
              aria-label={`${topic.title}，${KNOWLEDGE_STATES[topic.state]}，学习进度${topic.progressPercent}%`}
              title={topic.title}
              onClick={() => setActiveId(topic.id)}
            >
              {topic.progressPercent > 0 && <svg className="curriculum-node-progress" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="47" pathLength="100" strokeDasharray={`${topic.progressPercent} 100`} transform="rotate(-90 50 50)" />
              </svg>}
              <KnowledgeStateMark state={topic.state} />
              <strong>{topic.title}</strong>
              <span>{NODE_STATE_LABELS[topic.state]} <b>{topic.progressPercent}%</b></span>
            </button>)}
            {!visible.length && <p className="curriculum-no-topics">{topics.length ? "没有符合条件的知识点，可调整搜索或状态筛选。" : "本课程尚未配置可用的知识关联。"}</p>}
          </div>{presentation === "list" && <CurriculumHierarchyList course={focus} topics={visible} allTopics={data.topics} relations={data.relations} active={active} lessons={linkedLessons} states={KNOWLEDGE_STATES} onSelect={topic => setActiveId(topic.id)} onOpenCourse={course => setPage("course", { courseId: course.courseId })} onOpenLesson={openLesson} />}</>

        </section>
        <aside className="curriculum-topic-detail" ref={detailRef} aria-label="知识点与课程课时详情" aria-live="polite">
          {active ? <><div className="curriculum-topic-summary"><span className="curriculum-detail-caption">{active.directionName} · {stageLabel(active.learningStage)}</span><h3>{active.title}</h3><span className={`curriculum-state state-${active.state}`}>{KNOWLEDGE_STATES[active.state]}</span><dl className="curriculum-evidence"><div><dt>学习覆盖</dt><dd>{active.progressPercent}%</dd></div><div><dt>最近关联测验最低分</dt><dd>{active.quizScore == null ? "暂无自测" : `${active.quizScore} 分`}</dd></div></dl></div>
            <button type="button" className="explore-related" aria-pressed={!!relatedTo} onClick={() => { setRelatedTo(relatedTo ? null : active.id); setQuery(""); setFilter("all"); setPageIndex(0); }}>{relatedTo ? "显示全部知识" : "探索关联知识"}<GitBranch size={15} /></button>
            {relatedTo && <p className="curriculum-progress-note">{relatedIds.size > 1 ? `已聚焦当前知识点及 ${relatedIds.size - 1} 个直接先修或后续知识。` : "当前知识点尚未配置先修或后续关系。"}</p>}
            <section className="curriculum-relation-list"><h4>先修知识 <span>{prerequisites.length}</span></h4>{prerequisites.length ? prerequisites.map(edge => { const topic = data.topics.find(item => item.id === edge.source); return topic && <button key={edge.source} onClick={() => selectTopic(topic.id)}><span>{topic.title}</span><small>{KNOWLEDGE_STATES[topic.state]}</small></button>; }) : <p>暂无已配置的先修关系。</p>}
              {followups.length > 0 && <><h4>接下来连接</h4>{followups.map(edge => { const topic = data.topics.find(item => item.id === edge.target); return topic && <button key={edge.target} onClick={() => selectTopic(topic.id)}><span>{topic.title}</span><ArrowRight size={13} /></button>; })}</>}
            </section>
            <section className="curriculum-lesson-list">
              <h4>对应课程课时 <span>{linkedLessons.length}</span></h4>
              {linkedLessons.length ? linkedLessons.map(lesson => (
                <button
                  key={lesson.lessonId}
                  type="button"
                  className={String(selection.lessonId) === String(lesson.lessonId) ? "is-located" : ""}
                  title={[cleanLearningTitle(lesson.courseTitle), lesson.chapterTitle].filter(Boolean).join(" / ")}
                  onClick={() => openLesson(lesson)}
                >
                  <strong>{cleanLearningTitle(lesson.title)}</strong>
                  <small>{lesson.lessonType === "video" ? "视频" : "图文/资料"} · {lesson.progressPercent}% · {quizLabel(lesson)}</small>
                </button>
              )) : <p>此先修知识尚未关联可学课时，可向教师申请补充资源。</p>}
            </section>
          </> : <p>选择一个知识点，查看课程与学习记录。</p>}
        </aside>
      </div>
      {!compact && courseCards.length > 1 && <CurriculumCourseList courses={courseCards} selectedId={selectedCourseId} onSelect={switchCourse} />}
      {!compact && recommendation.lessonId && <section className="curriculum-recommendation" aria-label="图谱学习建议"><GitBranch size={20} /><div><h3>{recommendation.title}</h3><p>{recommendation.reason}</p></div><button onClick={() => openLesson(recommendation, recommendation.kind === "practice")}>{recommendation.kind === "practice" ? "进入课时自测" : "学习这节课"}<ArrowRight size={16} /></button></section>}
    </>}
    {!compact && <details className="curriculum-provenance"><summary>路径依据与关联说明</summary><p>课程与知识的连接来自已发布课时及教师配置的知识映射。实线箭头使用维护的先修关系，课程目录顺序不视为先修关系。</p><p>{data.graphAvailable ? `图服务可用，本次 ${data.graphRelationCount} 条关系经 Neo4j 课程覆盖关系查询核对。` : "图服务暂不可用，当前使用已维护的课程知识映射与先修关系。"}学习数据更新于 {new Date(data.updatedAt).toLocaleString("zh-CN")}。</p>{path?.available && <><h4>已采用的学习计划</h4><p>{path.summary}</p><ol>{(path.nodes || []).map(node => <li key={node.id}><strong>{node.title}</strong>：{node.goal || node.completionCriteria}{node.courseId && <button onClick={() => setPage("course", { courseId: node.courseId })}>查看课程</button>}</li>)}</ol></>}{(data.unmappedSteps || []).map((step, index) => <p key={index}>{step.title}：{step.reason}，可通过上方课程选择器定位实际课程。</p>)}</details>}
  </div>;
}
