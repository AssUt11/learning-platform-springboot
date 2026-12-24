import { expect, test } from "@playwright/test";

const topic = "期望与方差：平均值和波动";
const scope = ["考研备考", "考研数学"];
const graphUrl = (selection = {}) =>
  `/graph?${new URLSearchParams({ view: "catalog", mode: "knowledge", subject: scope[1], ...selection })}`;
const graphNode = (page, title = topic) => page.locator(`.graph-stage [data-knowledge-name="${title}"]`);
const target = (courseId = 21, lessonId = 302, courseTitle = "考研概率统计：条件概率与随机变量") => ({
  courseId, lessonId, courseTitle, lessonTitle: topic
});

async function setup(page, matches, { delayTarget, selection } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 61, name: "图谱学生", role: "student" }));
    localStorage.setItem("learning_token", "graph-scope-token");
    localStorage.setItem("learning_preferences", JSON.stringify(["考研数学"]));
  });
  const targetQueries = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return route.continue();
    let data = {};
    if (url.pathname === "/api/knowledge/categories/tree") {
      data = { categories: [{ label: scope[0], children: [{ label: scope[1], children: [{ label: topic }, { label: "条件概率" }] }] }] };
    } else if (url.pathname === "/api/preferences") data = { subjects: [scope[1]] };
    else if (url.pathname === "/api/learning/profile") data = { needsPlanning: false };
    else if (url.pathname === "/api/learning/knowledge-progress") data = [];
    else if (url.pathname === "/api/knowledge-graph") {
      const topicScope = url.searchParams.get("subject") === topic;
      data = { source: "neo4j", nodes: topicScope ? [
        { id: "expectation", label: topic, type: "root", path: [...scope, topic] }
      ] : [
        { id: "math-root", label: scope[1], type: "root", path: scope },
        { id: "expectation", label: topic, type: "knowledge", path: [...scope, topic] },
        { id: "conditional", label: "条件概率", type: "knowledge", path: [...scope, "条件概率"] }
      ], links: topicScope ? [] : [
        { source: "math-root", target: "expectation" },
        { source: "math-root", target: "conditional" }
      ] };
    } else if (url.pathname === "/api/knowledge/course-targets") {
      const query = Object.fromEntries(url.searchParams);
      targetQueries.push(query);
      if (query.title === topic) {
        if (delayTarget) await delayTarget;
        data = matches;
      } else {
        data = [];
      }
    } else if (/^\/api\/courses\/\d+$/.test(url.pathname)) {
      const courseId = Number(url.pathname.split("/").at(-1));
      const linkedLessons = matches.filter(item => item.courseId === courseId);
      data = { id: courseId, title: linkedLessons[0]?.courseTitle || "考研课程", subject: scope[1], content: "学习材料。", outline: { chapters: [{ id: 1, title: "随机变量", lessons: [
        { id: 301, title: "条件概率", lessonType: "article", contentText: "第一课材料。" },
        ...linkedLessons.map(({ lessonId, lessonTitle }) => ({
          id: lessonId, title: lessonTitle, lessonType: "article", contentText: "期望与方差的公式与例题。"
        }))
      ] }] } };
    } else if (/^\/api\/learning\/courses\/\d+\/progress$/.test(url.pathname)) {
      data = { totalLessons: 2, completedLessons: 0, lessons: [] };
    } else if (url.pathname === "/api/courses") data = { list: [], total: 0, totalPages: 1 };
    else if (url.pathname === "/api/categories") data = [];
    await route.fulfill({ json: { code: 200, data } });
  });
  await page.goto(graphUrl(selection));
  await expect(graphNode(page)).toBeVisible();
  return targetQueries;
}

