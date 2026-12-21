import { expect, test } from "@playwright/test";

const titles = ["Java 变量与条件", "Java 面向对象", "Java 集合与异常", "Java 并发实战", "Python 函数", "数据库与事务", "接口设计", "前端交互", "软件测试", "机器学习入门", "神经网络", "模型训练", "自然语言处理"];
const courses = titles.map((title, i) => ({ id: i + 1, title, subject: i < 9 ? "Java" : "机器学习", categoryId: i < 9 ? "1" : "2", directionId: i < 4 ? "11" : i < 9 ? "12" : "21", learningStage: ["foundation", "intermediate", "advanced"][i % 3], type: "video", teacher: "课程教师", chapterCount: 4, lessonCount: 8, minutes: 24 }));

async function setup(page, { empty = false } = {}) {
  const requests = [];
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 51, name: "课程学习者", role: "student" }));
    localStorage.setItem("learning_token", "course-home-fixture");
  });
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url()), params = url.searchParams;
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let data = {};
    if (url.pathname === "/api/courses") {
      requests.push(params);
      let list = empty ? [] : courses.filter(row => (!params.get("categoryId") || row.categoryId === params.get("categoryId")) && (!params.get("directionId") || row.directionId === params.get("directionId")) && (!params.get("learningStage") || row.learningStage === params.get("learningStage")) && (!params.get("keyword") || row.title.includes(params.get("keyword"))));
      const pageNum = Number(params.get("pageNum") || 1), pageSize = Number(params.get("pageSize") || 12);
      data = { list: list.slice((pageNum - 1) * pageSize, pageNum * pageSize), pageNum, pageSize, total: list.length, totalPages: Math.max(1, Math.ceil(list.length / pageSize)) };
    } else if (url.pathname === "/api/categories") data = [{ id: 1, name: "软件工程", directions: [{ id: 11, name: "Java" }, { id: 12, name: "Python与数据库" }] }, { id: 2, name: "人工智能", directions: [{ id: 21, name: "机器学习" }] }];
    else if (url.pathname === "/api/preferences") data = { subjects: ["Java"] };
    else if (url.pathname === "/api/learning/profile") data = { needsPlanning: false };
    else if (url.pathname === "/api/learning/summary") data = { summary: { learnedResourceCount: 3, completedResourceCount: 1, favoriteCount: 2 } };
    else if (url.pathname === "/api/learning/resume") data = { available: true, courseId: 1, lessonId: 101, lessonTitle: "Java 变量与条件" };
    await route.fulfill({ json: { code: 200, data } });
  });
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "课程中心", exact: true })).toBeVisible();
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  return requests;
}
const cards = page => page.locator(".studio-course-grid .resource-card");
const tabs = page => page.getByRole("tablist", { name: "课程学科分类" });

test("学科Tab立即更新课程，方向和阶段联合筛选保持所属学科", async ({ page }) => {
  const requests = await setup(page);
  await tabs(page).getByRole("tab", { name: "人工智能", exact: true }).click();
  await expect(cards(page)).toHaveCount(4);
  await expect(page.getByRole("region", { name: "课程列表" })).not.toContainText("Java 变量与条件");
  await tabs(page).getByRole("tab", { name: "软件工程", exact: true }).click();
  await expect(cards(page)).toHaveCount(9);
  await page.getByRole("combobox", { name: "课程学习方向" }).selectOption("11");
  await page.getByRole("group", { name: "课程学习阶段" }).getByRole("button", { name: "中级课程" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Java 面向对象");
  expect(requests.at(-1).get("categoryId")).toBe("1");
  expect(requests.at(-1).get("directionId")).toBe("11");
  expect(requests.at(-1).get("learningStage")).toBe("intermediate");
  await expect(page).toHaveURL(/\/home$/);
});

test("分类键盘切换与全部课程重选可用，首页移除大标语和学习计划", async ({ page }) => {
  const requests = await setup(page);
  await tabs(page).getByRole("tab", { name: "全部课程" }).focus();
  await page.keyboard.press("End");
  await expect(tabs(page).getByRole("tab", { name: "人工智能" })).toHaveAttribute("aria-selected", "true");
  await expect(cards(page)).toHaveCount(4);
  await page.keyboard.press("Home");
  await expect(cards(page)).toHaveCount(12);
  const before = requests.length;
  await tabs(page).getByRole("tab", { name: "全部课程" }).click();
  await expect.poll(() => requests.length).toBeGreaterThan(before);
  await expect(page.locator(".studio-hero, .studio-map-card, .home-learning-plan")).toHaveCount(0);
  await cards(page).first().evaluate(card => card.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(cards(page).first()).toBeInViewport({ ratio: 1 });
});

test("分页失败可重试原页，清空搜索恢复课程", async ({ page }) => {
  await setup(page);
  await expect(cards(page)).toHaveCount(12);
  await page.route("**/api/courses?**", route => route.fulfill({ status: 503, json: { message: "课程服务暂不可用" } }), { times: 1 });
  await page.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("课程服务暂不可用");
  await page.getByRole("button", { name: "重新加载", exact: true }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("自然语言处理");
  const input = page.getByRole("textbox", { name: "搜索课程或知识点" });
  await input.fill("神经网络");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("神经网络");
  await input.clear();
  await expect(cards(page)).toHaveCount(12);
});

test("较慢旧分类响应不能覆盖新分类，空结果可恢复", async ({ page }) => {
  await setup(page);
  let release, started = false;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname === "/api/courses" && url.searchParams.get("categoryId") === "1", async route => {
    started = true; await pending;
    await route.fulfill({ json: { code: 200, data: { list: courses.slice(0, 9), total: 9, totalPages: 1 } } });
  });
  try {
    await tabs(page).getByRole("tab", { name: "软件工程", exact: true }).click();
    await expect.poll(() => started).toBe(true);
    await tabs(page).getByRole("tab", { name: "人工智能", exact: true }).click();
    await expect(cards(page)).toHaveCount(4);
    const response = page.waitForResponse(item => new URL(item.url()).searchParams.get("categoryId") === "1");
    release(); await response;
    await expect(cards(page)).toHaveCount(4);
    await expect(tabs(page).getByRole("tab", { name: "人工智能" })).toHaveAttribute("aria-selected", "true");
  } finally { release(); }
  await page.getByRole("textbox", { name: "搜索课程或知识点" }).fill("不存在的课");
  await expect(page.getByRole("heading", { name: "这个分类暂时没有匹配课程" })).toBeVisible();
  await page.getByRole("button", { name: "查看全部课程", exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
});

test("1280、1440和1920桌面宽度课程入口清晰，无页面横向溢出", async ({ page }, testInfo) => {
  await setup(page);
  await expect(cards(page)).toHaveCount(12);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("tab", { name: "全部课程" })).toBeVisible();
    await cards(page).first().scrollIntoViewIfNeeded();
    await expect(cards(page).first()).toBeInViewport({ ratio: 0.99 });
    await expect(cards(page).first().getByRole("button", { name: "查看课程", exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath("course-center-" + width + ".png"), fullPage: false });
  }
});
