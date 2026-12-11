import { expect, test } from "@playwright/test";

const questions = [
  { stem: "事务用于保证什么？", options: ["一致性", "字体大小", "页面宽度", "图片颜色"], answer: 0, explanation: "事务将相关变更组织为整体。", reference: "事务用于保证一致性。" },
  { stem: "索引用于改善哪项性能？", options: ["图片渲染", "数据查找", "语音播放", "文本排版"], answer: 1, explanation: "索引可以减少查找扫描。", reference: "索引用于改善数据查找。" }
];

async function setup(page, { complete = false, pendingVideos = 0, failLoad = false, temporaryVideo = false, generateDelay = 0, batch = false, open = true } = {}) {
  const state = { complete, pendingVideos, failLoad, quiz: null, quizzes: {}, scopeKey: "normal:", best: {}, generated: [], submitted: [], videoSaves: [], activeQuestions: questions, bodies: [], generation: null, finish: false, failBatch: false, retries: 0 };
  const stages = ["基础", "巩固", "进阶"];
  const publicQuiz = () => state.quiz && { ...state.quiz, questions: state.activeQuestions.map(q => state.quiz.submitted ? q : { stem: q.stem, options: q.options }), ...(batch ? { personalization: state.generation?.personalization } : {}) };
  const assessment = () => {
    if (batch && state.generation) {
      state.generation.status = state.failBatch ? "failed" : state.finish ? "completed" : "running";
      if (state.failBatch) state.generation.error = "模型暂时不可用，已保留通过校验的题目。";
      if (state.finish && !state.quiz && `${state.generation.mode}:${state.generation.chapterId || ""}` === state.scopeKey) {
        state.generation.completedQuestions = state.generation.questionCount;
        state.activeQuestions = Array.from({ length: state.generation.questionCount }, (_, index) => ({ ...questions[index % 2], stem: `情境 ${index + 1}：${questions[index % 2].stem}` }));
        state.quiz = { available: true, quizId: `quiz-${state.generated.length}`, difficulty: state.generation.difficulty, submitted: false, scope: "course", answers: [], mode: state.generation.mode };
        state.quizzes[state.scopeKey] = state.quiz;
      }
    }
    const nextDifficulty = stages.find(name => (state.best[name] ?? -1) < 80) || "进阶";
    return {
      totalLessons: state.scopeKey.endsWith(":2") ? 1 : state.scopeKey.endsWith(":1") ? 2 : 3, completedLessons: state.complete ? 2 : 0, pendingVideos: state.pendingVideos,
      unlocked: true, nextDifficulty, generating: batch && state.generation && ["queued", "running"].includes(state.generation.status),
      scopeLabel: state.scopeKey.endsWith(":2") ? "查询优化" : state.scopeKey.endsWith(":1") ? "事务与索引" : "整门课程",
      chapters: [{ id: 1, title: "事务与索引", lessonCount: 2 }, { id: 2, title: "查询优化", lessonCount: 1 }],
      stages: stages.map(difficulty => ({ difficulty, unlocked: true, passed: state.best[difficulty] >= 80, bestScore: state.best[difficulty] ?? null })),
      quiz: publicQuiz(), ...(batch ? { generation: state.generation } : {})
    };
  };
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 51, name: "课程测试学生", role: "student" }));
    localStorage.setItem("learning_token", "course-assessment-token");
    localStorage.setItem("learning_preferences", JSON.stringify(["数据库"]));
  });
  await page.route("**/api/**", async route => {
    const req = route.request();
    const url = new URL(req.url()), path = url.pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/courses/12") data = {
      id: 12, title: "数据库：视频与图文学习", subject: "数据库",
      outline: { chapters: [{ id: 1, title: "事务与索引", lessons: [
        { id: 34, title: "事务视频", lessonType: "video", durationSeconds: 106, assets: temporaryVideo ? [{ id: 9, assetType: "video", fileName: "临时演示视频 A.mp4", transcodingStatus: "ready" }] : [] },
        { id: 35, title: "事务与索引精讲", lessonType: "article", contentText: "学习目标：理解事务与索引。\n\n## 学习脉络\n流程图：定义事务 → 观察执行 → 核对结果\n\n## 分步案例\n事务用于保证一致性。索引用于改善数据查找。\n\n## 从基础到进阶\n基础：识别事务。巩固：选择索引。进阶：分析并发。" }
      ] }, { id: 2, title: "查询优化", lessons: [{ id: 36, title: "查询计划", lessonType: "article", contentText: "查询计划用于检查数据库如何执行查询。索引可减少扫描范围。" }] }] }
    };
    else if (path === "/api/learning/courses/12/progress") data = {
      totalLessons: 2, completedLessons: state.complete ? 2 : 1, progressPercent: state.complete ? 100 : 50,
      lessons: [{ lessonId: 34, completed: true, progressPercent: 100 }, { lessonId: 35, completed: state.complete, progressPercent: state.complete ? 100 : 0 }]
    };
    else if (path === "/api/learning/lessons/34/playback") data = { lessonId: 34, assetId: 9, playable: true, videoUrl: "/recording-fixture.mp4" };
    else if (path === "/api/learning/lessons/34/progress") {
      const body = req.postDataJSON();
      state.videoSaves.push(body);
      data = { lessonId: 34, completed: body.positionSeconds >= 106, progressPercent: Math.min(100, Math.floor(body.positionSeconds / 106 * 100)) };
    } else if (path === "/api/learning/lessons/35/progress") {
      const body = req.postDataJSON();
      if (body.eventType === "completed") state.complete = true;
      data = { lessonId: 35, completed: state.complete, progressPercent: state.complete ? 100 : 1 };
    } else if (path === "/api/practice/courses/12/assessment") {
      if (state.failLoad) return route.fulfill({ status: 503, json: { code: 503, message: "测试状态读取失败" } });
      state.scopeKey = `${url.searchParams.get("mode") || "adaptive"}:${url.searchParams.get("chapterId") || ""}`;
      state.quiz = state.quizzes[state.scopeKey] || null;
      data = assessment();
    } else if (path === "/api/practice/courses/12/assessment/generate") {
      const body = req.postDataJSON(); const { difficulty } = body;
      state.bodies.push(body);
      if (generateDelay) await new Promise(resolve => setTimeout(resolve, generateDelay));
      state.generated.push(difficulty);
      if (batch) {
        state.generation = { id: "8f0078be-0a5f-49d2-92df-26881df29950", status: "running", questionCount: body.questionCount, completedQuestions: 0, focusQuestion: body.focusQuestion, difficulty, mode: body.mode, chapterId: body.chapterId, model: "Qwen3 演示模型", personalization: { eligible: true, mode: body.mode, reason: "根据学习进度、错题与课程提问安排。", totalTextLessons: 2, studiedTextLessons: 0, difficulty, sourceLessonTitle: "事务与索引", askedQuestionCount: 2, coveredTextLessons: 2, questionFocus: body.focusQuestion } };
        data = { available: false, generating: true, generation: state.generation };
      } else {
        state.quiz = { available: true, quizId: `quiz-${state.generated.length}`, difficulty, submitted: false, scope: "course", answers: [], mode: body.mode };
        state.quizzes[state.scopeKey] = state.quiz;
        data = publicQuiz();
      }
    } else if (path.includes("/assessment/generations/") && path.endsWith("/retry")) {
      state.retries++; state.failBatch = false; state.generation.status = "running"; state.generation.error = null;
      data = { available: false, generating: true, generation: state.generation };
    } else if (/^\/api\/practice\/quiz-\d+\/submit$/.test(path)) {
      const { answers } = req.postDataJSON();
      state.submitted.push(answers);
      const score = Math.floor(state.activeQuestions.filter((q, index) => q.answer === answers[index]).length * 100 / state.activeQuestions.length);
      state.quiz = { ...state.quiz, submitted: true, answers, score };
      state.quizzes[state.scopeKey] = state.quiz;
      state.best[state.quiz.difficulty] = Math.max(state.best[state.quiz.difficulty] || 0, score);
      data = publicQuiz();
    } else if (path === "/api/preferences") data = { subjects: ["数据库"] };
    else if (path.includes("/latest")) data = { available: false, generating: false };
    else if (path === "/api/categories") data = [];
    return route.fulfill({ json: { code: 200, data } });
  });
  await page.goto("/learn/12/35");
  if (open) await page.getByRole("button", { name: "打开测试", exact: true }).click();
  return state;
}