test("单击图谱知识点直接进入同名课时，刷新仍显示该课时", async ({ page }) => {
  const queries = await setup(page, [target()]);
  await graphNode(page).click();
  await expect(page).toHaveURL(/\/learn\/21\/302$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(topic);
  expect(queries).toEqual([{ category: scope[0], direction: scope[1], title: topic }]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(topic);
  await page.goBack();
  await expect(page).toHaveURL(graphUrl());
});

test("多个同名课时在手机上立即显示所属课程选择", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, [target(), target(22, 401, "概率论进阶")]);
  await graphNode(page).click();
  const list = page.getByRole("list", { name: "包含当前知识点的课程" });
  await expect(list).toBeInViewport();
  await expect(page).toHaveURL(/\/graph/);
  const chosen = list.locator("li").filter({ hasText: "所属课程：概率论进阶" });
  await chosen.getByRole("button").click();
  await expect(page).toHaveURL(/\/learn\/22\/401$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(topic);
});

test("全屏画布可点击知识点并显示多个关联课时", async ({ page }) => {
  await setup(page, [target(), target(22, 401, "概率论进阶")]);
  test.skip(!await page.evaluate(() => document.fullscreenEnabled), "浏览器未启用全屏");
  await page.getByRole("button", { name: "全屏查看", exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await graphNode(page).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expect(page.getByRole("list", { name: "包含当前知识点的课程" })).toBeInViewport();
});

test("画布工具改变实际图谱尺寸，列表只保留可操作的全屏入口", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setup(page, []);
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  const tools = graph.getByRole("group", { name: "画布操作" });
  await expect.poll(() => graphNode(page).evaluate(element => element.getAnimations().length)).toBe(0);
  const width = () => graphNode(page).evaluate(element => element.getBoundingClientRect().width);
  const originalWidth = await width();
  await tools.getByRole("button", { name: "缩小", exact: true }).click();
  await tools.getByRole("button", { name: "缩小", exact: true }).click();
  await expect.poll(width).toBeCloseTo(originalWidth * .8, 0);
  await expect(tools.locator(".graph-zoom-value")).toHaveText("80%");
  await tools.getByRole("button", { name: "重置视图", exact: true }).click();
  await expect.poll(width).toBeCloseTo(originalWidth, 0);
  await tools.getByRole("button", { name: "放大", exact: true }).click();
  await expect.poll(width).toBeCloseTo(originalWidth * 1.1, 0);

  const fullscreen = graph.locator(".knowledge-plot-toolbar").getByRole("button", { name: /^(全屏查看|退出全屏)$/ });
  await expect(fullscreen).toBeInViewport();
  const checkFullscreenLayout = async () => {
    await expect(fullscreen).toHaveAttribute("aria-pressed", "true");
    const toolbar = await graph.locator(".knowledge-plot-toolbar").boundingBox();
    const canvas = await graph.locator(".graph-canvas").boundingBox();
    const controls = await graph.locator(".neo4j-plot-footer").boundingBox();
    expect(controls.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1);
    expect(canvas.y).toBeGreaterThanOrEqual(controls.y + controls.height - 1);
    await expect(fullscreen).toBeInViewport();
  };
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await fullscreen.click();
    await checkFullscreenLayout();
    await graph.screenshot({ path: testInfo.outputPath("graph-fullscreen.png"), animations: "disabled" });
    await fullscreen.click();
    await expect(fullscreen).toHaveAttribute("aria-pressed", "false");
  }

  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  await expect(graph.getByRole("list", { name: "当前图谱节点", exact: true })).toBeVisible();
  await expect(tools.getByRole("button")).toHaveCount(0);
  await expect(fullscreen).toHaveText("全屏查看");
  await expect(tools.locator(".graph-zoom-value")).toHaveCount(0);
  const hierarchy = graph.locator(".knowledge-hierarchy");
  const rootNode = hierarchy.locator(".kind-root .knowledge-hierarchy-node");
  const compactRootWidth = (await rootNode.boundingBox()).width;
  await graph.screenshot({ path: testInfo.outputPath("list-tools.png"), animations: "disabled" });
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await fullscreen.click();
    await checkFullscreenLayout();
    await expect(fullscreen).toHaveText("退出全屏");
    await expect.poll(async () => (await rootNode.boundingBox()).width).toBeGreaterThan(compactRootWidth * 1.3);
    const frame = await hierarchy.boundingBox();
    const columns = await hierarchy.locator(".knowledge-hierarchy-columns").boundingBox();
    expect(Math.abs(columns.x + columns.width / 2 - frame.x - frame.width / 2)).toBeLessThan(2);
    expect(columns.x).toBeGreaterThanOrEqual(frame.x);
    expect(columns.x + columns.width).toBeLessThanOrEqual(frame.x + frame.width);
    await expect(hierarchy.locator(".knowledge-hierarchy-edge").first()).toHaveAttribute("d", / C /);
    await graph.screenshot({ path: testInfo.outputPath("list-fullscreen.png"), animations: "disabled" });
    await page.evaluate(() => document.exitFullscreen());
    await expect(fullscreen).toHaveAttribute("aria-pressed", "false");
    await expect(fullscreen).toHaveText("全屏查看");
  }
});

