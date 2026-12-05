import { expect, test } from "@playwright/test";

const linux = {
  id: 54, title: "Linux 基础：权限、进程与日志排查", subject: "Linux", directionName: "Linux", categoryName: "云计算",
  teacher: "课程教师", type: "material", description: "建立从文件权限到服务监听的检查顺序。", coverUrl: "/missing-cover.png",
  outline: { chapters: [{ id: 7, title: "Linux 实践", lessons: [
    { id: 701, title: "文件权限与进程", lessonType: "article", contentText: "学习目标：理解用户、权限与进程之间的关系。", durationSeconds: 600 },
    { id: 702, title: "日志与服务监听排查", lessonType: "article", contentText: "学习目标：先看日志，再检查服务监听与进程状态。", durationSeconds: 720 }
  ] }] }
};
const readingText = [
  "## 先看现象", "文件权限会限制执行用户，先检查 `ls -l`。",
  "1. 检查读写权限", "2. 核对当前用户", "", "```bash", "for file in app.log; do",
  "  printf '%s\\n' \"$file\"", "done", "```", "运行结果：", "```text", "app.log", "```"
].join("\n");
const links = [
  { id: "linux/permissions", title: "文件权限", lessonId: 701, lessonTitle: "文件权限与进程" },
  { id: "linux/logs", title: "日志排查", lessonId: 702, lessonTitle: "日志与服务监听排查" }
];

async function setup(page, { resumeAvailable = true, lastLessonId = 702 } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 85, name: "课程验证", role: "student" }));
    localStorage.setItem("learning_token", "course-discovery-token");
  });
  await page.route("**/missing-cover.png", route => route.fulfill({ status: 404, body: "missing" }));
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/preferences") data = { subjects: ["Linux"] };
    if (path === "/api/learning/profile") data = { needsPlanning: false };
    if (path === "/api/categories") data = [];
    if (path === "/api/courses") data = { list: [{ ...linux, progress: resumeAvailable ? 40 : 0 }], total: 1, totalPages: 1 };
    if (path === "/api/courses/54") data = {
      ...linux,
      outline: { chapters: linux.outline.chapters.map(chapter => ({
        ...chapter, lessons: chapter.lessons.map(lesson => lesson.id === 702 ? { ...lesson, contentText: readingText } : lesson)
      })) }
    };
    if (path === "/api/learning/courses/54/progress") data = { totalLessons: 2, completedLessons: 0, progressPercent: 0, lastLessonId, lessons: [] };
    if (path === "/api/learning/summary") data = { summary: { learnedResourceCount: 3, completedResourceCount: 1, favoriteCount: 2 } };
    if (path === "/api/learning/resume") data = resumeAvailable ? { available: true, courseId: 54, lessonId: 702, lessonTitle: "日志与服务监听排查", courseTitle: linux.title } : { available: false };
    if (path === "/api/learning/knowledge-map") data = {
      version: 1, focusCourseId: 54, availableCourses: [{ courseId: 54, title: linux.title }],
      courses: [{ courseId: 54, title: linux.title, directionName: "Linux", categoryName: "云计算", completedLessons: 0, totalLessons: 2, progressPercent: 0,
        lessons: links.map(topic => ({ lessonId: topic.lessonId, courseId: 54, lessonType: "article", title: topic.lessonTitle, topicIds: [topic.id], progressPercent: 0 })) }],
      topics: links.map(topic => ({ id: topic.id, title: topic.title, directionName: "Linux", courseIds: [54], lessonIds: [topic.lessonId], state: "not_started", progressPercent: 0 })),
      relations: []
    };
    return route.fulfill({ json: { code: 200, data } });
  });
}

test("课程名称突出且不重复介绍课时，仍可从章节准确进入学习", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const cover = page.getByRole("button", { name: `查看课程：${linux.title}`, exact: true });
  await expect(cover.locator(".course-artwork-canvas")).toBeVisible();
  await expect(cover.locator(".course-artwork-photo")).toHaveCount(0);
  await cover.click();
  await expect(page).toHaveURL(/\/course\/54$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(linux.title);
  await expect(page.getByRole("region", { name: "这门课会学什么" })).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  const preview = page.locator(".course-enroll-card");
  await expect.poll(() => preview.evaluate(card =>
    Math.abs(card.getBoundingClientRect().width - card.parentElement.getBoundingClientRect().width)
  )).toBeLessThan(1);
  await page.locator(".lesson-list").getByRole("button", { name: /日志与服务监听排查/ }).click();
  await expect(page).toHaveURL(/\/learn\/54\/702$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("日志与服务监听排查");
});

test("首页成长区显示账号接口的真实数量，分析入口可以转页", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const workbench = page.getByRole("region", { name: "学习概况" });
  await expect(workbench.locator("dl dd")).toHaveText(["3", "1", "2"]);
  await expect(workbench).toContainText("日志与服务监听排查");
  await workbench.getByRole("button", { name: /学情监测/ }).click();
  await expect(page).toHaveURL(/\/agents$/);
  await expect(page.getByRole("heading", { name: "学情监测" })).toBeVisible();
});

