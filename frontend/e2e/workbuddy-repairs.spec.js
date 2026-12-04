import { expect, test } from "@playwright/test";
import { setupCurriculum } from "./fixtures/curriculum-path";

async function setup(page, role = "student") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((role) => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 71, name: "整改验证", role }));
    localStorage.setItem("learning_token", "repair-fixture");
  }, role);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    const courses = Array.from({ length: 7 }, (_, index) => ({
      id: index + 1,
      title: `课程作品 ${index + 1}`,
      subject: "Java",
      type: "article",
      reviewStatus: "approved"
    }));
    let data = {};
    if (path === "/api/learning/profile") data = { needsPlanning: false };
    if (path === "/api/preferences") data = { subjects: ["Java"] };
    if (path === "/api/categories") data = [];
    if (path === "/api/teacher/resources") data = { resources: courses };
    if (path === "/api/teacher/analytics")
      data = {
        summary: {},
        resourceStats: [],
        warningStudents: [],
        weakNodes: [],
        reviews: [],
        questions: []
      };
    if (path === "/api/learning/summary")
      data = {
        summary: { learnedResourceCount: 32, favoriteCount: 5 },
        favorites: Array.from({ length: 5 }, (_, index) => ({ id: index + 1, title: `收藏课程 ${index + 1}`, subject: "Java", type: "video" })),
        recentRecords: [
          {
            id: 1,
            title: "Spark 数据处理实战与分区、聚合和 Shuffle 的学习记录",
            subject: "大数据",
            progress: 40,
            createdAt: "2026-12-03T03:22:52Z"
          }
        ]
      };
    if (path === "/api/agent-chat/conversations")
      data = [{ id: 10, title: "【长期学习演示】Java 对象与引用", preview: "预置演示对话" }];
    if (path === "/api/agent-chat/conversations/10")
      data = {
        id: 10,
        messages: [
          {
            id: 1,
            role: "assistant",
            status: "completed",
            content:
              "## 对象与引用\n\n- 对象保存状态\n- 引用用于访问对象\n\n```java\nint count = 3;\n```\n\n公式 $a^2 + b^2 = c^2$\n\n<script>window.injected = true</script>\n\n![外部图片](https://invalid.example/track.png)"
          }
        ]
      };
    if (path === "/api/ai/models")
      data = {
        enabled: true,
        defaultId: "local-qwen",
        models: [{ id: "local-qwen", label: "qwen3:8b-q4_K_M", available: true, status: "ready" }]
      };
    if (path === "/api/agent-chat/status") data = { available: true, model: "qwen3:8b-q4_K_M" };
    return route.fulfill({ json: { code: 200, data } });
  });
}

test("教师工作台分区、作品分页和切换后的编辑草稿可用", async ({ page }) => {
  await setup(page, "teacher");
  await page.goto("/teacher");
  await expect(page.getByRole("tabpanel", { name: "学情与数据" })).toBeVisible();
  await expect(page.locator(".teacher-form")).toBeHidden();
  await page.getByRole("tab", { name: "课程管理", exact: true }).click();
  const title = page.getByPlaceholder("课程或资源标题", { exact: true });
  await title.fill("尚未提交的课程草稿");
  await expect(page.locator(".teacher-resource-item")).toHaveCount(6);
  await page.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(page.locator(".teacher-resource-item")).toHaveCount(1);
  await expect(page.locator(".teacher-resource-item h3")).toHaveText("课程作品 7");
  await page.getByRole("tab", { name: "评价与问答", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "评价与问答" })).toBeVisible();
  await page.getByRole("tab", { name: "课程管理", exact: true }).click();
  await expect(title).toHaveValue("尚未提交的课程草稿");
  await page.getByRole("tab", { name: "学情与数据", exact: true }).click();
  await page.screenshot({ path: "test-results/workbuddy-teacher-desktop.png", fullPage: true });
});

