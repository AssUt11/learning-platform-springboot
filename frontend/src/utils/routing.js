export const pagePaths = {
  auth: "/login",
  home: "/home",
  planning: "/planning",
  catalog: "/catalog",
  graph: "/graph",
  learning: "/learning",
  agents: "/agents",
  report: "/report",
  quiz: "/quiz",
  messages: "/messages",
  chat: "/chat",
  teacher: "/teacher",
  admin: "/admin",
  interests: "/interests",
  course: "/course",
  learn: "/learn"
};

export const learnerPages = new Set([
  "home",
  "planning",
  "catalog",
  "graph",
  "learning",
  "agents",
  "report",
  "quiz",
  "messages",
  "chat",
  "course",
  "learn"
]);

export const teacherPages = new Set([...learnerPages, "teacher"]);

export function pageFromPath(pathname) {
  const normalized = String(pathname || "");
  if (/^\/course\/\d+\/?$/.test(normalized)) return "course";
  if (/^\/learn\/\d+\/\d+\/?$/.test(normalized)) return "learn";
  if (/^\/quiz\/\d+\/\d+\/?$/.test(normalized)) return "quiz";
  const page = normalized.replace(/^\/+/, "") || "";
  if (page === "login") return "auth";
  return pagePaths[page] ? page : "";
}

export function courseIdFromPath(pathname) {
  const match = String(pathname || "").match(/^\/(?:course|learn|quiz)\/(\d+)(?:\/\d+)?\/?$/);
  return match ? Number(match[1]) : null;
}

export function lessonIdFromPath(pathname) {
  const match = String(pathname || "").match(/^\/(?:learn|quiz)\/\d+\/(\d+)\/?$/);
  return match ? Number(match[1]) : null;
}

export function defaultPageForUser(savedUser, setupPending, routePage = "") {
  if (!savedUser) return "auth";
  if (!localStorage.getItem("learning_token")) return "auth";
  if (savedUser.role === "admin") return routePage === "course" ? "course" : "admin";
  if (savedUser.role === "teacher") return teacherPages.has(routePage) ? routePage : "home";
  if (setupPending && !learnerPages.has(routePage)) return "planning";
  return learnerPages.has(routePage) ? routePage : "home";
}

export function readStoredJson(key, fallbackValue) {
  const rawValue = localStorage.getItem(key);
  if (!rawValue) return fallbackValue;

  try {
    return JSON.parse(rawValue) ?? fallbackValue;
  } catch {
    localStorage.removeItem(key);
    return fallbackValue;
  }
}

export function readStoredUser() {
  const storedUser = readStoredJson("learning_user", null);
  return storedUser && typeof storedUser === "object" && !Array.isArray(storedUser)
    ? storedUser
    : null;
}

export function readStoredPreferences() {
  const storedPreferences = readStoredJson("learning_preferences", []);
  return Array.isArray(storedPreferences) ? storedPreferences : [];
}

export function readPlanningMode(search) {
  const mode = new URLSearchParams(search).get("mode");
  return ["classic", "personalized"].includes(mode) ? mode : "home";
}

export function readGraphSelection(search) {
  const params = new URLSearchParams(search);
  return {
    view: params.get("view") || "path",
    pathId: params.get("pathId"),
    courseId: params.get("courseId"),
    lessonId: params.get("lessonId"),
    topicId: params.get("topic"),
    mode: params.get("mode"),
    subject: params.get("subject"),
    categoryId: params.get("categoryId"),
    directionId: params.get("directionId"),
    learningStage: params.get("stage")
  };
}

export function readMonitoringSelection(search) {
  const params = new URLSearchParams(search);
  return { reportId: params.get("report") || null, tab: params.get("tab") === "history" ? "history" : "new" };
}
