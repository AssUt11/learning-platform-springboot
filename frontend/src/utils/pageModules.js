export const pageModules = {
  home: () => import("../components/CourseHomePage"),
  catalog: () => import("../components/CourseHomePage"),
  planning: () => import("../components/LearningPlannerPage"),
  graph: () => import("../components/LearningPathGraph"),
  publicGraph: () => import("../components/PublicCourseGraph"),
  knowledge: () => import("../pages/KnowledgeGraph"),
  course: () => import("../pages/CourseDetailPage"),
  learn: () => import("../components/CourseLearningPage"),
  learning: () => import("../pages/MyLearningPage"),
  agents: () => import("../components/MonitoringPage"),
  report: () => import("../pages/LearningReportPage"),
  quiz: () => import("../pages/LessonQuizPage"),
  messages: () => import("../pages/MessagesPage"),
  chat: () => import("../components/AgentChatPage"),
  teacher: () => import("../pages/TeacherDashboard"),
  admin: () => import("../pages/AdminDashboard")
};

export function prefetchPage(page) {
  if (navigator.connection?.saveData) return;
  pageModules[page]?.().catch(() => {
    /* Normal navigation provides retry UI. */
  });
}