test("最近动态分行阅读且收藏与已学统计独立", async ({ page }) => {
  await setup(page);
  await page.goto("/learning");
  await expect(
    page.locator(".analytics-card").filter({ hasText: "收藏资源" }).locator("strong")
  ).toHaveText("5");
  await expect(
    page.locator(".analytics-card").filter({ hasText: "已学资源" }).locator("strong")
  ).toHaveText("32");
  const favorite = page.locator(".favorite-mini-row").first();
  const favoriteTitle = await favorite.locator("strong").boundingBox();
  const favoriteMeta = await favorite.locator("span").boundingBox();
  expect(favoriteMeta.y).toBeGreaterThanOrEqual(favoriteTitle.y + favoriteTitle.height);
  const item = page.locator(".activity-item").first();
  const title = await item.locator("strong").boundingBox();
  const meta = await item.locator("span").boundingBox();
  const time = await item.locator("time").boundingBox();
  expect(meta.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(time.y).toBeGreaterThanOrEqual(meta.y + meta.height);
  await page.screenshot({ path: "test-results/workbuddy-learning-desktop.png", fullPage: true });
});

test("AI 对话保留演示来源，回答支持安全的代码、列表和公式排版", async ({ page }) => {
  await setup(page);
  const remoteRequests = [];
  page.on("request", (request) => {
    if (request.url().includes("invalid.example")) remoteRequests.push(request.url());
  });
  await page.goto("/chat");
  await expect(page.getByRole("combobox", { name: "选择 AI 模型" })).toHaveText("通义千问学习助手");
  await expect(page.locator(".agent-chat-history strong")).toHaveText("Java 对象与引用");
  await expect(page.locator(".conversation-demo-label")).toHaveText("演示记录 ·");
  await page.getByRole("button", { name: /Java 对象与引用.*演示记录/ }).click();
  await expect(page.locator(".ai-markdown h2")).toHaveText("对象与引用");
  await expect(page.locator(".ai-markdown li")).toHaveCount(2);
  await expect(page.locator(".ai-markdown pre code.hljs")).toContainText("int count = 3;");
  expect(await page.locator(".ai-markdown pre code [class^='hljs-']").count()).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "复制代码", exact: true })).toBeVisible();
  await expect(page.locator(".ai-markdown .katex")).toBeVisible();
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  expect(remoteRequests).toEqual([]);
  await page.screenshot({ path: "test-results/workbuddy-ai-desktop.png", fullPage: true });
});

test("图谱列表与图形共用知识点、先修依据和课时详情", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/graph?view=path&courseId=12");
  const network = page.getByRole("region", { name: "课程知识网络", exact: true });
  await network.getByRole("button", { name: "列表视图", exact: true }).click();
  await expect(network.locator(".curriculum-canvas")).toBeHidden();
  const list = network.getByRole("list", { name: "当前图谱节点" });
  await expect(list).toBeVisible();
  const inheritance = list.getByRole("button", { name: /^继承/ });
  await expect(inheritance).toContainText("先修：面向对象");
  await inheritance.focus();
  await inheritance.press("ArrowDown");
  await expect(inheritance).not.toBeFocused();
  await inheritance.click();
  await expect(
    page.getByRole("complementary", { name: "知识点与课程课时详情" }).locator("h3").first()
  ).toHaveText("继承");
  await page.screenshot({ path: "test-results/workbuddy-graph-list-desktop.png", fullPage: true });
  await network.getByRole("button", { name: "图谱视图", exact: true }).click();
  await expect(network.locator(".curriculum-canvas")).toBeVisible();
  expect(state.writes).toEqual([]);
});

test("管理员页面独立加载并正常显示管理入口", async ({ page }) => {
  await setup(page, "admin");
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "内容治理与站点运行中心", exact: true })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /内容审核/ })).toBeVisible();
});

test("页面模块加载失败时显示可恢复入口", async ({ page }) => {
  await setup(page);
  await page.route("**/src/pages/MyLearningPage.jsx*", (route) => route.abort());
  await page.goto("/learning");
  await expect(page.getByRole("heading", { name: "当前页面暂时无法显示" })).toBeVisible();
  await expect(page.getByRole("button", { name: "重新加载", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "返回首页", exact: true })).toBeVisible();
  await page.unroute("**/src/pages/MyLearningPage.jsx*");
  await page.getByRole("button", { name: "重新加载", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学习进度与个人记录", exact: true })).toBeVisible();
});

test("按需打开的 AI 对话在切换页面后保留草稿", async ({ page }) => {
  await setup(page);
  await page.goto("/chat");
  await page.getByRole("textbox", { name: "发送给 Agent 的问题" }).fill("继续解释引用的区别");
  await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "我的学习", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学习进度与个人记录", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "AI伴学", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "发送给 Agent 的问题" })).toHaveValue("继续解释引用的区别");
});
