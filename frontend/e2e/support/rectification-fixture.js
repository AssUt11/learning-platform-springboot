export async function setupLearningFlow(page) {
  const state = { completed: false, submitted: false, questions: [], failReport: false, reportRequests: [], failQuestion: false };
  const user = { id: 77, name: "验收学生", role: "student" };
  const courses = ["Java 语法入门", "面向对象与异常处理", "Spring Boot 入门", "接口实战"].map((title, i) => ({ id: i + 1, title, subject: "Java", type: "material", teacher: "林老师", learningStage: i < 2 ? "foundation" : "intermediate" }));
  await page.addInitScript(user => { localStorage.setItem("learning_user", JSON.stringify(user)); localStorage.setItem("learning_token", "rectification-fixture"); localStorage.setItem("learning_preferences", '["Java"]'); }, user);
  const quiz = () => ({ available: true, quizId: "flow-quiz", difficulty: "基础", submitted: state.submitted, answers: state.submitted ? [0, 0] : [], score: state.submitted ? 50 : null, questions: [{ stem: "异常处理的作用是什么？", options: ["处理异常流程", "声明变量", "排序", "循环"], ...(state.submitted ? { answer: 0, explanation: "异常处理用于恢复或报告异常。" } : {}) }, { stem: "finally 的用途是什么？", options: ["定义对象", "释放资源", "定义类型", "创建变量"], ...(state.submitted ? { answer: 1, explanation: "finally 可用于释放资源。" } : {}) }] });
  await page.route("**/api/**", async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/profile") data = user;
    else if (path === "/api/preferences") data = { subjects: ["Java"] };
    else if (path === "/api/categories") data = [{ id: 1, name: "软件工程", directions: [] }];
    else if (path === "/api/learning/profile") data = { needsPlanning: false, answers: { subject: "Java" } };
    else if (path === "/api/learning/planning/current") data = { profile: { answers: { subject: "Java 后端", dailyMinutes: 30 } }, path: { available: true, title: "Java 后端学习路线", pathId: "flow-plan", nodes: courses.map((course, i) => ({ id: `node-${i}`, courseId: course.id, nextLessonId: course.id * 10 + 1, title: course.title, progressPercent: i === 0 || (i === 1 && state.completed) ? 100 : i === 1 ? 35 : 0, learningState: i === 0 || (i === 1 && state.completed) ? "学习已完成" : i === 1 ? "继续学习" : "待学习" })), edges: [{ source: "node-0", target: "node-1", relation: "prerequisite" }], nextAction: { nodeId: state.completed ? "node-2" : "node-1", courseId: state.completed ? 3 : 2, lessonId: state.completed ? 31 : 21, title: state.completed ? "Spring Boot 入门" : "面向对象与异常处理", reason: "已具备 Java 基础，继续未完成课时。" } }, relatedCourses: [{ id: 5, title: "新发布的 Java 接口课程", reason: "与你选择的 Java 方向一致，已通过审核并发布。" }] };
    else if (path === "/api/learning/summary") data = { summary: {}, subjectProgress: [], resourceRecords: [], recentRecords: [] };
    else if (path === "/api/learning/resume") data = { available: false };
    else if (path === "/api/courses") data = { list: courses.filter(c => !url.searchParams.get("keyword") || c.title.includes(url.searchParams.get("keyword"))), total: 4, totalPages: 1 };
    else if (/^\/api\/courses\/\d+$/.test(path)) { const id = Number(path.split("/").at(-1)); data = { ...courses[id - 1], outline: { chapters: [{ id: 20, title: "异常处理", lessons: [{ id: id * 10 + 1, title: "异常处理与资源释放", lessonType: "article", contentText: "学习目标：理解异常处理。\n\n## 异常与恢复\n异常处理可以恢复和报告错误，finally 用于释放资源。" }] }] } }; }
    else if (path === "/api/learning/courses/2/progress") data = { totalLessons: 1, completedLessons: state.completed ? 1 : 0, progressPercent: state.completed ? 100 : 35, lessons: [{ lessonId: 21, completed: state.completed, progressPercent: state.completed ? 100 : 35 }] };
    else if (path === "/api/learning/lessons/21/progress") { const body = req.postDataJSON(); if (body.eventType === "completed") state.completed = true; data = { lessonId: 21, completed: state.completed, progressPercent: state.completed ? 100 : 35 }; }
    else if (path === "/api/courses/2/questions") { if (state.failQuestion) return route.fulfill({ status: 503, json: { code: 503, message: "老师提问服务暂不可用" } }); state.questions.push(req.postDataJSON()); data = { created: true }; }
    else if (path === "/api/practice/courses/2/lessons/21/latest") data = quiz();
    else if (path === "/api/practice/flow-quiz/submit") { state.submitted = true; data = quiz(); }
    else if (path === "/api/learning/report") {
      const days = Number(url.searchParams.get("days")); state.reportRequests.push(days);
      if (state.failReport) return route.fulfill({ status: 503, json: { code: 503, message: "记录暂时不可用" } });
      const topic = { lessonId: 21, courseId: 2, lessonTitle: "异常处理与资源释放", correct: 1, answered: 2, accuracy: 50, attempts: 1 };
      data = { period: days, startDate: "2026-11-28", endDate: "2026-12-04", updatedAt: "2026-12-04T08:00:00Z", totalSeconds: state.completed ? 600 : 0, activeDays: state.completed ? 1 : 0, completedLessons: state.completed ? 1 : 0, totalLessons: 1, completionRate: state.completed ? 100 : 0, correctAnswers: state.submitted ? 1 : 0, answeredQuestions: state.submitted ? 2 : 0, quizCount: state.submitted ? 1 : 0, accuracy: state.submitted ? 50 : null, trend: Array.from({ length: days }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, seconds: i === days - 1 && state.completed ? 600 : 0, quizCount: 0 })), courses: [{ courseId: 2, title: courses[1].title, totalLessons: 1, completedLessons: state.completed ? 1 : 0, completionRate: state.completed ? 100 : 0 }], weakTopics: state.submitted ? [topic] : [], suggestions: state.submitted ? [{ ...topic, title: "复习「异常处理与资源释放」", evidence: "本期最近1次相关测验答对 1/2 题，正确率 50%（复习阈值80%）。", action: "回看对应课时，再完成一次本节测验。" }] : [{ title: "继续完成一次测验后生成分析", evidence: "本期可分析逐题记录 0 题。", action: "完成一次测验。" }] };
    }
    else if (path.includes("/latest")) data = { available: false };
    else if (path === "/api/ai/models") data = { models: [] };
    return route.fulfill({ json: { code: 200, data } });
  });
  return state;
}
