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

test("从课程卡片进入图谱并定位课时，桌面图文代码保留缩进", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/home");
  await page.getByRole("button", { name: `查看知识图谱：${linux.title}`, exact: true }).click();
  await expect(page).toHaveURL(/\/graph\?view=path&courseId=54$/);
  await page.locator(".curriculum-topic").filter({ hasText: "日志排查" }).click();
  await page.locator(".curriculum-lesson-list").getByRole("button", { name: /日志与服务监听排查/ }).first().click();
  await expect(page).toHaveURL(/\/learn\/54\/702$/);
  await expect(page.getByRole("region", { name: "本节知识关联" })).toContainText("日志排查");
  await expect(page.locator(".lesson-reading ol > li")).toHaveCount(2);
  expect(await page.locator(".lesson-code pre code").textContent()).toContain("\n  printf");
  await expect(page.locator(".lesson-output samp")).toHaveText("app.log");
  await expect(page.locator(".learn-chapter-list [aria-current=page]")).toContainText("日志与服务监听排查");
});

test("首页保留搜索条件，图谱与学情快捷入口可用", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const shortcuts = page.getByRole("navigation", { name: "学习快捷入口" });
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("日志");
  await expect(page.getByRole("heading", { name: "匹配课程", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toHaveValue("日志");
  await shortcuts.getByRole("button", { name: "知识图谱", exact: true }).click();
  await expect(page).toHaveURL(/\/graph\?view=catalog$/);
  await page.goto("/home");
  await shortcuts.getByRole("button", { name: "学情监测", exact: true }).click();
  await expect(page).toHaveURL(/\/agents$/);
});

test("三个电脑宽度下搜索与分类首屏可用，课程推荐可滚动查看", async ({ page }, testInfo) => {
  await setup(page);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "全部课程", exact: true })).toBeInViewport();
    await page.getByRole("heading", { name: linux.title, exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: linux.title, exact: true })).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`course-home-${width}.png`) });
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

test("首页展示知识图谱和 AI 学习工具的用途，切换后入口可用", async ({ page }, testInfo) => {
  for (const width of [1280, 1440, 1920]) {
    await setup(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const feature = page.getByRole("region", { name: /知识图谱.*多智能体/ });
    await expect(feature).toBeVisible();
    await feature.getByRole("tab", { name: "学情监测", exact: true }).click();
    await expect(feature.getByRole("tabpanel")).toContainText("结合平台学情或教师上传材料");
    await feature.getByRole("tab", { name: "个性化练习", exact: true }).click();
    await expect(feature.getByRole("tabpanel")).toContainText("按本节讲义出题");
    await feature.getByRole("button", { name: "选择课程练习", exact: true }).click();
    await expect(page.getByRole("region", { name: "课程目录", exact: true })).toBeFocused();
    await feature.getByRole("tab", { name: "知识图谱", exact: true }).click();
    await expect(feature.getByRole("button", { name: "打开智慧图谱", exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`home-ai-tools-${width}.png`), fullPage: false });
  }
});
