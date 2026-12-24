import { useState, useRef, useEffect, lazy, Suspense } from "react";
import {
  readStoredUser,
  defaultPageForUser,
  pageFromPath,
  readStoredPreferences,
  courseIdFromPath,
  lessonIdFromPath,
  readGraphSelection,
  readPlanningMode,
  readMonitoringSelection,
  pagePaths
} from "./utils/routing";
import {
  knowledgeCategories,
  fallbackCatalog,
  normalizeCategoryTree,
  catalogFromCategories,
  findCategoryPath
} from "./utils/catalogData";
import usePageMotion from "./utils/usePageMotion";
import { clearAuthStorage } from "./utils/auth";
import { getKnowledgeCategoryTree, getCategories } from "./api/category";
import { api } from "./utils/viewHelpers";
import { getLearningProfile } from "./api/planning";
import BrandMark from "./components/BrandMark";
import HeaderNav from "./components/HeaderNav";
import AuthPage from "./pages/AuthPage";
const AgentChatPage = lazy(pageModules.chat);
import { createRoot } from "react-dom/client";
import "./design-tokens.css";
import "./styles.css";
import "./ui-surfaces.css";
import "./ink-generation.css";
import "./knowledge-progress.css";
import "./learning-planning.css";
import "./navigation.css";
import "./demo-login.css";
import "./loading.css";
import "./course-discovery.css";
import "./knowledge-course-targets.css";
import "./product-refresh.css";
import "./rounded-ui.css";
import "./course-reading-layout.css";
import "./neo4j-graph.css";
import "./workspace-repairs.css";
import "./student-learning-flow.css";
import "./compact-page-layout.css";
import "./planner-workspace.css";
import "./third-round.css";
import "./text-buttons.css";
import "./visual-polish.css";
import AppErrorBoundary from "./components/AppErrorBoundary";
import PageLoading from "./components/PageLoading";
import { pageModules } from "./utils/pageModules";
import { installClientDiagnostics } from "./utils/clientDiagnostics";

const LearningPlanningPage = lazy(pageModules.planning);
const LearningPathGraph = lazy(pageModules.graph);
const KnowledgeGraph = lazy(pageModules.knowledge);
const PublicCourseGraph = lazy(pageModules.publicGraph);
const CourseDetailPage = lazy(pageModules.course);
const CourseLearningPage = lazy(pageModules.learn);
const MyLearningPage = lazy(pageModules.learning);
const LearningReportPage = lazy(pageModules.report);
const LessonQuizPage = lazy(pageModules.quiz);
const MessagesPage = lazy(pageModules.messages);
const TeacherDashboard = lazy(pageModules.teacher);
const AdminDashboard = lazy(pageModules.admin);