const panel = page => page.getByRole("region", { name: "AI 课程测试", exact: true });

test("测试弹窗不撑高课程页，关闭保留答案并可从快捷导航重新打开", async ({ page }) => {
  const state = await setup(page, { open: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  const dialog = page.getByRole("dialog", { name: "AI 课程测试", exact: true });
  await expect(dialog).toBeHidden();
  await expect(page.locator(".practice-launcher")).toHaveCount(2);
  const trigger = page.getByRole("button", { name: "打开测试", exact: true });
  await trigger.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, scroll: window.scrollY }));
  await trigger.click();
  await expect(dialog).toBeVisible();
  expect(state.generated).toEqual([]);
  await panel(page).getByRole("button", { name: "向 AI 索要基础题", exact: true }).click();
  await panel(page).getByRole("radio").first().check();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(before.height);
  expect(await page.evaluate(() => window.scrollY)).toBe(before.scroll);
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await page.getByRole("navigation", { name: "学习页快捷导航" }).getByRole("link", { name: "课程测试", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(panel(page).getByRole("radio").first()).toBeChecked();
  await panel(page).getByRole("radio").nth(5).check();
  await panel(page).getByRole("button", { name: "提交并查看解析", exact: true }).click();
  await expect(panel(page)).toContainText("本次自测 100 分");
  await dialog.getByRole("button", { name: "返回课程", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(state.generated).toEqual(["基础"]);
});

test("零学习进度也可直接常规出题，未交卷刷新可恢复", async ({ page }) => {
  const state = await setup(page, { open: false });
  await expect(page.getByRole("figure")).toContainText("定义事务");
  await page.locator(".learn-assessment-link").click();
  await expect(panel(page).getByRole("button", { name: "向 AI 索要基础题" })).toBeEnabled();
  await expect(panel(page)).toContainText("已完成 0/3");
  await panel(page).getByRole("button", { name: "向 AI 索要基础题" }).click();
  await expect(panel(page).locator("fieldset")).toHaveCount(2);
  await expect(panel(page)).not.toContainText("讲义依据");
  await page.reload();
  await expect(panel(page).locator("fieldset")).toHaveCount(2);
  expect(state.generated).toEqual(["基础"]);
});

test("三个难度自由选择，低分仍可继续练习，成绩与解析保存", async ({ page }) => {
  const state = await setup(page, { complete: true, generateDelay: 100 });
  const region = panel(page);
  await expect(region.getByRole("button", { name: /进阶.*可直接练习/ })).toBeEnabled();
  await region.getByRole("button", { name: "向 AI 索要基础题" }).click();
  await region.getByRole("radio").nth(0).check();
  await region.getByRole("radio").nth(4).check();
  await region.getByRole("button", { name: "提交并查看解析" }).click();
  await expect(region).toContainText("本次自测 50 分");
  await expect(region.getByRole("button", { name: /巩固.*可直接练习/ })).toBeEnabled();
  await expect(region).toContainText("讲义依据：事务用于保证一致性。");
  for (const difficulty of ["基础", "巩固", "进阶"]) {
    await region.getByRole("button", { name: `向 AI 索要${difficulty}题` }).click();
    // Wait for the fresh quiz: check() returns immediately for an old checked radio,
    // even while the previous round is disabled during generation.
    await expect(region.getByRole("radio").first()).not.toBeChecked();
    await region.getByRole("radio").nth(0).check();
    await region.getByRole("radio").nth(5).check();
    await region.getByRole("button", { name: "提交并查看解析" }).click();
    await expect(region).toContainText("本次自测 100 分");
    await expect(region.getByRole("button", { name: "提交并查看解析" })).toHaveCount(0);
  }
  expect(state.generated).toEqual(["基础", "基础", "巩固", "进阶"]);
  await expect(region).toContainText("已通过进阶测试");
  await page.reload();
  await expect(region).toContainText("本次自测 100 分");
});

test("待发布素材不锁住现有练习，网络可重试，三个宽度无横向溢出", async ({ page }, testInfo) => {
  const state = await setup(page, { complete: true, pendingVideos: 1, failLoad: true });
  const region = panel(page);
  await expect(region.getByRole("alert")).toContainText("测试状态读取失败");
  state.failLoad = false;
  await region.getByRole("button", { name: "重新读取" }).click();
  await expect(region).toContainText("1 个录播课时等待补充素材");
  await expect(region.getByRole("button", { name: "向 AI 索要基础题" })).toBeEnabled();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await region.scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`assessment-${width}.png`) });
  }
});