test("从首页选知识点定位图谱和课时，图文代码保留缩进，手机目录可展开", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/home");
  const preview = page.getByRole("region", { name: "课程知识图谱", exact: true });
  await preview.getByRole("button", { name: "日志排查", exact: true }).click();
  await expect(preview.getByRole("button", { name: /关联课时.*日志与服务监听排查/ })).toBeVisible();
  await preview.getByRole("button", { name: "打开课程图谱" }).click();
  await expect(page).toHaveURL(/courseId=54.*lessonId=702.*topic=linux%2Flogs/);
  await expect(page.getByRole("heading", { name: "日志排查", exact: true })).toBeVisible();
  await page.locator(".curriculum-lesson-list").getByRole("button", { name: /日志与服务监听排查/ }).first().click();
  await expect(page).toHaveURL(/\/learn\/54\/702$/);
  await expect(page.getByRole("region", { name: "本节知识关联" })).toContainText("日志排查");
  await expect(page.locator(".lesson-reading ol > li")).toHaveCount(2);
  expect(await page.locator(".lesson-code pre code").textContent()).toContain("\n  printf");
  await expect(page.locator(".lesson-output samp")).toHaveText("app.log");
  const directory = page.getByRole("button", { name: /^课程目录/ });
  await expect(directory).toHaveAttribute("aria-expanded", "false");
  await directory.click();
  await expect(page.locator(".learn-chapter-list [aria-current=page]")).toContainText("日志与服务监听排查");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("项目主题可键盘切换，功能入口可用且课程筛选不因查看介绍而重置", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writes = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/") && request.method() !== "GET") writes.push(request.url());
  });
  await page.goto("/home");
  const theme = page.getByRole("region", { name: "知度学习工具" });
  const agents = theme.getByRole("tab", { name: "多智能体" });
  await expect(agents).toHaveAttribute("aria-selected", "true");
  const stages = theme.getByRole("list", { name: "多智能体工作流程" });
  await expect(stages).toBeHidden();
  await theme.getByText("查看工作流程", { exact: true }).click();
  await expect(stages.getByRole("listitem")).toHaveText(["数据整理", "学情诊断", "学习规划", "报告核验"]);
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("日志");
  await expect(page.locator("#course-catalog-results")).toHaveAttribute("aria-busy", "false");
  await agents.focus();
  await page.keyboard.press("ArrowRight");
  await expect(theme.getByRole("tab", { name: "智能出题" })).toBeFocused();
  await expect(theme.getByRole("tabpanel")).toContainText("按本节讲义出题");
  await theme.getByRole("button", { name: "选一门课开始练习" }).click();
  await expect(page.getByRole("region", { name: "课程目录" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toHaveValue("日志");
  await theme.getByRole("tab", { name: "知识图谱", exact: true }).click();
  await theme.getByRole("button", { name: "打开智慧图谱" }).click();
  await expect(page).toHaveURL(/\/graph\?view=catalog$/);
  await page.goto("/home");
  await theme.getByRole("button", { name: "查看学习分析" }).click();
  await expect(page).toHaveURL(/\/agents$/);
  await expect(page.getByRole("heading", { name: "学情监测", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test("项目展示在三个电脑宽度下位于课程中心上方且可完整操作", async ({ page }, testInfo) => {
  await setup(page);
  await page.goto("/home");
  const theme = page.getByRole("region", { name: "知度学习工具" });
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(theme).toBeVisible();
    for (const name of ["知识图谱", "智能出题", "多智能体"]) {
      await theme.getByRole("tab", { name, exact: true }).click();
      await expect(theme.getByRole("tabpanel")).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const showcase = await theme.boundingBox();
    const heading = await page.getByRole("heading", { name: "课程中心", exact: true }).boundingBox();
    expect(showcase.y + showcase.height).toBeLessThanOrEqual(heading.y);
    await page.screenshot({ path: testInfo.outputPath(`course-theme-${width}.png`) });
  }
});

test("学生首页首屏续学直达上次课时，课程卡续学也不绕过课程内容", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/home");
  const resume = page.getByRole("region", { name: "学习概况" }).getByRole("button", { name: "接着上次学" });
  await expect(resume).toBeInViewport({ ratio: 1 });
  await resume.click();
  await expect(page).toHaveURL(/\/learn\/54\/702$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("日志与服务监听排查");
  await page.goto("/home");
  await page.getByRole("region", { name: "课程列表" }).getByRole("button", { name: "继续学习", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/54\/702$/);
});

test("没有学习记录时，课程卡明确进入课程详情", async ({ page }) => {
  await setup(page, { resumeAvailable: false });
  await page.goto("/home");
  await expect(page.getByRole("region", { name: "学习概况" }).getByRole("button", { name: "查看我的学习" })).toBeVisible();
  await page.getByRole("region", { name: "课程列表" }).getByRole("button", { name: "查看课程", exact: true }).click();
  await expect(page).toHaveURL(/\/course\/54$/);
});

test("首页首屏直接展示多智能体和智能出题的用途，流程默认收起", async ({ page }, testInfo) => {
  await setup(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 720 });
    await page.goto("/home");
    const feature = page.getByRole("region", { name: "知度学习工具" });
    for (const [label, hint] of [["多智能体", "找出薄弱点"], ["智能出题", "练本节内容"]]) {
      const tab = feature.getByRole("tab", { name: label, exact: true });
      await expect(tab).toBeInViewport({ ratio: 1 });
      await expect(tab).toHaveAccessibleDescription(hint);
    }
    await expect(feature.getByRole("list", { name: "多智能体工作流程" })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`features-${width}.png`) });
  }
});