function App() {
  const [user, setUser] = useState(readStoredUser);
  const [page, setPageState] = useState(() => {
    const savedUser = readStoredUser();
    const setupPending = localStorage.getItem("learning_needs_interest_setup") === "1";
    return defaultPageForUser(savedUser, setupPending, pageFromPath(window.location.pathname));
  });
  const [chatOpenedFor, setChatOpenedFor] = useState(null);
  useEffect(() => {
    if (page === "chat") setChatOpenedFor(user?.id);
  }, [page, user?.id]);
  const [preferences, setPreferences] = useState(readStoredPreferences);
  const [resources, setResources] = useState([]);
  const [resourceMeta, setResourceMeta] = useState({ page: 1, size: 12, total: 0, totalPages: 1 });
  const [categoryTree, setCategoryTree] = useState(knowledgeCategories);
  const [platformCategories, setPlatformCategories] = useState([]);
  const [catalogSubjects, setCatalogSubjects] = useState(fallbackCatalog);
  const [selectedSubject, setSelectedSubject] = useState(preferences[0] || "软件工程");
  const [selectedCourseId, setSelectedCourseId] = useState(() =>
    courseIdFromPath(window.location.pathname)
  );
  const [selectedLessonId, setSelectedLessonId] = useState(() =>
    lessonIdFromPath(window.location.pathname)
  );
  const [graphSelection, setGraphSelection] = useState(() =>
    readGraphSelection(window.location.search)
  );
  const [monitoringSelection, setMonitoringSelection] = useState(() => readMonitoringSelection(window.location.search));
  const [planningMode, setPlanningMode] = useState(() => readPlanningMode(window.location.search));
  const [needsInterestSetup, setNeedsInterestSetup] = useState(
    () => localStorage.getItem("learning_needs_interest_setup") === "1"
  );
  const [authNotice, setAuthNotice] = useState("");
  const [planningChecked, setPlanningChecked] = useState(
    () => readStoredUser()?.role !== "student"
  );
  const currentPathRef = useRef(window.location.pathname);
  const scrollPositionsRef = useRef(new Map());
  const scrollRestoreTokenRef = useRef(0);
  const appShellRef = useRef(null);
  usePageMotion(
    appShellRef,
    `${page}:${["course", "learn"].includes(page) ? selectedCourseId : ""}:${planningChecked}`
  );

  const scheduleScrollRestore = (top, retryAfterContentLoad = false) => {
    const token = scrollRestoreTokenRef.current + 1;
    scrollRestoreTokenRef.current = token;
    let attempts = 0;
    const applyPosition = () => {
      window.requestAnimationFrame(() => {
        if (scrollRestoreTokenRef.current !== token) return;
        window.scrollTo({ top, left: 0, behavior: "auto" });
        if (retryAfterContentLoad && Math.abs(window.scrollY - top) > 2 && attempts < 12) {
          attempts += 1;
          window.setTimeout(applyPosition, 60);
        }
      });
    };
    applyPosition();
  };

  const updateBrowserHistory = (nextPage, options = {}) => {
    const courseId = Number(options.courseId || selectedCourseId || 0) || null;
    const lessonId = Number(options.lessonId || selectedLessonId || 0) || null;
    let path =
      nextPage === "course" && courseId
        ? `/course/${courseId}`
        : ["learn", "quiz"].includes(nextPage) && courseId && lessonId
          ? `/${nextPage}/${courseId}/${lessonId}`
          : pagePaths[nextPage] || "/home";
    if (nextPage === "graph") {
      const selection = options.graphSelection || graphSelection;
      const query = new URLSearchParams({ view: selection.view });
      if (selection.pathId) query.set("pathId", selection.pathId);
      if (selection.courseId) query.set("courseId", selection.courseId);
      if (selection.lessonId) query.set("lessonId", selection.lessonId);
      if (selection.topicId) query.set("topic", selection.topicId);
      if (selection.mode === "knowledge") {
        query.set("mode", "knowledge");
        if (selection.subject) query.set("subject", selection.subject);
      }
      if (selection.categoryId) query.set("categoryId", selection.categoryId);
      if (selection.directionId) query.set("directionId", selection.directionId);
      if (selection.learningStage) query.set("stage", selection.learningStage);
      path += `?${query}`;
    }
    if (
      nextPage === "learn" &&
      [
        "lesson-knowledge-map",
        "lesson-content",
        "course-assessment",
        "lesson-ai-tutor",
        "lesson-practice"
      ].includes(options.section)
    )
      path += `#${options.section}`;
    if (nextPage === "catalog" && options.learningStage) {
      const query = new URLSearchParams({ stage: options.learningStage });
      if (options.subject) query.set("subject", options.subject);
      path += `?${query}`;
    }
    if (import.meta.env.DEV && nextPage === "learning") {
      const preview = new URLSearchParams(window.location.search).get("planPreview");
      if (["A", "B"].includes(preview)) path += `?planPreview=${preview}`;
    }
    if (["learning", "report"].includes(nextPage) && pageFromPath(window.location.pathname) === nextPage) {
      const current = new URLSearchParams(window.location.search), query = new URLSearchParams();
      if (["7", "30"].includes(current.get("days"))) query.set("days", current.get("days"));
      if (nextPage === "learning" && ["studyMinutes", "videoMinutes", "viewedLessons", "quizCount", "averageScore", "accuracy"].includes(current.get("metric"))) query.set("metric", current.get("metric"));
      if (query.size) path += `${path.includes("?") ? "&" : "?"}${query}`;
    }
    if (nextPage === "planning") {
      const mode = options.mode ?? "home";
      if (["classic", "personalized"].includes(mode)) path += `?mode=${mode}`;
    }
    if (nextPage === "agents") {
      const selection = options.monitoringSelection || monitoringSelection;
      const query = new URLSearchParams();
      if (selection.reportId) query.set("report", selection.reportId);
      if (selection.tab === "history") query.set("tab", "history");
      if (query.size) path += `?${query}`;
    }
    if (["teacher", "admin"].includes(nextPage)) {
      const tabs = nextPage === "teacher" ? ["courses", "overview", "feedback"] : ["review", "content", "community", "maintenance"];
      const currentTab = window.location.pathname === pagePaths[nextPage] ? new URLSearchParams(window.location.search).get("tab") : null;
      const tab = options.tab || currentTab;
      if (tabs.includes(tab)) path += `?tab=${tab}`;
    }
    const state = {
      page: nextPage,
      ...(courseId ? { courseId } : {}),
      ...(lessonId ? { lessonId } : {})
    };
    if (options.replace) {
      window.history.replaceState(state, "", path);
      return path;
    }
    if (
      window.location.pathname + window.location.search !== path ||
      window.history.state?.page !== nextPage
    ) {
      window.history.pushState(state, "", path);
    }
    return path;
  };

  const navigatePage = (nextPage, options = {}) => {
    const resolved = typeof nextPage === "function" ? nextPage(page) : nextPage;
    const nextCourseId = Number(options.courseId || selectedCourseId || 0) || null;
    const changingLessonInSameCourse =
      page === "learn" && resolved === "learn" && Number(nextCourseId) === Number(selectedCourseId);

    scrollPositionsRef.current.set(currentPathRef.current, window.scrollY);
    const nextGraphSelection = {
      view: options.view || "path",
      pathId: options.pathId || null,
      courseId: options.courseId || null,
      lessonId: options.lessonId || null,
      topicId: options.topicId || null,
      mode: options.mode || null,
      subject: options.subject || null,
      categoryId: options.categoryId || null,
      directionId: options.directionId || null,
      learningStage: options.learningStage || null
    };
    const nextPath = updateBrowserHistory(resolved, {
      ...options,
      ...(resolved === "graph" ? { graphSelection: nextGraphSelection } : {}),
      ...(resolved === "agents" ? { monitoringSelection: { reportId: options.reportId || null, tab: options.tab || "new" } } : {})
    });
    currentPathRef.current = nextPath;

    // Route content must update even when browser transition callbacks are unavailable or stalled.
    if (["course", "learn", "quiz"].includes(resolved) && options.courseId)
      setSelectedCourseId(Number(options.courseId));
    if (["learn", "quiz"].includes(resolved) && options.lessonId) setSelectedLessonId(Number(options.lessonId));
    if (resolved === "graph") setGraphSelection(nextGraphSelection);
    if (resolved === "planning") setPlanningMode(readPlanningMode(window.location.search));
    if (resolved === "agents") setMonitoringSelection({ reportId: options.reportId || null, tab: options.tab || "new" });
    setPageState(resolved);
    if (!changingLessonInSameCourse && !options.preserveScroll) scheduleScrollRestore(0);
  };

  useEffect(() => {
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const learningSectionHash =
      page === "learn" &&
      /^#(?:lesson-knowledge-map|lesson-content|course-assessment|lesson-ai-tutor|lesson-practice|course-learning-start)$/.test(
        window.location.hash
      )
        ? window.location.hash
        : "";
    currentPathRef.current = updateBrowserHistory(page, {
      replace: true,
      mode: planningMode,
      courseId: selectedCourseId,
      lessonId: selectedLessonId
    });
    if (learningSectionHash)
      window.history.replaceState(
        window.history.state,
        "",
        `${currentPathRef.current}${learningSectionHash}`
      );
    const onPopState = (event) => {
      scrollPositionsRef.current.set(currentPathRef.current, window.scrollY);
      const routePage = event.state?.page || pageFromPath(window.location.pathname);
      const routeCourseId =
        Number(event.state?.courseId || courseIdFromPath(window.location.pathname) || 0) || null;
      const routeLessonId =
        Number(event.state?.lessonId || lessonIdFromPath(window.location.pathname) || 0) || null;
      const targetPath = window.location.pathname + window.location.search;
      currentPathRef.current = targetPath;
      if (routeCourseId) setSelectedCourseId(routeCourseId);
      if (routeLessonId) setSelectedLessonId(routeLessonId);
      if (routePage === "graph") setGraphSelection(readGraphSelection(window.location.search));
      if (routePage === "planning") setPlanningMode(readPlanningMode(window.location.search));
      if (routePage === "agents") setMonitoringSelection(readMonitoringSelection(window.location.search));
      setPageState(defaultPageForUser(user, needsInterestSetup, routePage));
      scheduleScrollRestore(scrollPositionsRef.current.get(targetPath) || 0, true);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, [user?.id, user?.role, needsInterestSetup]);

  useEffect(() => {
    const onUnauthorized = () => {
      const hadSession = Boolean(
        localStorage.getItem("learning_token") || localStorage.getItem("learning_user")
      );
      clearAuthStorage();
      setUser(null);
      setPreferences([]);
      setNeedsInterestSetup(false);
      if (hadSession) setAuthNotice("登录状态已失效，请重新登录。");
      setPageState("auth");
      window.history.replaceState({ page: "auth" }, "", "/login");
    };
    window.addEventListener("learning:unauthorized", onUnauthorized);
    return () => window.removeEventListener("learning:unauthorized", onUnauthorized);
  }, []);

  useEffect(() => {
    getKnowledgeCategoryTree()
      .then((data) => {
        const tree = normalizeCategoryTree(Array.isArray(data.categories) ? data.categories : []);
        const resolvedTree = tree.length ? tree : knowledgeCategories;
        const items = catalogFromCategories(resolvedTree);
        setCategoryTree(resolvedTree);
        setCatalogSubjects(items);
        setSelectedSubject((current) =>
          findCategoryPath(current, resolvedTree) ? current : items[0]?.name || "软件工程"
        );
      })
      .catch(() => setCatalogSubjects(fallbackCatalog));
  }, []);

  useEffect(() => {
    getCategories()
      .then((data) => setPlatformCategories(Array.isArray(data) ? data : []))
      .catch(() => setPlatformCategories([]));
  }, []);

  useEffect(() => {
    if (!user || !["student", "teacher"].includes(user.role)) return;
    if (needsInterestSetup) return;
    const token = localStorage.getItem("learning_token");
    let active = true;
    const isCurrentSession = () =>
      active && token && localStorage.getItem("learning_token") === token;
    api("/preferences")
      .then((data) => {
        if (!isCurrentSession()) return;
        const items = Array.isArray(data.subjects) ? data.subjects : [];
        localStorage.setItem("learning_preferences", JSON.stringify(items));
        setPreferences(items);
        setSelectedSubject(items[0] || "软件工程");
      })
      .catch(() => {
        if (!isCurrentSession()) return;
        localStorage.removeItem("learning_preferences");
        setPreferences([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role, needsInterestSetup]);

  useEffect(() => {
    if (user?.role !== "student") {
      setPlanningChecked(true);
      return;
    }
    let active = true;
    const token = localStorage.getItem("learning_token");
    setPlanningChecked(false);
    getLearningProfile()
      .then((profile) => {
        if (!active || localStorage.getItem("learning_token") !== token) return;
        if (
          profile.needsPlanning === true &&
          ["", "home", "auth", "interests"].includes(pageFromPath(window.location.pathname))
        ) {
          navigatePage("planning", { replace: true });
        }
      })
      .catch(() => {
        /* A temporary profile failure must not trap the user before home. */
      })
      .finally(() => {
        if (active && localStorage.getItem("learning_token") === token) setPlanningChecked(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  const loginDone = (nextUser, token, authMode, needsInterestSelection, demoRole = "") => {
    setAuthNotice("");
    localStorage.setItem("learning_user", JSON.stringify(nextUser));
    if (token) localStorage.setItem("learning_token", token);
    setUser(nextUser);
    setPlanningChecked(nextUser.role !== "student");
    if (nextUser.role === "admin") {
      setNeedsInterestSetup(false);
      localStorage.removeItem("learning_needs_interest_setup");
      navigatePage("admin", { replace: true });
      return;
    }
    if (nextUser.role === "teacher") {
      setNeedsInterestSetup(false);
      localStorage.removeItem("learning_needs_interest_setup");
      navigatePage(demoRole === "teacher" ? "teacher" : "home", { replace: true });
      return;
    }
    if (authMode === "register" || needsInterestSelection) {
      setNeedsInterestSetup(true);
      localStorage.setItem("learning_needs_interest_setup", "1");
      localStorage.removeItem("learning_preferences");
      setPreferences([]);
      setSelectedSubject("软件工程");
      navigatePage("planning", { replace: true });
      return;
    }
    setNeedsInterestSetup(false);
    localStorage.removeItem("learning_needs_interest_setup");
    navigatePage("home", { replace: true });
  };

  const logout = () => {
    clearAuthStorage();
    setUser(null);
    setNeedsInterestSetup(false);
    setAuthNotice("");
    navigatePage("auth", { replace: true });
  };

  if (
    user?.role === "student" &&
    !planningChecked &&
    ["home", "auth", "interests"].includes(page)
  ) {
    return (
      <main className="planning-loading" role="status">
        <BrandMark />
        <p>正在准备你的学习空间…</p>
      </main>
    );
  }

  return (
    <div className="app-shell" ref={appShellRef} data-page={page}>
      {user && page !== "interests" && (
        <HeaderNav
          user={user}
          page={page}
          onNavigate={navigatePage}
          onLogout={logout}
          onUserChange={(updates) => {
            setUser((current) => {
              if (!current || Number(current.id) !== Number(updates.id)) return current;
              const next = { ...current, ...updates };
              localStorage.setItem("learning_user", JSON.stringify(next));
              return next;
            });
          }}
        />
      )}
      <AppErrorBoundary resetKey={`${user?.id}:${page}:${selectedCourseId}:${selectedLessonId}`}>
        <Suspense fallback={<PageLoading />}>
          {page === "auth" && <AuthPage onDone={loginDone} notice={authNotice} />}
          {user && ["planning", "interests"].includes(page) && (
            <LearningPlanningPage
              key={user.id}
              mode={planningMode}
              user={user}
              categoryTree={categoryTree}
              setPage={navigatePage}
              onLogout={logout}
              onFinish={({ answers, deferred, path }) => {
                if (!deferred && answers.subject) {
                  setPreferences([answers.subject]);
                  setSelectedSubject(answers.subject);
                  localStorage.setItem("learning_preferences", JSON.stringify([answers.subject]));
                }
                setNeedsInterestSetup(false);
                setPlanningChecked(true);
                localStorage.removeItem("learning_needs_interest_setup");
                navigatePage(path ? "learning" : "home", { replace: true });
              }}
            />
          )}
          {page === "home" && (
            <StudentHome
              user={user}
              resources={resources}
              setResources={setResources}
              resourceMeta={resourceMeta}
              setResourceMeta={setResourceMeta}
              preferences={preferences}
              catalogSubjects={catalogSubjects}
              categoryTree={categoryTree}
              platformCategories={platformCategories}
              setPage={navigatePage}
              setSelectedSubject={setSelectedSubject}
            />
          )}
          {page === "catalog" && (
            <StudentHome
              user={user}
              resources={resources}
              setResources={setResources}
              resourceMeta={resourceMeta}
              setResourceMeta={setResourceMeta}
              preferences={preferences}
              catalogSubjects={catalogSubjects}
              categoryTree={categoryTree}
              platformCategories={platformCategories}
              setPage={navigatePage}
              setSelectedSubject={setSelectedSubject}
            />
          )}
          {page === "graph" && (
            <LearningPathGraph key={user?.id} selection={graphSelection} setPage={navigatePage}>
              {graphSelection.mode === "knowledge" ? (
                <KnowledgeGraph
                  subject={graphSelection.subject}
                  categoryTree={categoryTree}
                  courseId={graphSelection.courseId}
                  lessonId={graphSelection.lessonId}
                  setSelectedSubject={setSelectedSubject}
                  setPage={navigatePage}
                />
              ) : (
                <PublicCourseGraph selection={graphSelection} setPage={navigatePage} />
              )}
            </LearningPathGraph>
          )}
          {page === "course" && (
            <CourseDetailPage
              courseId={selectedCourseId}
              user={user}
              fallbackCourse={resources.find(
                (item) => Number(item.id) === Number(selectedCourseId)
              )}
              setResources={setResources}
              setPage={navigatePage}
              setSelectedSubject={setSelectedSubject}
            />
          )}
          {page === "learn" && (
            <CourseLearningPage
              courseId={selectedCourseId}
              lessonId={selectedLessonId}
              setPage={navigatePage}
            />
          )}
          {page === "learning" && (
            <MyLearningPage
              user={user}
              setPage={navigatePage}
              setSelectedSubject={setSelectedSubject}
            />
          )}
          {page === "agents" && (
            <AgentsPage user={user} preferences={preferences} selection={monitoringSelection} setPage={navigatePage} />
          )}
          {page === "report" && <LearningReportPage key={user?.id} setPage={navigatePage} />}
          {page === "quiz" && <LessonQuizPage key={`${selectedCourseId}:${selectedLessonId}`} courseId={selectedCourseId} lessonId={selectedLessonId} setPage={navigatePage} />}
          {page === "messages" && <MessagesPage user={user} setPage={navigatePage} />}
          {page === "teacher" && (
            <TeacherDashboard
              resources={resources}
              setResources={setResources}
              setResourceMeta={setResourceMeta}
              categoryTree={categoryTree}
            />
          )}
          {page === "admin" && <AdminDashboard setPage={navigatePage} />}
        </Suspense>
      </AppErrorBoundary>
      {user &&
        ["student", "teacher"].includes(user.role) &&
        (page === "chat" || chatOpenedFor === user.id) && (
          <div key="agent-chat-host" hidden={page !== "chat"}>
            <AppErrorBoundary resetKey={user.id}>
              <Suspense fallback={<PageLoading />}>
                <AgentChatPage key={user.id} user={user} active={page === "chat"} />
              </Suspense>
            </AppErrorBoundary>
          </div>
        )}
    </div>
  );
}

const StudentHome = lazy(pageModules.home);

const AgentsPage = lazy(pageModules.agents);

const rootElement = document.getElementById("root");

const appRoot = window.__zhiduLearningRoot || createRoot(rootElement);

window.__zhiduLearningRoot = appRoot;

installClientDiagnostics();
appRoot.render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