test("带小数时长的视频正常播完可计为完成，播放中仍保留未完成状态", async ({ page }) => {
  const state = await setup(page);
  let recordingRequest;
  // Keep media loading pending; this regression exercises progress events, not the browser's decoder.
  await page.route("**/recording-fixture.mp4", route => { recordingRequest = route; });
  await page.goto("/learn/12/34");
  const video = page.locator("video");
  await expect(video).toHaveCount(1);
  await video.evaluate(element => {
    Object.defineProperty(element, "duration", { configurable: true, value: 105.511474 });
    Object.defineProperty(element, "currentTime", { configurable: true, value: 104.8 });
    element.dispatchEvent(new Event("timeupdate"));
  });
  await expect.poll(() => state.videoSaves.some(save => save.positionSeconds === 104)).toBe(true);
  await video.evaluate(element => {
    Object.defineProperty(element, "currentTime", { configurable: true, value: 105.511474 });
    element.dispatchEvent(new Event("ended"));
  });
  await expect.poll(() => state.videoSaves.some(save => save.eventType === "ended" && save.positionSeconds === 106)).toBe(true);
  await recordingRequest?.fulfill({ status: 204, body: "" });
});

test("复用视频明确标为临时演示，切到图文后不保留提示", async ({ page }) => {
  await setup(page, { temporaryVideo: true });
  let recordingRequest;
  await page.route("**/recording-fixture.mp4", route => { recordingRequest = route; });
  await page.goto("/learn/12/34");
  await expect(page.getByRole("note")).toHaveText("此视频用于演示学习操作，本节知识内容请结合下方讲义阅读。");
  await page.getByRole("button", { name: /事务与索引精讲.*图文课时/ }).click();
  await expect(page.getByRole("note")).toHaveCount(0);
  await recordingRequest?.fulfill({ status: 204, body: "" });
});