test("知识小类向右连接真实课程，点击课程进入关联课时", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const queries = await setup(page, [target(), target(21, 303), target(22, 401, "概率论进阶")]);
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const list = graph.getByRole("list", { name: "当前图谱节点", exact: true });
  const knowledge = list.getByRole("button", { name: new RegExp(`^${topic}，`) });
  await knowledge.click();
  const courses = list.locator('[data-hierarchy-column^="courses:"]');
  await expect(courses.getByRole("button")).toHaveCount(2);
  await expect(page).toHaveURL(graphUrl());
  const source = await knowledge.getAttribute("data-graph-list-node");
  await expect.poll(() => list.locator(".knowledge-hierarchy-edge.is-course").evaluateAll((edges, source) => edges.filter(edge => edge.dataset.source === source).length, source)).toBe(2);
  await expect(list.getByRole("button", { name: /^全部大类，/ })).toBeInViewport();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const frame = await list.boundingBox(), last = await courses.getByRole("button").last().boundingBox();
      return last.x + last.width <= frame.x + frame.width;
    }).toBe(true);
    await expect(list.getByRole("button", { name: /^全部大类，/ })).toBeInViewport();
    await expect(list.locator('[data-hierarchy-column="categories"]').getByRole("button")).toBeInViewport();
    await graph.screenshot({ path: testInfo.outputPath(`knowledge-course-branches-${width}.png`), animations: "disabled" });
  }
  expect(queries).toEqual([{ category: scope[0], direction: scope[1], title: topic }]);
  await courses.getByRole("button", { name: /^概率论进阶，/ }).click();
  await expect(page).toHaveURL(/\/learn\/22\/401$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(topic);
});

test("知识小类没有已发布课程时保留分类并可查看方向课程", async ({ page }) => {
  await setup(page, []);
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const list = graph.getByRole("list", { name: "当前图谱节点", exact: true });
  await list.getByRole("button", { name: new RegExp(`^${topic}，`) }).click();
  const courses = list.locator('[data-hierarchy-column^="courses:"]');
  await expect(courses.getByRole("status")).toContainText("还没有关联到已发布的课程");
  await expect(list.getByRole("button", { name: /^全部大类，/ })).toBeVisible();
  await courses.getByRole("button", { name: "查看方向课程", exact: true }).click();
  await expect(page).toHaveURL(/\/catalog/);
});

test("从课程进入图谱时，可直接定位该课程的唯一关联课时", async ({ page }) => {
  await setup(page, [target(), target(22, 401, "概率论进阶")], { selection: { courseId: 22 } });
  await graphNode(page).press("Enter");
  await expect(page).toHaveURL(/\/learn\/22\/401$/);
});

test("从课时进入图谱时，优先返回已定位的关联课时", async ({ page }) => {
  await setup(page, [target(), target(21, 303)], { selection: { courseId: 21, lessonId: 303 } });
  await graphNode(page).click();
  await expect(page).toHaveURL(/\/learn\/21\/303$/);
});

test("下钻筛选后点击中心知识点也能进入对应课时", async ({ page }) => {
  await setup(page, [target()], { selection: { subject: topic } });
  await expect(graphNode(page)).toHaveClass(/center-node/);
  await graphNode(page).click();
  await expect(page).toHaveURL(/\/learn\/21\/302$/);
});

test("没有关联时留在当前节点，清楚区分未配置课时与方向课程", async ({ page }) => {
  await setup(page, []);
  await graphNode(page).click();
  await expect(page.locator(".knowledge-course-targets")).toContainText("这个知识点还没有关联到已发布的课程课时");
  await expect(page.locator(".node-detail h3")).toHaveText(topic);
  await expect(page).toHaveURL(graphUrl());
  await expect(page.getByRole("button", { name: "查看方向课程", exact: true })).toBeVisible();
});

