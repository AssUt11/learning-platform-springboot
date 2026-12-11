import { GraphViewToggle } from "../components/GraphNodeList";
import GraphHierarchyList from "../components/GraphHierarchyList";
import { knowledgeHierarchy } from "../utils/knowledgeHierarchy";
import {
  knowledgeCategories,
  findCategoryPath,
  ALL_CATEGORIES_PATH,
  buildCategoryGraph,
  findCategoryByPath,
  ALL_CATEGORIES_LABEL
} from "../utils/catalogData";
import { useMemo, useState, useRef, useEffect } from "react";
import {
  graphCategoryTree,
  graphTopicPath,
  graphTopicTitle,
  buildStageGraph,
  mergeGraphTopicAliases,
  graphViewport,
  knowledgeLeavesForPath,
  graphEdgePath
} from "../utils/stageGraph";
import {
  createKnowledgeProgress,
  summarizeKnowledgeProgress,
  knowledgeRecordForNode,
  knowledgeStatusLabel
} from "../utils/knowledgeProgress";
import { getKnowledgeProgress } from "../api/learning";
import { api } from "../utils/viewHelpers";
import useGraphMotion from "../utils/useGraphMotion";
import { getKnowledgeCourseTargets } from "../api/knowledge";
import {
  ArrowLeft,
  ArrowRight,
  Search,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  ZoomOut,
  ZoomIn,
  RefreshCcw,
  Maximize,
  Minimize,
  BookOpen
} from "lucide-react";
import CategoryCascader from "../components/CategoryCascader";
import { LEARNING_STAGES } from "../utils/learningStages";

