import { expect, test } from "@playwright/test";

const linux = {
  id: 54, title: "Linux 基础：权限、进程与日志排查", subject: "Linux", directionName: "Linux", categoryName: "云计算",
  teacher: "课程教师", type: "material", description: "建立从文件权限到服务监听的检查顺序。", coverUrl: "/missing-cover.png",
  outline: { chapters: [{ id: 7, title: "Linux 实践", lessons: [
    { id: 701, title: "文件权限与进程", lessonType: "article", contentText: "学习目标：理解用户、权限与进程之间的关系。", durationSeconds: 600 },
    { id: 702, title: "日志与服务监听排查", lessonType: "article", contentText: "学习目标：先看日志，再检查服务监听与进程状态。", durationSeconds: 720 }
  ] }] }
};

async function setup(page) {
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
    if (path === "/api/courses") data = { list: [linux], total: 1, totalPages: 1 };
    if (path === "/api/courses/54") data = linux;
    if (path === "/api/learning/courses/54/progress") data = { totalLessons: 2, completedLessons: 0, progressPercent: 0, lessons: [] };
    if (path === "/api/learning/summary") data = { summary: { learnedResourceCount: 3, completedResourceCount: 1, favoriteCount: 2 } };
    if (path === "/api/learning/resume") data = { available: true, courseId: 54, lessonId: 702, lessonTitle: "日志与服务监听排查", courseTitle: linux.title };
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

test("项目主题可键盘切换，功能入口可用且课程筛选不因查看介绍而重置", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writes = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/") && request.method() !== "GET") writes.push(request.url());
  });
  await page.goto("/home");
  const theme = page.getByRole("region", { name: "知识图谱 × 多智能体" });
  const agents = theme.getByRole("tab", { name: "多智能体协作" });
  await expect(agents).toHaveAttribute("aria-selected", "true");
  await expect(theme.getByRole("listitem")).toHaveText(["01数据整理", "02学情诊断", "03学习规划", "04报告核验"]);
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("日志");
  await expect(page.locator("#course-catalog-results")).toHaveAttribute("aria-busy", "false");
  await agents.focus();
  await page.keyboard.press("ArrowRight");
  await expect(theme.getByRole("tab", { name: "个性化练习" })).toBeFocused();
  await expect(theme.getByRole("tabpanel")).toContainText("10–15 题");
  await theme.getByRole("button", { name: "选择课程练习" }).click();
  await expect(page.getByRole("region", { name: "课程目录" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "搜索课程或知识点" })).toHaveValue("日志");
  await theme.getByRole("tab", { name: "知识图谱", exact: true }).click();
  await theme.getByRole("button", { name: "打开智慧图谱" }).click();
  await expect(page).toHaveURL(/\/graph\?view=catalog$/);
  await page.goto("/home");
  await theme.getByRole("button", { name: "查看学情监测" }).click();
  await expect(page).toHaveURL(/\/agents$/);
  await expect(page.getByRole("heading", { name: "学情监测", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test("项目展示在三个宽度下可完整操作，桌面首屏仍可看到课程封面", async ({ page }, testInfo) => {
  await setup(page);
  await page.goto("/home");
  const theme = page.getByRole("region", { name: "知识图谱 × 多智能体" });
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await expect(theme).toBeVisible();
    for (const name of ["知识图谱", "个性化练习", "多智能体协作"]) {
      await theme.getByRole("tab", { name, exact: true }).click();
      await expect(theme.getByRole("tabpanel")).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    if (width === 1440) {
      const cover = page.getByRole("button", { name: `查看课程：${linux.title}`, exact: true });
      await expect(cover).toBeInViewport({ ratio: .5 });
    }
    await page.screenshot({ path: testInfo.outputPath(`course-theme-${width}.png`) });
  }
});