test("知识点可通过明确关联进入不同标题的实际课时", async ({ page }) => {
  const lessonTitle = "估计量与抽样波动";
  await setup(page, [{ ...target(), lessonTitle, topicTitle: topic, matchType: "mapped" }]);
  await graphNode(page).click();
  await expect(page).toHaveURL(/\/learn\/21\/302$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(lessonTitle);
});

test("查找途中切换节点不会被旧请求带离新节点", async ({ page }) => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await setup(page, [target()], { delayTarget: held });
  try {
    const request = page.waitForRequest(request => new URL(request.url()).pathname === "/api/knowledge/course-targets");
    await graphNode(page).click();
    const oldLookup = await request;
    await expect(page.getByRole("button", { name: "正在查找对应课时…" })).toBeDisabled();
    const cancelled = page.waitForEvent("requestfailed", request => request === oldLookup);
    await graphNode(page, "条件概率").press("Enter");
    await cancelled;
    await expect(page.getByRole("button", { name: "查看方向课程", exact: true })).toBeVisible();
    await expect(page.locator(".node-detail h3")).toHaveText("条件概率");
    await expect(page).toHaveURL(graphUrl());
  } finally {
    release();
  }
});

test("拖拽知识点只移动节点，松开时不会跳转", async ({ page }) => {
  const queries = await setup(page, [target()]);
  const node = graphNode(page);
  await node.hover();
  const box = await node.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const start = await node.evaluate(element => element.style.left);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => node.evaluate(element => element.style.left)).not.toBe(start);
  expect(queries).toEqual([]);
  await expect(page).toHaveURL(graphUrl());
  await node.click();
  await expect(page).toHaveURL(/\/learn\/21\/302$/);
});

test("展开后节点持续浮动，直线跟随节点边缘并可暂停动效", async ({ page }) => {
  await setup(page, []);
  const stage = page.locator(".graph-stage");
  const node = graphNode(page);
  await expect.poll(() => stage.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  const position = () => node.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  });
  const initial = await position();
  await expect.poll(async () => {
    const current = await position();
    return Math.hypot(current.x - initial.x, current.y - initial.y);
  }).toBeGreaterThan(1);
  const geometry = await node.evaluate(element => {
    const stage = element.parentElement;
    const edge = [...stage.querySelectorAll("[data-graph-target]")].find(edge =>
      edge.dataset.graphTarget === element.dataset.graphNodeId
    ).querySelector(".neo4j-edge");
    const length = edge.getTotalLength();
    const matrix = edge.getScreenCTM();
    const start = edge.getPointAtLength(0).matrixTransform(matrix);
    const middle = edge.getPointAtLength(length / 2).matrixTransform(matrix);
    const end = edge.getPointAtLength(length).matrixTransform(matrix);
    const { left, top, width, height } = element.getBoundingClientRect();
    const radiusAtEnd = Math.hypot(end.x - left - width / 2, end.y - top - height / 2);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return {
      rimError: Math.abs(radiusAtEnd - (width / 2 - 1)),
      lineOffset: Math.abs(dx * (middle.y - start.y) - dy * (middle.x - start.x)) / Math.hypot(dx, dy)
    };
  });
  expect(geometry.rimError).toBeLessThan(.5);
  expect(geometry.lineOffset).toBeLessThan(.01);

  await page.getByRole("button", { name: "暂停动效", exact: true }).click();
  const paused = await position();
  await page.waitForTimeout(250);
  expect(await position()).toEqual(paused);
  await page.getByRole("button", { name: "继续动效", exact: true }).click();
  await expect.poll(async () => {
    const current = await position();
    return Math.hypot(current.x - paused.x, current.y - paused.y);
  }).toBeGreaterThan(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(node).toHaveCSS("--graph-drift-x", "0px");
  await expect(node).toHaveCSS("--graph-drift-y", "0px");
  const reduced = await position();
  await page.waitForTimeout(250);
  expect(await position()).toEqual(reduced);
});