export default function KnowledgeGraph({
  subject,
  categoryTree,
  courseId,
  lessonId,
  setSelectedSubject,
  setPage
}) {
  const [presentation, setPresentation] = useState("graph");
  const sourceTree = categoryTree?.length ? categoryTree : knowledgeCategories;
  const tree = useMemo(() => graphCategoryTree(sourceTree), [sourceTree]);
  const initialPath = useMemo(
    () =>
      graphTopicPath(
        findCategoryPath(subject, sourceTree) ||
          findCategoryPath(graphTopicTitle(["软件工程", "Java"], subject), tree) ||
          ALL_CATEGORIES_PATH
      ),
    [subject, sourceTree, tree]
  );
  const [categoryPath, setCategoryPath] = useState(initialPath);
  const [draftCategoryPath, setDraftCategoryPath] = useState(initialPath);
  const [graphData, setGraphData] = useState(() => buildCategoryGraph(initialPath, tree));
  const [graphLoading, setGraphLoading] = useState(initialPath.length > 0);
  const [graphNotice, setGraphNotice] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const allCategories = categoryPath.length === 0;
  const displayedGraph = useMemo(
    () =>
      allCategories
        ? buildCategoryGraph(categoryPath, tree)
        : buildStageGraph(graphData, categoryPath, tree, stageFilter),
    [allCategories, graphData, categoryPath, tree, stageFilter]
  );
  const [activeId, setActiveId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [layout, setLayout] = useState("radial");
  const [keyword, setKeyword] = useState("");
  const [openingCourse, setOpeningCourse] = useState(false);
  const [courseTargets, setCourseTargets] = useState(null);
  const [courseTargetNotice, setCourseTargetNotice] = useState("");
  const courseTargetRequestRef = useRef(null);
  const courseTargetResultRef = useRef(null);
  const [knowledgeRecords, setKnowledgeRecords] = useState([]);
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState("");
  const [progressReload, setProgressReload] = useState(0);
  const progressRequestRef = useRef(0);
  const nodeProgress = useMemo(
    () =>
      createKnowledgeProgress(
        knowledgeRecords.map((record) => ({
          ...record,
          knowledgeNode: graphTopicTitle(["软件工程", record.subject], record.knowledgeNode)
        })),
        tree
      ),
    [knowledgeRecords, tree]
  );
  const [nodePositions, setNodePositions] = useState({});
  const [motionPaused, setMotionPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef(null);
  const graphPlotRef = useRef(null);
  const draggingRef = useRef(null);
  const suppressClickRef = useRef(false);
  const graphRequestRef = useRef(null);

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === graphPlotRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  const resetCourseTargets = () => {
    courseTargetRequestRef.current?.controller.abort();
    courseTargetRequestRef.current = null;
    setOpeningCourse(false);
    setCourseTargets(null);
    setCourseTargetNotice("");
  };

  useEffect(
    () => () => {
      courseTargetRequestRef.current?.controller.abort();
      graphRequestRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const result = courseTargetResultRef.current;
    if (!result) return;
    const focusResult = () => {
      if (courseTargetResultRef.current === result)
        (result.querySelector("button") || result).focus();
    };
    if (document.fullscreenElement === graphPlotRef.current) {
      document.exitFullscreen().then(focusResult, focusResult);
    } else {
      focusResult();
    }
  }, [courseTargetNotice, courseTargets]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const requestId = ++progressRequestRef.current;
      setProgressLoading(true);
      setProgressError("");
      try {
        const records = await getKnowledgeProgress();
        if (active && requestId === progressRequestRef.current) {
          setKnowledgeRecords(Array.isArray(records) ? records : []);
        }
      } catch (error) {
        if (active && requestId === progressRequestRef.current)
          setProgressError(error.message || "知识点进度加载失败");
      } finally {
        if (active && requestId === progressRequestRef.current) setProgressLoading(false);
      }
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [progressReload]);

  const loadNeo4jGraph = async (path) => {
    resetCourseTargets();
    graphRequestRef.current?.abort();
    setGraphNotice("");
    setPageIndex(0);
    if (!path.length) {
      setActiveId(null);
      setGraphLoading(false);
      return;
    }
    const controller = new AbortController();
    graphRequestRef.current = controller;
    const target = path.at(-1);
    setGraphLoading(true);
    try {
      const params = new URLSearchParams({ subject: target, path: path.join(" > ") });
      const data = await api(`/knowledge-graph?${params.toString()}`, {
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      const nodes = Array.isArray(data.nodes)
        ? data.nodes.filter((node) => node?.id && node?.label)
        : [];
      const links = Array.isArray(data.links) ? data.links : [];
      if (!nodes.length) throw new Error("Neo4j 中暂无对应知识节点");
      const apiGraph = {
        source: data.source,
        nodes,
        links,
        stats: data.stats || {},
        path
      };
      const nextGraph =
        apiGraph.source === "neo4j"
          ? mergeGraphTopicAliases(apiGraph, path)
          : { ...buildCategoryGraph(path, tree), stats: apiGraph.stats };
      setGraphData(nextGraph);
      const root =
        nextGraph.nodes.find((node) => node.type === "root" || node.label === target) ||
        nextGraph.nodes[0];
      setActiveId(root.id);
      setGraphNotice(
        apiGraph.source === "neo4j"
          ? ""
          : data.fallbackReason || "Neo4j 暂不可用，当前显示备用图谱。"
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      const fallback = buildCategoryGraph(path, tree);
      setGraphData(fallback);
      setActiveId(fallback.nodes[0]?.id || `${target}-root`);
      setGraphNotice(error?.message || "Neo4j 图谱加载失败，当前显示本地备用图谱");
    } finally {
      if (!controller.signal.aborted) setGraphLoading(false);
    }
  };

  useEffect(() => {
    setCategoryPath(initialPath);
    setDraftCategoryPath(initialPath);
    setKeyword("");
    setStageFilter("");
    loadNeo4jGraph(initialPath);
  }, [initialPath]);

  const viewport = useMemo(
    () => graphViewport(displayedGraph, { keyword, stage: stageFilter, page: pageIndex }),
    [displayedGraph, keyword, stageFilter, pageIndex]
  );
  useGraphMotion(
    stageRef,
    viewport.nodes,
    layout,
    graphLoading,
    draggingRef,
    motionPaused || presentation === "list"
  );
  useEffect(() => setNodePositions({}), [viewport.nodes]);

  const renderedNodes = useMemo(() => {
    const layeredPositions = [
      [50, 14],
      [82, 17],
      [82, 50],
      [82, 83],
      [50, 86],
      [18, 83],
      [18, 50],
      [18, 17]
    ];
    return viewport.nodes.map((node, index) => {
      const angle =
        (Math.PI * 2 * (index - 1)) / Math.max(1, viewport.nodes.length - 1) - Math.PI / 2;
      const [x, y] =
        index === 0
          ? [50, 50]
          : layout === "layer"
            ? layeredPositions[index - 1]
            : [50 + Math.cos(angle) * 35, 50 + Math.sin(angle) * 34];
      const enterDelay = index === 0 ? 0 : 85 + (index - 1) * 32;
      return { ...node, x, y, enterDelay, ...nodePositions[node.id] };
    });
  }, [viewport.nodes, layout, nodePositions]);
  const nodeById = useMemo(
    () => Object.fromEntries(renderedNodes.map((node) => [node.id, node])),
    [renderedNodes]
  );
  const active =
    nodeById[activeId] || (keyword.trim() ? renderedNodes[1] : null) || renderedNodes[0];
  const overallProgress = useMemo(() => {
    const countedTopics = knowledgeLeavesForPath(tree, categoryPath).filter(
      (node) => !stageFilter || node.learningStage === stageFilter
    );
    return summarizeKnowledgeProgress(
      countedTopics.map((node) => nodeProgress(node, categoryPath))
    );
  }, [tree, categoryPath, stageFilter, nodeProgress]);
  const searchLabel = allCategories ? "搜索大类" : "搜索知识点";
  const activeProgress =
    allCategories && active?.type === "root" ? overallProgress : nodeProgress(active, categoryPath);
  const activeRecord = knowledgeRecordForNode(active, categoryPath);
  const drillPathFor = (node) => {
    if (node?.type === "category") return node.path;
    if (node?.type !== "direction") return null;
    const path = node.path || findCategoryPath(node.label, tree);
    return path && findCategoryByPath(path, tree)?.children?.length ? path : null;
  };
  const canLearnNode = (node) =>
    node &&
    (["knowledge", "point"].includes(node.type) ||
      (node.type === "root" && categoryPath.length >= 3));
  const activeDrillPath = drillPathFor(active);
  const activeMatches =
    courseTargets && courseTargets.nodeId === active?.id ? courseTargets.items : null;
  const nodeTypeLabel = (node) => {
    if (node?.type === "stage") return "学习阶段";
    if (node?.type === "root")
      return ["课程分类", "一级大类", "二级方向"][categoryPath.length] || "三级知识点";
    if (node?.type === "category") return "一级大类";
    if (node?.type === "direction") return "二级方向";
    if (node?.type === "knowledge") return "三级知识点";
    return "详细知识点";
  };
  const showPath = (nextPath) => {
    setCategoryPath(nextPath);
    setDraftCategoryPath(nextPath);
    setKeyword("");
    setStageFilter("");
    setZoom(1);
    loadNeo4jGraph(nextPath);
  };
  const selectStage = (stage) => {
    resetCourseTargets();
    setStageFilter(stage);
    setPageIndex(0);
    setActiveId(null);
  };
  const goBack = () => {
    if (stageFilter) selectStage("");
    else if (!allCategories) showPath(categoryPath.slice(0, -1));
  };
  const rootProgress = useMemo(() => summarizeKnowledgeProgress(
    knowledgeLeavesForPath(tree, []).map(node => nodeProgress(node, []))
  ), [tree, nodeProgress]);
  const hierarchy = useMemo(() => knowledgeHierarchy({
    tree, path: categoryPath, viewport, graph: displayedGraph, nodeProgress, rootProgress,
    active, courseTargets, openingCourse, courseTargetNotice, keyword
  }), [tree, categoryPath, viewport, displayedGraph, nodeProgress, rootProgress, active, courseTargets, openingCourse, courseTargetNotice, keyword]);
  const openKnowledgeCourse = async (node, { preview = false } = {}) => {
    if (courseTargetRequestRef.current?.nodeId === node.id) return;
    resetCourseTargets();
    setActiveId(node.id);
    const controller = new AbortController();
    courseTargetRequestRef.current = { nodeId: node.id, controller };
    setOpeningCourse(true);
    const target = String(node.label || "").trim();
    const path = Array.isArray(node.path) && node.path.length >= 2 ? node.path : categoryPath;
    try {
      if (!path[0] || !path[1]) {
        setCourseTargetNotice("这个知识点还没有完整的分类信息，请先选择学习方向。");
        return;
      }
      const data = await getKnowledgeCourseTargets(
        {
          category: path[0],
          direction: path[1],
          title: target
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const matches = (Array.isArray(data) ? data : []).filter(
        (item) =>
          Number(item.courseId) > 0 &&
          Number(item.lessonId) > 0 &&
          (item.lessonTitle === target || item.topicTitle === target)
      );
      const inCurrentCourse = matches.filter((item) => Number(item.courseId) === Number(courseId));
      const currentLesson = inCurrentCourse.find(
        (item) => Number(item.lessonId) === Number(lessonId)
      );
      const linkedLesson =
        currentLesson ||
        (inCurrentCourse.length === 1 ? inCurrentCourse[0] : null) ||
        (matches.length === 1 ? matches[0] : null);
      if (linkedLesson && !preview) {
        setPage?.("learn", {
          courseId: linkedLesson.courseId,
          lessonId: linkedLesson.lessonId
        });
        return;
      }
      setCourseTargets({ nodeId: node.id, items: matches });
      setCourseTargetNotice(
        matches.length
          ? "以下课时覆盖这个知识点，请选择要学习的课程与课时。"
          : "这个知识点还没有关联到已发布的课程课时，可先查看同方向的其他课程。"
      );
    } catch (error) {
      if (!controller.signal.aborted)
        setCourseTargetNotice(error?.message || "课时关联暂时无法加载，请重试。");
    } finally {
      if (!controller.signal.aborted) {
        courseTargetRequestRef.current = null;
        setOpeningCourse(false);
      }
    }
  };
  const handleNodeClick = (event, node) => {
    if (event.detail > 0 && suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (node.type === "stage") {
      selectStage(node.learningStage);
      return;
    }
    const path = drillPathFor(node);
    if (path) {
      showPath(path);
      return;
    }
    if (canLearnNode(node)) {
      openKnowledgeCourse(node);
      return;
    }
    resetCourseTargets();
    setActiveId(node.id);
  };
  const confirmCategoryPath = (event) => {
    event.preventDefault();
    showPath(draftCategoryPath);
  };
  const openFullscreen = () => {
    if (document.fullscreenElement === graphPlotRef.current)
      document.exitFullscreen?.().catch(() => {});
    else graphPlotRef.current?.requestFullscreen?.().catch(() => {});
  };
  const updateDraggedNode = (event) => {
    const dragging = draggingRef.current;
    if (!dragging || dragging.pointerId !== event.pointerId || !stageRef.current) return;
    const dx = event.clientX - dragging.startX;
    const dy = event.clientY - dragging.startY;
    if (!suppressClickRef.current && Math.abs(dx) + Math.abs(dy) <= 6) return;
    const stage = stageRef.current;
    if (!suppressClickRef.current) {
      for (const animation of stage.getAnimations({ subtree: true })) {
        if (["neo4j-branch-enter", "neo4j-edge-enter"].includes(animation.animationName))
          animation.finish();
      }
    }
    suppressClickRef.current = true;
    dragging.element.style.setProperty("--graph-drift-x", "0px");
    dragging.element.style.setProperty("--graph-drift-y", "0px");
    const rect = stage.getBoundingClientRect();
    const horizontalMargin = ((dragging.diameter * 0.53 + 3) * 100) / stage.clientWidth;
    const verticalMargin = ((dragging.diameter * 0.53 + 3) * 100) / stage.clientHeight;
    const x = Math.max(
      horizontalMargin,
      Math.min(dragging.x + (dx * 100) / rect.width, 100 - horizontalMargin)
    );
    const y = Math.max(
      verticalMargin,
      Math.min(dragging.y + (dy * 100) / rect.height, 100 - verticalMargin)
    );
    setNodePositions((previous) => ({ ...previous, [dragging.id]: { x, y } }));
  };
  const startDragNode = (event, node) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const button = event.currentTarget;
    const rect = stageRef.current.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    draggingRef.current = {
      id: node.id,
      element: button,
      x: ((bounds.left + bounds.width / 2 - rect.left) * 100) / rect.width,
      y: ((bounds.top + bounds.height / 2 - rect.top) * 100) / rect.height,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      diameter: button.offsetWidth
    };
    suppressClickRef.current = false;
    button.setPointerCapture?.(event.pointerId);
  };
  const stopDragNode = () => {
    draggingRef.current = null;
  };

  return (
    <main className={`graph-page neo4j-graph-page${presentation === "list" ? " is-hierarchy-view" : ""}`}>
      <header className="graph-toolbar-top">
        <div className="graph-toolbar-title">
          <h1>{allCategories ? ALL_CATEGORIES_LABEL : categoryPath.join(" / ")}</h1>
        </div>
        <div className="neo4j-header-actions">
          {!allCategories && (
            <span
              role="status"
              className={`graph-source-status ${graphLoading ? "loading" : graphData.source === "neo4j" ? "connected" : "fallback"}`}
            >
              <i aria-hidden="true" />
              {graphLoading
                ? "正在连接 Neo4j"
                : graphData.source === "neo4j"
                  ? "Neo4j 实时数据"
                  : "备用数据"}
            </span>
          )}
        </div>
      </header>
      <section className="neo4j-graph-filters" aria-label="图谱筛选">
        <div className="graph-toolbar-actions">
          <form className="graph-filter-confirm" onSubmit={confirmCategoryPath}>
            <CategoryCascader
              tree={tree}
              value={draftCategoryPath}
              onChange={setDraftCategoryPath}
              allowEmpty
            />
            <button type="submit" className="graph-confirm-button">
              确认查看
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </form>
          <label className="graph-search">
            <Search size={17} aria-hidden="true" />
            <input
              aria-label={searchLabel}
              placeholder={searchLabel}
              value={keyword}
              onChange={(event) => {
                resetCourseTargets();
                setKeyword(event.target.value);
                setPageIndex(0);
                setActiveId(null);
              }}
            />
          </label>
          {presentation === "graph" && <button
            type="button"
            onClick={() => {
              setNodePositions({});
              setLayout((value) => (value === "radial" ? "layer" : "radial"));
            }}
          >
            布局切换
          </button>}
          <span className="neo4j-progress-total">
            {progressLoading
              ? "正在加载进度…"
              : progressError
                ? "进度暂不可用"
                : `已完成 ${overallProgress.completedCount}/${overallProgress.total}`}
          </span>
        </div>
        {displayedGraph.nodes.some((node) => node.type === "stage") && (
          <div className="graph-stage-filter" role="group" aria-label="图谱学习阶段">
            {[{ code: "", label: "全部阶段" }, ...LEARNING_STAGES].map((stage) => (
              <button
                type="button"
                key={stage.code}
                aria-pressed={stageFilter === stage.code}
                onClick={() => selectStage(stage.code)}
              >
                {stage.label}
              </button>
            ))}
          </div>
        )}
        {!graphLoading && graphNotice && (
          <div className="neo4j-graph-notice" role="status">
            {graphNotice}
            <button type="button" onClick={() => loadNeo4jGraph(categoryPath)}>
              重新连接
            </button>
          </div>
        )}
      </section>
      <section
        className={`neo4j-graph-plot${presentation === "list" ? " is-list-view" : ""}`}
        ref={graphPlotRef}
        aria-label="Neo4j 图谱画布"
        aria-busy={graphLoading}
      >
        <div className="knowledge-plot-toolbar">
          <GraphViewToggle value={presentation} onChange={setPresentation} />
          {presentation === "list" && progressError && <div className="inline-error-state" role="alert">{progressError}<button type="button" onClick={() => setProgressReload(value => value + 1)}>重新加载进度</button></div>}
          <button className="knowledge-plot-back" type="button" disabled={allCategories && !stageFilter} onClick={goBack}>
            <ArrowLeft size={15} aria-hidden="true" />返回上一级
          </button>
        </div>
        <div className="graph-canvas">
          {graphLoading ? (
            <p className="neo4j-canvas-message" role="status">
              正在读取节点和连线…
            </p>
          ) : (
            <>

              <div
                hidden={presentation === "list"}
                key={`${categoryPath.join("/")}|${stageFilter}|${viewport.currentPage}|${layout}`}
                className="graph-stage"
                ref={stageRef}
                style={{ transform: `scale(${zoom})` }}
                onPointerMove={updateDraggedNode}
                onPointerUp={stopDragNode}
                onPointerCancel={stopDragNode}
                onLostPointerCapture={stopDragNode}
              >
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {viewport.links.map((link, index) => {
                    const source = nodeById[link.source];
                    const target = nodeById[link.target];
                    const completed = nodeProgress(target, categoryPath).status === "completed";
                    const related =
                      active &&
                      active.id !== renderedNodes[0]?.id &&
                      (source.id === active.id || target.id === active.id);
                    const path = graphEdgePath(source, target);
                    return (
                      <g
                        key={`${link.source}-${link.target}-${index}`}
                        data-graph-source={link.source}
                        data-graph-target={link.target}
                      >
                        <path
                          d={path}
                          className={`neo4j-edge${completed ? " knowledge-link-completed" : ""}${related ? " is-related" : ""}${link.type === "STAGE_GROUP" ? " is-stage-group" : ""}`}
                          style={{
                            "--edge-origin": `${source.x}% ${source.y}%`,
                            "--enter-delay": `${Math.max(source.enterDelay, target.enterDelay)}ms`
                          }}
                        />
                        {related && (
                          <path
                            key={active.id}
                            d={path}
                            pathLength={100}
                            className="neo4j-edge-trace"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
                {renderedNodes.map((node, index) => {
                  const progress = nodeProgress(node, categoryPath);
                  const record = knowledgeRecordForNode(node, categoryPath);
                  const status = knowledgeStatusLabel(progress.status);
                  return (
                    <button
                      type="button"
                      key={node.id}
                      className={`${index === 0 ? "center-node" : `graph-node learning-${progress.status}`} ${node.type === "stage" ? "stage-node" : ""} ${["category", "direction"].includes(node.type) ? "track-node" : ""} ${node.type === "knowledge" ? "course-node" : ""} ${node.type === "point" ? "point-node" : ""} ${active?.id === node.id ? "active" : ""}`}
                      data-learning-status={progress.status}
                      data-graph-node-id={node.id}
                      data-graph-pinned={nodePositions[node.id] ? "" : undefined}
                      data-knowledge-subject={record.subject}
                      data-knowledge-name={record.knowledgeNode}
                      title={`${node.label} · ${status} ${progress.progress}%`}
                      aria-label={`${node.label}，${status}`}
                      aria-pressed={active?.id === node.id}
                      style={{
                        left: `${node.x}%`,
                        top: `${node.y}%`,
                        "--enter-x": `${50 - node.x}cqw`,
                        "--enter-y": `${50 - node.y}cqh`,
                        "--enter-delay": `${node.enterDelay}ms`
                      }}
                      onPointerDown={(event) => startDragNode(event, node)}
                      onClick={(event) => handleNodeClick(event, node)}
                    >
                      <span className="neo4j-node-label">{node.label}</span>
                      {index === 0 ? (
                        <small>{nodeTypeLabel(node)}</small>
                      ) : (
                        node.memberNodes && <small>{node.memberNodes.length} 个知识点</small>
                      )}
                      {progress.status === "completed" && (
                        <CheckCircle2
                          className="graph-completion-mark"
                          aria-hidden="true"
                          size={16}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              {presentation === "list" && (
                <GraphHierarchyList
                  {...hierarchy}
                  onSelect={(node, event) => {
                    if (Array.isArray(node.hierarchyPath)) showPath(node.hierarchyPath);
                    else if (node.type === "course") setPage?.("learn", { courseId: node.courseId, lessonId: node.lessonId });
                    else if (node.hierarchyCatalog) {
                      setSelectedSubject?.(node.path[1] || subject);
                      setPage?.("catalog");
                    } else if (canLearnNode(node)) openKnowledgeCourse(node, { preview: true });
                    else handleNodeClick(event, node);
                  }}
                />
              )}
            </>
          )}
        </div>
        <footer className="neo4j-plot-footer">
          <div className="knowledge-plot-navigation">
          <div className="neo4j-plot-pages">
            {viewport.pageCount > 1 && (
              <button
                type="button"
                aria-label="上一页节点"
                onClick={() => {
                  resetCourseTargets();
                  setPageIndex(viewport.currentPage - 1);
                }}
                disabled={viewport.currentPage === 0}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
            )}
            <span role="status">
              {graphLoading
                ? "正在加载…"
                : keyword.trim()
                  ? `${viewport.total} 个匹配节点`
                  : viewport.overview
                    ? categoryPath.length === 1
                      ? "选择学习方向"
                      : "选择阶段查看知识点"
                    : `${viewport.total} 个${allCategories ? "课程大类" : "关联节点"}`}
              {viewport.pageCount > 1 && ` · ${viewport.currentPage + 1}/${viewport.pageCount}`}
            </span>
            {viewport.pageCount > 1 && (
              <button
                type="button"
                aria-label="下一页节点"
                onClick={() => {
                  resetCourseTargets();
                  setPageIndex(viewport.currentPage + 1);
                }}
                disabled={viewport.currentPage + 1 === viewport.pageCount}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          </div>
          <div className="graph-tools" role="group" aria-label="画布操作">
            {presentation === "graph" && <>
            <button
              type="button"
              title={motionPaused ? "继续动效" : "暂停动效"}
              aria-label={motionPaused ? "继续动效" : "暂停动效"}
              aria-pressed={motionPaused}
              onClick={() => setMotionPaused((value) => !value)}
            >
              {motionPaused ? (
                <Play size={17} aria-hidden="true" />
              ) : (
                <Pause size={17} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              title="缩小"
              aria-label="缩小"
              disabled={zoom <= 0.5}
              onClick={() => setZoom((value) => Math.max(Math.round((value - 0.1) * 10) / 10, 0.5))}
            >
              <ZoomOut size={17} aria-hidden="true" />
            </button>
            <span className="graph-zoom-value">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              title="放大"
              aria-label="放大"
              disabled={zoom >= 1.3}
              onClick={() => setZoom((value) => Math.min(Math.round((value + 0.1) * 10) / 10, 1.3))}
            >
              <ZoomIn size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              title="重置视图"
              aria-label="重置视图"
              onClick={() => {
                setZoom(1);
                setNodePositions({});
              }}
            >
              <RefreshCcw size={17} aria-hidden="true" />
            </button>
            </>}
            <button type="button" className={presentation === "list" ? "graph-fullscreen-button" : undefined} title={isFullscreen ? "退出全屏" : "全屏查看"} aria-label="切换全屏" aria-pressed={isFullscreen} onClick={openFullscreen}>
              {isFullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
              {presentation === "list" && <span>{isFullscreen ? "退出全屏" : "全屏查看"}</span>}
            </button>
          </div>
          <div className="graph-legend" aria-label="学习进度图例">
            <span>
              <i className="knowledge-not-started-dot" /> 未开始
            </span>
            <span>
              <i className="knowledge-in-progress-dot" /> 学习中
            </span>
            <span>
              <i className="knowledge-completed-dot" /> 已完成
            </span>
            {viewport.links.some((link) => link.type === "STAGE_GROUP") && (
              <span>
                <i className="neo4j-stage-line" />
                阶段分组
              </span>
            )}
          </div>
        </footer>
      </section>
      {presentation !== "list" && !graphLoading && active && (
        <aside className="node-detail" aria-label="当前节点详情">
          <span className="neo4j-node-caption">当前节点</span>
          <h3>{active?.label || subject}</h3>
          {active.description && <p>{active.description}</p>}
          <div className="node-detail-meta">
            {!allCategories && (
              <span>
                {graphData.source === "neo4j"
                  ? "Neo4j 图谱"
                  : graphData.source === "mysql"
                    ? "MySQL 备用图谱"
                    : "本地备用图谱"}
              </span>
            )}
            <span>{nodeTypeLabel(active)}</span>
          </div>
          <div
            className={`knowledge-progress-summary learning-${activeProgress.status}`}
            role="status"
          >
            {activeProgress.status === "completed" && <CheckCircle2 size={18} aria-hidden="true" />}
            <strong>
              {progressLoading ? "正在加载进度…" : knowledgeStatusLabel(activeProgress.status)}
            </strong>
            <span>
              {activeRecord.isKnowledgePoint
                ? `${activeProgress.progress}%`
                : `${activeProgress.completedCount}/${activeProgress.total} 个知识点完成`}
            </span>
          </div>
          {progressError && (
            <div className="inline-error-state" role="alert">
              {progressError}
              <button onClick={() => setProgressReload((value) => value + 1)}>重新加载进度</button>
            </div>
          )}
          {(active.type === "stage" ||
            activeDrillPath ||
            (canLearnNode(active) && !activeMatches)) && (
            <button
              type="button"
              className="primary-btn"
              disabled={openingCourse}
              onClick={() =>
                active &&
                (active.type === "stage"
                  ? setPage("catalog", {
                      learningStage: active.learningStage,
                      subject: categoryPath[1]
                    })
                  : activeDrillPath
                    ? showPath(activeDrillPath)
                    : openKnowledgeCourse(active))
              }
            >
              {active?.type === "stage"
                ? "查看该阶段课程"
                : activeDrillPath
                  ? `进入 ${active?.label} 图谱`
                  : openingCourse
                    ? "正在查找对应课时…"
                    : courseTargetNotice
                      ? "重试查找课时"
                      : "学习该知识点"}
            </button>
          )}
          {courseTargetNotice && (
            <div
              className="knowledge-course-targets"
              ref={courseTargetResultRef}
              tabIndex={-1}
              aria-live="polite"
            >
              <p role="status">{courseTargetNotice}</p>
              {activeMatches?.length > 0 && (
                <ul aria-label="包含当前知识点的课程">
                  {activeMatches.map((item) => (
                    <li key={`${item.courseId}-${item.lessonId}`}>
                      <span>所属课程：{item.courseTitle}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPage("learn", { courseId: item.courseId, lessonId: item.lessonId })
                        }
                      >
                        <BookOpen size={16} aria-hidden="true" />
                        <strong>{item.lessonTitle}</strong>
                        <ArrowRight size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {activeMatches?.length === 0 && (
                <button
                  className="knowledge-direction-courses"
                  type="button"
                  onClick={() => {
                    const path = active?.path?.length >= 2 ? active.path : categoryPath;
                    setSelectedSubject?.(path[1] || subject);
                    setPage("catalog");
                  }}
                >
                  查看方向课程
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </aside>
      )}
    </main>
  );
}
