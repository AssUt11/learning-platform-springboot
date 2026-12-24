export const taskId = number => `83d54210-3162-4b04-9baf-${String(number).padStart(12, "0")}`;
export const importId = "5cb1d388-0d13-4b67-86e8-7992be1f7207";
export const student = { id: 41, name: "陈同学", role: "student" };
export const report = () => ({
  summary: "课程学习保持连续，事务隔离相关题目仍需巩固。建议复习讲义后进行针对性练习。",
  metrics: { courseCount: 3, completedCourses: 1, averageProgress: 60, activeDays: 5, studyMinutes: 165, assessmentCount: 4, averageScore: 72.5 },
  learningQuality: { version: 1, legacy: false, questionCount: 40, answeredCount: 40, correctCount: 29, assessmentCount: 4, passedAssessmentCount: 1, dimensions: [
    { key: "assessmentScore", label: "测验得分", value: 72.5, unit: "分", evidence: "4 次有效测验平均成绩。", formula: "有效测验总得分 ÷ 测验次数" },
    { key: "questionAccuracy", label: "答题正确率", value: 72.5, unit: "%", evidence: "答对 29/40 题。", formula: "答对题数 ÷ 有效题数 × 100" },
    { key: "topicAttainment", label: "知识点达标率", value: 0, unit: "%", evidence: "至少 3 题的知识项中，0/1 项达到 80%。", formula: "达标知识项 ÷ 有效知识项 × 100" },
    { key: "answerCompletion", label: "作答完整度", value: 100, unit: "%", evidence: "已作答 40/40 题。", formula: "有效作答题数 ÷ 有效题数 × 100" },
    { key: "scoreStability", label: "测验稳定度", value: 64.3, unit: "分", evidence: "4 次测验标准差为 17.9；稳定不代表成绩优秀。", formula: "max(0, 100 − 2 × 成绩标准差)" },
    { key: "learningActivity", label: "学习活跃率", value: 71.4, unit: "%", evidence: "平台可观测的 7 天中有 5 天活跃。", formula: "有活动日期数 ÷ 可观测天数 × 100" }
  ] },
  courses: [{ id: 12, title: "数据库系统基础", progressPercent: 80, completedLessons: 8, totalLessons: 10, source: "platform" }, { id: 13, title: "Java 程序设计", progressPercent: 100, completedLessons: 6, totalLessons: 6, source: "platform" }, { id: 14, title: "计算机网络", progressPercent: 0, completedLessons: 0, totalLessons: 8, source: "platform" }],
  trend: [{ date: "2026-11-07", minutes: 20, score: 50 }, { date: "2026-11-08", minutes: 35, score: 70 }, { date: "2026-11-09", minutes: null, score: null }, { date: "2026-11-10", minutes: 30, score: 70 }, { date: "2026-11-11", minutes: 45, score: 100 }, { date: "2026-11-12", minutes: 35, score: null }],
  completion: [{ name: "已完成", value: 1 }, { name: "学习中", value: 1 }, { name: "未开始", value: 1 }],
  weakTopics: [{ title: "事务隔离", accuracy: 50, questionCount: 4, reason: "最近 4 道相关题中有 2 道答错。" }],
  recommendations: [{ title: "复习事务隔离讲义", reason: "先核对并发读取的案例，再完成基础巩固练习。", courseId: 12, lessonId: 35 }],
  diagnosis: "并发情境下的隔离级别需要结合例题复习。", plan: "核对四种隔离级别，再完成针对性测验。", conclusion: "保持学习节奏，以测验检验复习效果。", dataNotes: ["仅统计当前周期可核对的记录。", "11 月 9 日没有时长记录，保留空缺。"]
});
export const makeTask = (extra = {}) => ({ id: taskId(901), modelId: "default", model: "合成测试模型", sequence: 3, status: "running", studentId: 41, studentName: "陈同学", startDate: "2026-11-01", endDate: "2026-11-13", source: "platform", createdAt: "2026-11-13T08:00:00", steps: [{ id: "collection", title: "数据整理智能体", status: "completed", summary: "已核对 3 门课程", content: "来自当前学生的课程与测验记录。" }, { id: "diagnosis", title: "学情诊断智能体", status: "running", summary: "正在分析课程与测验表现" }, { id: "planning", title: "学习规划智能体", status: "pending" }, { id: "report", title: "报告生成与核验", status: "pending" }], report: null, ...extra });
export const completeTask = (task, output = report()) => ({ ...task, status: "completed", report: output, downloadUrl: `/api/monitoring/tasks/${task.id}/download`, steps: task.steps.map(step => ({ ...step, status: "completed", summary: step.id === "collection" ? "已核对 3 门课程" : "结果已保存" })) });
export const navigate = async (page, label) => {
  if (label === "学情监测") {
    await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "学情分析", exact: true }).click();
    await page.getByRole("button", { name: "AI 深度分析", exact: true }).click();
    return;
  }
  const nav = page.getByRole("navigation", { name: "主导航" });
  await nav.getByRole("button", { name: label, exact: true }).click();
};

