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
  await workbench.getByRole("button", { name: /完整学情报告/ }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.getByRole("heading", { name: "完整学情报告" })).toBeVisible();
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

test("首页搜索后可从轮播图进入专业图谱、规划师、完整报告与知小度", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const carousel = page.getByRole("region", { name: "平台功能轮播" });
  const preview = carousel.getByRole("tabpanel").locator(".showcase-visual");
  await expect(page.getByRole("navigation", { name: "学习快捷入口" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("日志");
  await expect(page.getByRole("heading", { name: "课程搜索结果", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toHaveValue("日志");
  await expect(preview.getByText("软件工程", { exact: true })).toBeVisible();
  await carousel.getByRole("button", { name: "浏览专业知识图谱", exact: true }).click();
  await expect(page).toHaveURL(/\/graph\?view=catalog&mode=knowledge$/);
  await page.goto("/home");
  await carousel.getByRole("tab", { name: "专业知识图谱" }).press("ArrowRight");
  await expect(carousel.getByRole("tab", { name: "学习路径规划师" })).toBeFocused();
  await expect(preview.getByText("定制学习路径")).toBeVisible();
  await preview.click();
  await expect(page).toHaveURL(/\/planning$/);
  await page.goto("/home");
  await carousel.getByRole("tab", { name: "完整学情报告" }).click();
  await expect(preview.getByText("学习活跃趋势")).toBeVisible();
  await carousel.getByRole("button", { name: "查看完整学情报告", exact: true }).click();
  await expect(page).toHaveURL(/\/report$/);
  await page.goto("/home");
  await carousel.getByRole("button", { name: "上一项功能" }).click();
  await expect(preview.getByText("用一个例子解释数据库索引")).toBeVisible();
  await carousel.getByRole("button", { name: "与知小度开始对话", exact: true }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole("heading", { name: "知小度", exact: true })).toBeVisible();
});

test("首页轮播自动循环，悬停、键盘聚焦与手动暂停都可控", async ({ page }, testInfo) => {
  await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  await page.goto("/home");
  const banner = page.getByRole("region", { name: "平台功能轮播" });
  const active = banner.getByRole("tabpanel");
  const advance = () => page.clock.fastForward(4500);
  const checkSlide = async (label, image) => {
    await expect(active).toHaveAccessibleName(label);
    await expect(banner.getByRole("tab", { selected: true })).toHaveAccessibleName(label);
    await expect(active.locator(".showcase-visual")).toBeVisible();
    await banner.screenshot({ path: testInfo.outputPath(image + ".png"), animations: "disabled" });
  };

  await checkSlide("专业知识图谱", "graph");
  await advance();
  await checkSlide("学习路径规划师", "planner");
  await banner.hover();
  await advance();
  await expect(active).toHaveAccessibleName("学习路径规划师");
  await page.mouse.move(1, 1);
  await advance();
  await checkSlide("完整学情报告", "report");
  await advance();
  await checkSlide("知小度", "chat");
  await advance();
  await expect(active).toHaveAccessibleName("专业知识图谱");

  await banner.getByRole("button", { name: "暂停轮播" }).click();
  await page.mouse.move(1, 1);
  await advance();
  await expect(active).toHaveAccessibleName("专业知识图谱");
  await banner.getByRole("button", { name: "播放轮播" }).click();
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).click();
  await expect(banner.locator(".course-theme-slides")).toHaveAttribute("aria-live", "off");
  await advance();
  await expect(active).toHaveAccessibleName("学习路径规划师");

  await banner.getByRole("tab", { name: "学习路径规划师" }).press("End");
  await expect(banner.getByRole("tab", { name: "知小度" })).toBeFocused();
  await advance();
  await expect(active).toHaveAccessibleName("知小度");
  await banner.getByRole("button", { name: "下一项功能" }).click();
  await expect(active).toHaveAccessibleName("专业知识图谱");
  await banner.getByRole("tab", { name: "学习路径规划师" }).click();
  await active.click();
  await expect(page).toHaveURL(/\/planning$/);
});

test("轮播连续切换时仅保留当前画面和正在退出的画面", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const banner = page.getByRole("region", { name: "平台功能轮播" });
  const first = banner.getByRole("tabpanel", { name: "专业知识图谱" });
  await expect(first).toBeVisible();
  const firstId = await first.getAttribute("id");
  await banner.getByRole("button", { name: "下一项功能" }).dblclick({ delay: 50 });
  await expect(banner.getByRole("tabpanel")).toHaveAccessibleName("完整学情报告");
  expect(await page.locator("#" + firstId).isVisible()).toBe(false);
  await expect(banner.locator('[role="tabpanel"]:visible')).toHaveCount(1);
});

test("减少动态效果时轮播默认静止，手动切换不滑动", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/home");
  const banner = page.getByRole("region", { name: "平台功能轮播" });
  await expect(banner.getByRole("button", { name: "播放轮播" })).toBeVisible();
  await page.clock.fastForward(6000);
  await expect(banner.getByRole("tabpanel")).toHaveAccessibleName("专业知识图谱");
  await banner.getByRole("button", { name: "上一项功能" }).click();
  await expect(banner.getByRole("tabpanel")).toHaveAccessibleName("知小度");
  await expect(banner.getByRole("tabpanel")).toHaveCSS("transform", "none");
});

test("开发方向分类和搜索词可组合使用，切回全部课程会清除方向", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  const tracks = page.getByRole("group", { name: "开发方向分类" });
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("日志");
  await expect(page.getByRole("heading", { name: "课程搜索结果", exact: true })).toBeVisible();
  for (const [label, track] of [["前端开发", "frontend"], ["后端开发", "backend"], ["移动开发", "mobile"]]) {
    const request = page.waitForRequest(req => new URL(req.url()).searchParams.get("track") === track);
    const choice = tracks.getByRole("button", { name: label });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(new URL((await request).url()).searchParams.get("keyword")).toBe("日志");
  }
  await page.getByRole("tab", { name: "全部课程", exact: true }).click();
  await expect(tracks.getByRole("button", { name: "全部开发方向" })).toHaveAttribute("aria-pressed", "true");
});

test("三个电脑宽度下搜索与分类首屏可用，课程推荐可滚动查看", async ({ page }, testInfo) => {
  await setup(page);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "全部课程", exact: true })).toBeInViewport();
    await expect(page.getByRole("region", { name: "推荐课程", exact: true }).getByRole("heading", { name: linux.title, exact: true })).toBeInViewport();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`course-home-${width}.png`) });
  }
});

test("学生首页续学直达上次课时，课程卡续学也不绕过课程内容", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/home");
  const resume = page.getByRole("region", { name: "学习概况" }).getByRole("button", { name: "接着上次学" });
  await resume.scrollIntoViewIfNeeded();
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