test("一次选择15题和关注问题，后台生成进度可刷新恢复，整套完成后作答", async ({ page }, testInfo) => {
  const state = await setup(page, { complete: true, batch: true });
  const region = panel(page);
  await region.getByRole("button", { name: "按学习情况出题", exact: true }).click();
  await region.getByLabel("课程测试题量").selectOption("15");
  await region.getByLabel("想加强的问题").fill("事务隔离和索引的区别，希望结合我的错题加强练习");
  await region.getByRole("button", { name: "向 AI 索要基础题", exact: true }).click();
  await expect(region.getByRole("progressbar", { name: "课程测试生成进度" })).toHaveAttribute("max", "15");
  expect(state.bodies[0]).toMatchObject({ questionCount: 15, focusQuestion: "事务隔离和索引的区别，希望结合我的错题加强练习" });
  state.generation.completedQuestions = 4;
  await page.reload();
  await expect(region).toContainText("已校验 4/15 题");
  await expect(region).toContainText("参考所选范围提问 2 条");
  await expect(region.locator("fieldset")).toHaveCount(0);
  await expect(region.getByLabel("课程测试题量")).toBeDisabled();
  state.finish = true;
  await expect(region.locator("fieldset")).toHaveCount(15, { timeout: 12000 });
  await expect(region).toContainText("共 15 题");
  await expect(region).not.toContainText("讲义依据");
  for (let index = 0; index < 15; index++) await region.locator("fieldset").nth(index).getByRole("radio").nth(index % 2).check();
  await region.getByRole("button", { name: "提交并查看解析", exact: true }).click();
  await expect(region).toContainText("本次自测 100 分");
  await expect(region).toContainText("讲义依据");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await region.screenshot({ path: testInfo.outputPath(`assessment-set-${width}.png`) });
  }
});

