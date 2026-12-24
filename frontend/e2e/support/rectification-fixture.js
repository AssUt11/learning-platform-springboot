import { dashboardFixture } from "./dashboard-fixture";

export async function setupLearningFlow(page) {
  const state = {
    completed: false, submitted: false, answers: [0, 0], questions: [], failReport: false, reportRequests: [], failQuestion: false,
    reinforcementRequests: 0, reinforcementAnswers: null, failReinforcement: false
  };
  const user = { id: 77, name: "验收学生", role: "student" };
  const courses = ["Java 语法入门", "面向对象与异常处理", "Spring Boot 入门", "接口实战"].map((title, i) => ({ id: i + 1, title, subject: "Java", type: "material", teacher: "林老师", learningStage: i < 2 ? "foundation" : "intermediate" }));
  await page.addInitScript(user => { localStorage.setItem("learning_user", JSON.stringify(user)); localStorage.setItem("learning_token", "rectification-fixture"); localStorage.setItem("learning_preferences", '["Java"]'); }, user);
  const gradedQuestions = [
    { stem: "异常处理的作用是什么？", options: ["处理异常流程", "声明变量", "排序", "循环"], answer: 0, knowledgePoints: ["异常处理"], explanation: "异常处理用于恢复或报告异常。" },
    { stem: "finally 的用途是什么？", options: ["定义对象", "释放资源", "定义类型", "创建变量"], answer: 1, knowledgePoints: ["finally"], explanation: "finally 可用于释放资源。" }
  ];
  const quiz = () => {
    const wrong = gradedQuestions.filter((question, index) => question.answer !== state.answers[index]);
    return {
      available: true, quizId: "flow-quiz", difficulty: "基础", submitted: state.submitted,
      questions: state.submitted ? gradedQuestions : gradedQuestions.map(({ stem, options }) => ({ stem, options })),
      ...(state.submitted && { answers: state.answers, score: 100 - 50 * wrong.length, wrongKnowledgePoints: wrong.flatMap(question => question.knowledgePoints) })
    };
  };
  const reinforced = () => state.reinforcementAnswers?.[0] === 2;
  const followup = () => ({
    available: true, quizId: "followup-quiz", difficulty: "基础", submitted: !!state.reinforcementAnswers,
    questions: [{ stem: "文件读取结束后，哪个语句块适合关闭文件？", options: ["if", "throw", "finally", "else"],
      ...(state.reinforcementAnswers && { answer: 2, explanation: "在 finally 中关闭文件。", knowledgePoints: ["finally"] }) }],
    ...(state.reinforcementAnswers && { answers: state.reinforcementAnswers, score: reinforced() ? 100 : 0 })
  });
  await page.route("**/api/**", async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/profile") data = user;
    else if (path === "/api/preferences") data = { subjects: ["Java"] };
    else if (path === "/api/categories") data = [{ id: 1, name: "软件工程", directions: [] }];
    else if (path === "/api/learning/profile") data = { needsPlanning: false, answers: { subject: "Java" } };
    else if (path === "/api/learning/planning/current") {
      const secondState = state.submitted && quiz().score < 100 && !reinforced() ? "needs_review"
        : !state.completed ? "learning" : state.submitted ? "completed" : "pending_quiz";
      const nextIndex = secondState === "completed" ? 2 : 1;
      const nodes = courses.map((course, i) => ({
        id: "node-" + i, courseId: course.id, nextLessonId: course.id * 10 + 1, title: course.title,
        progressPercent: i === 0 || (i === 1 && state.completed) ? 100 : i === 1 ? 35 : 0,
        nodeState: i === 0 ? "completed" : i === 1 ? secondState : "not_started"
      }));
      data = {
        profile: { answers: { subject: "Java 后端", dailyMinutes: 30 } },
        path: {
          available: true, title: "Java 后端学习路线", pathId: "flow-plan", nodes,
          edges: [{ source: "node-0", target: "node-1", relation: "prerequisite" }],
          nextAction: { ...nodes[nextIndex], nodeId: nodes[nextIndex].id, lessonId: nodes[nextIndex].nextLessonId }
        },
        relatedCourses: [{ id: 5, title: "新发布的 Java 接口课程", reason: "与你选择的 Java 方向一致，已通过审核并发布。" }]
      };
    }
    else if (path === "/api/learning/summary") data = { summary: {}, subjectProgress: [], resourceRecords: [], recentRecords: [] };
    else if (path === "/api/learning/resume") data = { available: false };
    else if (path === "/api/courses") data = { list: courses.filter(c => !url.searchParams.get("keyword") || c.title.includes(url.searchParams.get("keyword"))), total: 4, totalPages: 1 };
    else if (/^\/api\/courses\/\d+$/.test(path)) { const id = Number(path.split("/").at(-1)); data = { ...courses[id - 1], outline: { chapters: [{ id: 20, title: "异常处理", lessons: [{ id: id * 10 + 1, title: "异常处理与资源释放", lessonType: "article", contentText: "学习目标：理解异常处理。\n\n## 异常与恢复\n异常处理可以恢复和报告错误，finally 用于释放资源。" }] }] } }; }
    else if (path === "/api/learning/courses/2/progress") data = { totalLessons: 1, completedLessons: state.completed ? 1 : 0, progressPercent: state.completed ? 100 : 35, lessons: [{ lessonId: 21, completed: state.completed, progressPercent: state.completed ? 100 : 35 }] };
    else if (path === "/api/learning/lessons/21/progress") { const body = req.postDataJSON(); if (body.eventType === "completed") state.completed = true; data = { lessonId: 21, completed: state.completed, progressPercent: state.completed ? 100 : 35 }; }
    else if (path === "/api/courses/2/questions") { if (state.failQuestion) return route.fulfill({ status: 503, json: { code: 503, message: "老师提问服务暂不可用" } }); state.questions.push(req.postDataJSON()); data = { created: true }; }
    else if (path === "/api/practice/courses/2/lessons/21/latest") data = quiz();
    else if (path === "/api/practice/flow-quiz/submit" && req.method() === "POST") {
      state.answers = req.postDataJSON().answers;
      state.submitted = true;
      data = quiz();
    } else if (path === "/api/practice/courses/2/lessons/21/reinforcement") {
      const pending = state.submitted && !reinforced() && quiz().score < 100;
      data = {
        eligible: pending, sourceQuizId: "flow-quiz", knowledgePoints: pending ? quiz().wrongKnowledgePoints : [],
        reason: pending ? "仅根据本节测验尚未巩固的错题出题。" : "本次无待强化知识点",
        quiz: state.reinforcementRequests && !state.failReinforcement ? followup() : null
      };
    } else if (path === "/api/practice/courses/2/lessons/21/reinforcement/generate" && req.method() === "POST") {
      state.reinforcementRequests++;
      if (state.failReinforcement) return route.fulfill({ status: 503, json: { code: 503, message: "强化出题暂不可用" } });
      data = followup();
    } else if (path === "/api/practice/followup-quiz/submit" && req.method() === "POST") {
      state.reinforcementAnswers = req.postDataJSON().answers;
      data = followup();
    }
    else if (path === "/api/learning/report" || path === "/api/learning/dashboard") {
      const days = Number(url.searchParams.get("days")); state.reportRequests.push(days);
      if (state.failReport) return route.fulfill({ status: 503, json: { code: 503, message: "记录暂时不可用" } });
      const topic = { lessonId: 21, courseId: 2, lessonTitle: "异常处理与资源释放", correct: 1, answered: 2, accuracy: 50, attempts: 1 };
      data = { period: days, startDate: "2026-11-28", endDate: "2026-12-04", updatedAt: "2026-12-04T08:00:00Z", totalSeconds: state.completed ? 600 : 0, activeDays: state.completed ? 1 : 0, completedLessons: state.completed ? 1 : 0, totalLessons: 1, completionRate: state.completed ? 100 : 0, correctAnswers: state.submitted ? 1 : 0, answeredQuestions: state.submitted ? 2 : 0, quizCount: state.submitted ? 1 : 0, accuracy: state.submitted ? 50 : null, trend: Array.from({ length: days }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, seconds: i === days - 1 && state.completed ? 600 : 0, quizCount: 0 })), courses: [{ courseId: 2, title: courses[1].title, totalLessons: 1, completedLessons: state.completed ? 1 : 0, completionRate: state.completed ? 100 : 0 }], weakTopics: state.submitted ? [topic] : [], suggestions: state.submitted ? [{ ...topic, title: "复习「异常处理与资源释放」", evidence: "本期最近1次相关测验答对 1/2 题，正确率 50%（复习阈值80%）。", action: "回看对应课时，再完成一次本节测验。" }] : [{ title: "继续完成一次测验后生成分析", evidence: "本期可分析逐题记录 0 题。", action: "完成一次测验。" }] };
      if (state.submitted) {
        const latest = state.reinforcementAnswers ? followup() : quiz();
        data.recentQuiz = {
          courseId: 2, lessonId: 21, lessonTitle: topic.lessonTitle, score: latest.score, submittedAt: "2026-12-04T08:00:00Z",
          answered: latest.answers.length, correct: latest.answers.length * latest.score / 100, scope: state.reinforcementAnswers ? "reinforcement" : "lesson"
        };
        data.answeredQuestions = state.reinforcementAnswers ? 3 : 2;
        data.correctAnswers = quiz().score / 50 + (reinforced() ? 1 : 0);
        data.accuracy = Math.round(data.correctAnswers / data.answeredQuestions * 100);
        data.quizCount = state.reinforcementAnswers ? 2 : 1;
      }
      data.averageScore = state.submitted ? state.reinforcementAnswers ? 75 : quiz().score : null;
      data.validQuizCount = data.quizCount;
      data.timeBySubject = state.completed ? [{ name: "Java", seconds: 600 }] : [];
      data.diagnosis = data.suggestions.map(item => item.evidence).join("\n");
      data.trend = Array.from({ length: days }, (_, i) => ({ date: new Date(Date.UTC(2026,11,4-days+1+i)).toISOString().slice(0,10), seconds: i === days-1 && state.completed ? 600 : 0, quizCount: i === days-1 ? data.quizCount : 0, answeredQuestions: i === days-1 ? data.answeredQuestions : 0, correctAnswers: i === days-1 ? data.correctAnswers : 0, accuracy: i === days-1 ? data.accuracy : null, score: i === days-1 ? data.averageScore : null }));
      data.learningQuality = { version: 1, legacy: false, dimensions: [["assessmentScore","测验得分",data.averageScore,"分"],["questionAccuracy","答题正确率",data.accuracy,"%"],["topicAttainment","知识点达标率",null,"%"],["answerCompletion","作答完整度",state.submitted ? 100 : null,"%"],["scoreStability","测验稳定度",null,"分"],["learningActivity","学习活跃率",state.completed ? Math.round(100/days*10)/10 : 0,"%"]].map(([key,label,value,unit]) => ({key,label,value,unit,evidence: value == null ? "样本不足，暂不推断。" : "依据本期真实学习与作答记录。"})) };
    }
    else if (path.includes("/latest")) data = { available: false };
    else if (path === "/api/ai/models") data = { models: [] };
    if (path === "/api/learning/dashboard") data = dashboardFixture(data);
    return route.fulfill({ json: { code: 200, data } });
  });
  return state;
}