export async function setupMonitoring(page, { role = "student", tasks = [], badImport = false, external = false } = {}) {
  const state = { user: role === "teacher" ? { id: 7, name: "李老师", role } : student, tasks, creates: [], retries: 0, uploads: 0, confirms: 0, downloads: 0, holdRead: false, pendingTaskRead: null, imported: null };
  await page.addInitScript(user => {
    if (sessionStorage.getItem("monitoring-fixture")) return;
    sessionStorage.setItem("monitoring-fixture", "1"); localStorage.setItem("learning_user", JSON.stringify(user)); localStorage.setItem("learning_token", `monitoring-${user.id}`); localStorage.setItem("learning_preferences", JSON.stringify(["Java"]));
  }, state.user);
  const visible = () => state.tasks.filter(task => state.user.role === "teacher" || String(task.studentId) === String(state.user.id));
  await page.route("**/api/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/profile") data = state.user;
    else if (path === "/api/ai/models") data = { models: [{ id: "default", label: "演示模型", available: true, status: "ready", canStart: false }], defaultId: "default", enabled: true };
    else if (path === "/api/preferences") data = { subjects: ["Java"] };
    else if (path === "/api/categories") data = [];
    else if (path === "/api/courses") data = { list: [], total: 0, totalPages: 1 };
    else if (path === "/api/monitoring/options") data = { students: [{ id: state.user.role === "teacher" ? 41 : state.user.id, name: state.user.role === "teacher" ? "陈同学" : state.user.name }], imports: state.imported?.status === "confirmed" ? [state.imported] : [] };
    else if (path === "/api/monitoring/tasks" && req.method() === "GET") data = { tasks: visible() };
    else if (path === "/api/monitoring/tasks" && req.method() === "POST") { const body = req.postDataJSON(); state.creates.push(body); const task = makeTask({ id: taskId(900 + state.creates.length), ...body, studentName: external ? "周同学" : "陈同学" }); state.tasks = [task, ...state.tasks]; data = task; }
    else if (/^\/api\/monitoring\/tasks\/[a-f0-9-]+$/.test(path)) { data = visible().find(task => String(task.id) === path.split("/").at(-1)); if (state.holdRead) { const snapshot = data; state.pendingTaskRead = () => route.fulfill({ json: { code: 200, data: snapshot } }); return; } }
    else if (/\/monitoring\/tasks\/[a-f0-9-]+\/retry$/.test(path)) { state.retries++; const id = path.split("/").at(-2); state.tasks = state.tasks.map(task => String(task.id) === id ? { ...task, status: "running", error: null, steps: task.steps.map(step => step.status === "failed" ? { ...step, status: "running" } : step) } : task); data = state.tasks.find(task => String(task.id) === id); }
    else if (/\/monitoring\/tasks\/[a-f0-9-]+\/download$/.test(path)) { state.downloads++; return route.fulfill({ contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", body: Buffer.from("UEsDBBQAAAAIAK9rbl33VP4j2QAAAGQBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbJWQu1LDMBBFf0WjlrHWUDAMYzsFjxIowgfsyGtbg16jVUL4e9YJSZGOUrpn75G22xyCV3sq7FLs9a1ptaJo0+ji3OvP7WvzoDdDt/3JxErQyL1eas2PAGwXCsgmZYqSTKkErHIsM2S0XzgT3LXtPdgUK8Xa1LVDD90zTbjzVb0c5PqkLeRZq6cTuLp6jTl7Z7FKDvs4XlmaP4ORySPDi8t8I4CGoXuX/xQ3kvrAUt8wSB18pzLCmOwuiMKs4L98aZqcpcv82pZLssQsiwreXJKALp7fAce1Db9QSwMEFAAAAAgAr2tuXTZX3tyiAAAAGAEAAAsAAABfcmVscy8ucmVsc43POw7CMAwG4KtE3qkLA0KoaReE1BWVA0SJm0Y0DyXhdXsyMFDEwGj792e56R52ZjeKyXjHYV3VwMhJr4zTHM7DcbWDrm1ONItcEmkyIbGy4hKHKeewR0xyIitS5QO5Mhl9tCKXMmoMQl6EJtzU9RbjpwFLk/WKQ+zVGtjwDPSP7cfRSDp4ebXk8o8TX4kii6gpc7j7qFC921VhAdsGFy+2L1BLAwQUAAAACACva25d0t4l0bgAAADbAAAAEQAAAHdvcmQvZG9jdW1lbnQueG1ss7GvyM1RKEstKs7Mz7NVMtQzUFJIzUvOT8nMS7dVCg1x07VQsrezKbdKyU8uzU3NK1EAqs8rtiq3VcooKSmw0tcvTs5IzU0s1ssvSM0DyqXlF+UmlgC5Ren65flFKQVF+cmpxcVA43Jz9I0MDMz0cxMz85RARiblp1SC6AIQUQQiSuyeTuh41jHhyY7uF3v3Pl068fmuZc8WbH+yr9tGHyQLIovAJFhPcWpySUCRPlgAYpg+wqF2AFBLAQIUABQAAAAIAK9rbl33VP4j2QAAAGQBAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQAFAAAAAgAr2tuXTZX3tyiAAAAGAEAAAsAAAAAAAAAAAAAAIABCgEAAF9yZWxzLy5yZWxzUEsBAhQAFAAAAAgAr2tuXdLeJdG4AAAA2wAAABEAAAAAAAAAAAAAAIAB1QEAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAADAAMAuQAAALwCAAAAAA==", "base64") }); }
    else if (path === "/api/monitoring/imports") { state.uploads++; data = state.imported = { id: importId, fileName: "学习明细.csv、教师评语.txt", status: "preview", rowCount: 1, rows: [{ studentKey: "ST-902", studentName: external ? "周同学" : "陈同学", courseTitle: "数据库系统基础", date: "2026-11-12", minutes: 35, progress: 80, score: 70 }], students: [{ id: external ? "external:ST-902" : 41, name: external ? "周同学" : "陈同学", external }], issues: badImport ? ["第 2 行成绩超过满分，请修正后重新上传。"] : [], canConfirm: !badImport, notes: "上传材料单独保留来源。" }; }
    else if (path === `/api/monitoring/imports/${importId}/confirm`) { state.confirms++; data = state.imported = { ...state.imported, status: "confirmed" }; }
    else if (path === "/api/auth/login") { state.user = { id: 42, name: "另一学生", role: "student" }; return route.fulfill({ json: { user: state.user, token: "monitoring-42", needsInterestSelection: false } }); }
    await route.fulfill({ json: { code: 200, data } });
  });
  await page.goto("/agents");
  return state;
}