test("生成失败保留已校验题量，继续生成沿用本次请求，数量默认12题", async ({ page }) => {
  const state = await setup(page, { complete: true, batch: true });
  const region = panel(page);
  await expect(region.getByLabel("课程测试题量")).toHaveValue("12");
  await region.getByRole("button", { name: "向 AI 索要基础题", exact: true }).click();
  await expect(region.getByRole("progressbar", { name: "课程测试生成进度" })).toHaveAttribute("max", "12");
  state.generation.completedQuestions = 5; state.failBatch = true;
  await page.reload();
  await expect(region.getByRole("alert")).toContainText("已通过校验 5/12 题");
  await region.getByRole("button", { name: "继续生成剩余题目", exact: true }).click();
  await expect(region).toContainText("已校验 5/12 题");
  expect(state.retries).toBe(1); expect(state.generated).toHaveLength(1);
  state.finish = true;
  await expect(region.locator("fieldset")).toHaveCount(12, { timeout: 12000 });
});

test("未学章节可按学情直接出进阶题，范围与方式刷新恢复且互不混卷", async ({ page }) => {
  const state = await setup(page);
  const region = panel(page);
  await region.getByLabel("出题范围").selectOption("2");
  await region.getByRole("button", { name: "按学习情况出题", exact: true }).click();
  await expect(region).toContainText("当前范围：查询优化");
  await expect(region).toContainText("已完成 0/1");
  await region.getByLabel("课程测试题量").selectOption("10");
  await region.getByRole("button", { name: /进阶.*可直接练习/ }).click();
  await region.getByRole("button", { name: "向 AI 索要进阶题", exact: true }).click();
  await expect(region.locator("fieldset")).toHaveCount(2);
  expect(state.bodies[0]).toMatchObject({ chapterId: 2, mode: "adaptive", difficulty: "进阶", questionCount: 10 });
  await page.reload();
  await expect(region.getByLabel("出题范围")).toHaveValue("2");
  await expect(region.getByRole("button", { name: "按学习情况出题", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(region.locator("fieldset")).toHaveCount(2);
  await region.getByLabel("出题范围").selectOption("1");
  await expect(region).toContainText("当前范围：事务与索引");
  await expect(region.locator("fieldset")).toHaveCount(0);
  await region.getByLabel("出题范围").selectOption("2");
  await expect(region.locator("fieldset")).toHaveCount(2);
  await region.getByRole("button", { name: "常规出题", exact: true }).click();
  await expect(region.locator("fieldset")).toHaveCount(0);
  await region.getByRole("button", { name: "按学习情况出题", exact: true }).click();
  await expect(region.locator("fieldset")).toHaveCount(2);
  expect(state.generated).toHaveLength(1);
});

test("快速切换章节时，迟到的旧范围响应不能覆盖当前章节", async ({ page }) => {
  await setup(page);
  const region = panel(page);
  let release, received = false;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/api/practice/courses/12/assessment?*", async route => {
    if (new URL(route.request().url()).searchParams.get("chapterId") !== "1") return route.fallback();
    received = true; await gate;
    await route.fulfill({ json: { code: 200, data: { unlocked: true, scopeLabel: "旧章节", chapters: [{ id: 1, title: "事务与索引" }, { id: 2, title: "查询优化" }], stages: [], quiz: { available: true, quizId: "stale-chapter", questions: [{ stem: "旧章节题目", options: ["甲", "乙", "丙", "丁"] }] } } } });
  });
  await region.getByLabel("出题范围").selectOption("1");
  await expect.poll(() => received).toBe(true);
  await region.getByLabel("出题范围").selectOption("2");
  await expect(region).toContainText("当前范围：查询优化");
  release();
  await expect(region).not.toContainText("旧章节题目");
  await expect(region.getByLabel("出题范围")).toHaveValue("2");
  await expect(region.locator("fieldset")).toHaveCount(0);
});
