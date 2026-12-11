const names = ["数据类型与变量", "面向对象", "继承", "多态", "封装", "异常处理", "集合框架", "接口"];
const ids = names.map(name => `software_engineering/java/${name}`);

export async function setupCurriculum(page, { available = true, fail = false, courseCards = false, extraCourses = [], associatedCourses = [], extraRelations = [] } = {}) {
  const state = { writes: [], generationCalls: 0, failed: fail };
  const lessons = names.flatMap((name, index) => [0, 1].map(type => ({ lessonId: 101 + index * 2 + type, courseId: 12, title: `${name} · ${type ? "讲解视频" : "图文精讲"}`, lessonType: type ? "video" : "article", chapterId: 10 + Math.floor(index / 2), chapterTitle: `第${Math.floor(index / 2) + 1}章`, durationSeconds: 600, progressPercent: index === 0 ? 100 : 0, completed: index === 0, quizScore: index === 0 ? 90 : index === 3 && type === 0 ? 50 : null, topicIds: [ids[index]] })));
  const path = { available, pathId: "linked-path", title: "Java 学习规划", summary: "先补齐面向对象，再学习接口。", nodes: [{ id: "step-1", title: "补全面向对象系统分析与设计", courseId: 12, goal: "理解对象与继承", order: 1 }], links: [], createdAt: "2026-11-15T00:00:00Z", source: "neo4j", neo4jSynced: true };
  const course = { id: 12, title: "面向对象系统分析与设计", subject: "Java", directionName: "Java", categoryName: "软件工程", type: "video", description: "课程知识图谱验证材料。", teacher: "课程教师", outline: { chapters: [0, 1, 2, 3].map(index => ({ id: index + 10, title: `第${index + 1}章`, lessons: lessons.filter(lesson => lesson.chapterId === index + 10).map(lesson => ({ ...lesson, id: lesson.lessonId, contentText: "面向对象通过类描述对象的属性与行为，继承用于复用已有定义。" })) })) } };
  const other = { courseId: 13, title: "Java 应用实践", categoryName: "软件工程", directionName: "Java", learningStage: "intermediate", lessons: [], completedLessons: 0, totalLessons: 0, progressPercent: 0, inPlan: false };
  const map = focus => ({ version: 1, path: { ...path, available }, focusCourseId: focus || (available ? 12 : null), updatedAt: "2026-11-15T00:01:00Z", graphAvailable: true, graphRelationCount: 4, availableCourses: [{ courseId: 12, title: course.title }, other], courses: !available && !focus ? [] : [{ courseId: 12, title: course.title, categoryName: "软件工程", directionName: "Java", learningStage: "foundation", inPlan: true, totalLessons: lessons.length, completedLessons: lessons.filter(lesson => lesson.completed).length, progressPercent: Math.round(lessons.reduce((sum, lesson) => sum + lesson.progressPercent, 0) / lessons.length), lessons }, ...(focus === 13 ? [other] : [])], topics: names.map((name, index) => { const targets = lessons.filter(lesson => lesson.topicIds.includes(ids[index])); const progress = targets.reduce((sum, lesson) => sum + lesson.progressPercent, 0) / targets.length; const scores = targets.map(lesson => lesson.quizScore).filter(score => score != null); return { id: ids[index], title: name, categoryName: "软件工程", directionName: "Java", learningStage: "foundation", courseIds: [12], lessonIds: targets.map(lesson => lesson.lessonId), progressPercent: progress, quizScore: scores.length ? Math.min(...scores) : null, testedLessons: scores.length, state: scores.some(score => score < 80) ? "review" : progress === 100 ? "mastered" : progress > 0 ? "learning" : "not_started" }; }), relations: [[0, 1], [1, 2], [2, 3], [1, 4]].map(([source, target]) => ({ source: ids[source], target: ids[target], type: "PREREQUISITE_OF", sourceType: "neo4j", sourceReference: "课程先修大纲" })), recommendation: { topicId: ids[1], courseId: 12, lessonId: 103, title: "继续学习：面向对象 · 图文精讲", reason: "前置变量知识已完成，从未完成课时继续。", kind: "learn" }, unmappedSteps: [] });
  await page.addInitScript(() => { localStorage.setItem("learning_user", JSON.stringify({ id: 7, name: "图谱学习验证", role: "student" })); localStorage.setItem("learning_token", "curriculum-fixture"); });
  await page.route("**/api/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const pathName = url.pathname;
    if (!pathName.startsWith("/api/")) return route.continue();
    let data = {};
    if (pathName === "/api/preferences") data = { subjects: ["Java"] };
    if (pathName === "/api/learning/profile") data = { needsPlanning: false };
    if (pathName === "/api/categories") data = [];
    if (pathName === "/api/learning/knowledge-map") {
      if (state.failed) return route.fulfill({ status: 503, json: { code: 503, message: "课程知识关联暂不可用" } });
      data = map(Number(url.searchParams.get("courseId")) || null);
      data.relations.push(...extraRelations);
      if (courseCards) {
        const third = { ...other, courseId: 14, title: "Java 并发练习", learningStage: "advanced" };
        const fourth = { ...other, courseId: 15, title: "Java 语法基础", learningStage: "foundation" };
        const cards = [data.courses.find(course => course.courseId === 12), other, third, ...(data.focusCourseId === 13 ? [fourth] : [])].filter(Boolean);
        data.availableCourses = [cards[0], other, third, fourth].map(({courseId,title}) => ({courseId,title}));
        // Simulate the old focus-first response; the client should still keep the catalogue order.
        data.courses = [...cards.filter(course => course.courseId === data.focusCourseId), ...cards.filter(course => course.courseId !== data.focusCourseId)];
      }
      data.availableCourses.push(...extraCourses, ...associatedCourses.map(({ courseId, title }) => ({ courseId, title })));
      data.courses.push(...associatedCourses);
    }
    if (pathName === "/api/courses/12") data = course;
    if (pathName === "/api/learning/courses/12/progress") data = { totalLessons: lessons.length, completedLessons: lessons.filter(lesson => lesson.completed).length, progressPercent: Math.round(lessons.reduce((sum, lesson) => sum + lesson.progressPercent, 0) / lessons.length), lessons };
    if (/\/api\/learning\/lessons\/\d+\/playback$/.test(pathName)) data = { status: "article", lessonType: "article", contentText: "面向对象通过类描述属性与行为。", assets: [] };
    if (request.method() === "PUT" && /\/api\/learning\/lessons\/\d+\/progress$/.test(pathName)) {
      const input = request.postDataJSON();
      const lesson = lessons.find(item => item.lessonId === Number(pathName.split("/")[4]));
      state.writes.push(input);
      if (input.eventType === "completed") { lesson.completed = true; lesson.progressPercent = 100; }
      data = lesson;
    }
    if (request.method() === "POST" && pathName.startsWith("/api/practice/")) state.generationCalls++;
    await route.fulfill({ json: { code: 200, data } });
  });
  return state;
}
