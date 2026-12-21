import { expect, test } from "@playwright/test";
import { setupCurriculum } from "./fixtures/curriculum-path";

const network = page => page.getByRole("region", { name: "课程知识网络", exact: true });
const detail = page => page.getByRole("complementary", { name: "知识点与课程课时详情" });

const associatedCourses = count => Array.from({ length: count }, (_, index) => ({
  courseId: 20 + index,
  title: index === 0 ? "C# WinForms 项目实践：从界面布局、事件处理到数据库访问的完整学习过程" : `课程 ${index + 1}：知识理解与项目实践`,
  categoryName: "软件工程", directionName: "Java", learningStage: "intermediate", inPlan: index < 3,
  lessons: [], completedLessons: index, totalLessons: 12, progressPercent: index === 0 ? 0 : Math.round(index / 12 * 100)
}));

test("关联课程在电脑端两列展示八门，长名称完整且进度对齐", async ({ page }, testInfo) => {
  const extras = associatedCourses(7);
  const state = await setupCurriculum(page, { associatedCourses: extras });
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/graph?view=path&courseId=12");
    const section = page.getByRole("region", { name: "关联课程选择", exact: true });
    const rows = section.locator(".curriculum-course");
    await expect(rows).toHaveCount(8);
    await expect(section.getByRole("heading", { name: /关联课程/ })).toContainText("8");
    await expect(rows.nth(1).locator("strong")).toHaveText(extras[0].title);
    const bounds = await rows.evaluateAll(elements => elements.map(element => {
      const title = element.querySelector("strong"), meter = element.querySelector(".curriculum-course-meter"), percent = element.querySelector(".curriculum-course-percent");
      const box = element.getBoundingClientRect(), meterBox = meter.getBoundingClientRect(), percentBox = percent.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, meterRight: meterBox.right, percentRight: percentBox.right, titleFits: title.scrollWidth <= title.clientWidth && title.scrollHeight <= title.clientHeight };
    }));
    expect(new Set(bounds.map(box => Math.round(box.left))).size).toBe(2);
    expect(new Set(bounds.map(box => Math.round(box.top))).size).toBe(4);
    expect(bounds.every(box => box.titleFits)).toBe(true);
    for (const column of [0, 1]) {
      const peers = bounds.filter((_, index) => index % 2 === column);
      expect(Math.max(...peers.map(box => box.percentRight)) - Math.min(...peers.map(box => box.percentRight))).toBeLessThan(1);
      expect(Math.max(...peers.map(box => box.meterRight)) - Math.min(...peers.map(box => box.meterRight))).toBeLessThan(1);
    }
    expect(await section.locator(".curriculum-courses").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(rows.first()).toHaveAttribute("aria-pressed", "true");
    expect(await rows.nth(1).locator(".curriculum-course-meter > i").evaluate(element => element.getBoundingClientRect().width)).toBe(0);
    await expect(rows.nth(1)).toHaveAttribute("title", /0\/12 课时完成/);
    await expect(rows.nth(1)).toHaveText(`${extras[0].title}0%`);
    await section.screenshot({ path: testInfo.outputPath(`associated-courses-${width}.png`) });
  }
  expect(state.writes).toEqual([]);
});

test("多门关联课程每组八门，翻组和切换课程保留顺序与当前位置", async ({ page }) => {
  const extras = associatedCourses(11);
  const state = await setupCurriculum(page, { associatedCourses: extras });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/graph?view=path&courseId=12");
  const section = page.getByRole("region", { name: "关联课程选择", exact: true });
  await expect(section.locator(".curriculum-course")).toHaveCount(8);
  await section.getByRole("button", { name: "下一组课程", exact: true }).click();
  await expect(section.locator(".curriculum-course")).toHaveCount(4);
  await expect(section.locator(".curriculum-course strong")).toHaveText(extras.slice(7).map(course => course.title));
  await section.locator(".curriculum-course").last().click();
  await expect(page).toHaveURL(/courseId=30/);
  await expect(section.locator(".curriculum-course").last()).toHaveAttribute("aria-pressed", "true");
  await expect(section.locator(".curriculum-course strong")).toHaveText(extras.slice(7).map(course => course.title));
  await expect(section.getByRole("button", { name: "下一组课程", exact: true })).toBeDisabled();
  await page.reload();
  await expect(section.locator(".curriculum-course").last()).toHaveAttribute("aria-pressed", "true");
  await expect(section.locator(".curriculum-course")).toHaveCount(4);
  expect(state.writes).toEqual([]);
});

for (const [entry, url] of [["个人路径", "/graph?view=path&courseId=12"], ["课程详情", "/course/12"]]) {
  test(`${entry}的节点浮动时连线贴合圆周，暂停和调整窗口后仍同步`, async ({ page }) => {
    const state = await setupCurriculum(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(url);
    if (entry === "课程详情") await page.locator(".course-tabbar").getByRole("button", { name: /知识图谱/ }).click();
    const node = network(page).getByRole("button", { name: /^继承，/ });
    await node.scrollIntoViewIfNeeded();
    const position = () => node.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return { x: bounds.x, y: bounds.y };
    });
    const geometryError = () => network(page).locator(".curriculum-canvas").evaluate(canvas => {
      const nodes = new Map([...canvas.querySelectorAll("[data-graph-node-id]")].map(element => {
        const bounds = element.getBoundingClientRect();
        return [element.dataset.graphNodeId, { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, radius: bounds.width / 2 }];
      }));
      return Math.max(...[...canvas.querySelectorAll("[data-graph-source]")].flatMap(edge => {
        const path = edge.querySelector("path");
        const length = path.getTotalLength(), matrix = path.getScreenCTM();
        const start = path.getPointAtLength(0).matrixTransform(matrix);
        const middle = path.getPointAtLength(length / 2).matrixTransform(matrix);
        const end = path.getPointAtLength(length).matrixTransform(matrix);
        const from = nodes.get(edge.dataset.graphSource), to = nodes.get(edge.dataset.graphTarget);
        const prerequisite = edge.dataset.graphRelation === "prerequisite";
        const errors = [
          Math.abs(Math.hypot(start.x - from.x, start.y - from.y) - from.radius + 1),
          Math.abs(Math.hypot(end.x - to.x, end.y - to.y) - to.radius - (prerequisite ? 3 : -1))
        ];
        if (!prerequisite) errors.push(Math.abs((end.x - start.x) * (middle.y - start.y) - (end.y - start.y) * (middle.x - start.x)) / Math.hypot(end.x - start.x, end.y - start.y));
        return errors;
      }));
    });
    const initial = await position();
    await expect.poll(async () => {
      const current = await position();
      return Math.hypot(current.x - initial.x, current.y - initial.y);
    }).toBeGreaterThan(1);
    await expect.poll(geometryError).toBeLessThan(.5);
    await network(page).getByRole("button", { name: "暂停动效", exact: true }).click();
    const paused = await position();
    await page.waitForTimeout(250);
    expect(await position()).toEqual(paused);
    await network(page).getByRole("button", { name: "继续动效", exact: true }).click();
    const resumed = await position();
    await expect.poll(async () => {
      const current = await position();
      return Math.hypot(current.x - resumed.x, current.y - resumed.y);
    }).toBeGreaterThan(1);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect.poll(geometryError).toBeLessThan(.5);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => node.evaluate(element => element.style.getPropertyValue("--graph-drift-x"))).toBe("0px");
    const stationary = await position();
    await page.waitForTimeout(250);
    expect(await position()).toEqual(stationary);
    await expect.poll(geometryError).toBeLessThan(.5);
    await page.getByRole("textbox", { name: "搜索路径知识点" }).fill("继承");
    await expect(network(page).locator(".curriculum-topic")).toHaveCount(1);
    await expect.poll(geometryError).toBeLessThan(.5);
    expect(state.writes).toEqual([]);
  });
}

test("图谱位于课程列表上方，切换课程保留列表顺序和内部排版", async ({ page }) => {
  await setupCurriculum(page, { courseCards: true });
  await page.goto("/graph?view=path&courseId=12");
  const cards = page.getByLabel("路径关联课程");
  await expect(cards.locator("button strong")).toHaveText(["面向对象系统分析与设计", "Java 应用实践", "Java 并发练习"]);
  const layout = () => cards.locator("button").evaluateAll(elements => elements.map(element => ({ title: element.querySelector("strong").textContent, left: element.offsetLeft, top: element.getBoundingClientRect().top - element.parentElement.getBoundingClientRect().top })));
  const before = await layout();
  expect((await network(page).boundingBox()).y).toBeLessThan((await cards.boundingBox()).y);
  await page.evaluate(() => { window.__courseCards = document.querySelector(".curriculum-courses"); });
  await cards.getByRole("button", { name: /Java 应用实践/ }).click();
  await expect(cards.getByRole("button", { name: /Java 应用实践/ })).toHaveAttribute("aria-pressed","true");
  await expect(page).toHaveURL(/courseId=13/);
  await expect(network(page).locator(".curriculum-root")).toContainText("Java 应用实践");
  expect(await layout()).toEqual(before);
  expect(await page.evaluate(() => window.__courseCards === document.querySelector(".curriculum-courses"))).toBe(true);
  await expect(cards.getByRole("button", { name: /Java 应用实践/ })).toBeInViewport();
  await page.reload();
  await expect(cards.locator("button strong")).toHaveText([...before.map(course => course.title), "Java 语法基础"]);
  await expect(cards.getByRole("button", { name: /Java 应用实践/ })).toHaveAttribute("aria-pressed","true");
});

test("图谱首屏进入规划师，选择按目标生成路线后进入六问，不自动生成路线或出题", async ({ page }) => {
  const state = await setupCurriculum(page);
  const planningWrites = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && /^\/api\/learning\/(planning|profile)(\/|$)/.test(path)) planningWrites.push(path);
  });
  await page.goto("/graph");
  const planner = page.getByRole("region", { name: "AI 学习路径规划", exact: true });
  await expect(planner).toBeInViewport();
  await planner.getByRole("button", { name: "调整并重新规划", exact: true }).click();
  await expect(page).toHaveURL(/\/planning$/);
  await expect(page.getByRole("heading", { name: "学习路径规划师", level: 1 })).toBeVisible();
  const choices = page.getByRole("region", { name: "选择规划方式" });
  await expect(choices.getByRole("button", { name: "选择经典路线" })).toBeVisible();
  await choices.getByRole("button", { name: "按目标生成路线" }).click();
  await expect(page).toHaveURL(/\/planning\?mode=personalized$/);
  const questions = page.getByRole("region", { name: "学习规划对话" });
  await expect(questions.getByText("第 1 / 6 问", { exact: true })).toBeVisible();
  await expect(questions.getByRole("heading", { name: "你现在最想学习什么？", exact: true })).toBeVisible();
  expect(planningWrites).toEqual([]);
  expect(state.generationCalls).toBe(0);
  expect(state.writes).toEqual([]);
});

test("一个旧计划步骤展开成知识与课时网络，点击知识点可准确进入课时再定位回来", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.goto("/graph?view=path&pathId=linked-path");
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(8);
  await expect(network(page).locator(".curriculum-coverage-edge")).toHaveCount(8);
  await expect(network(page).locator(".curriculum-prerequisite-edge[marker-end]")).toHaveCount(4);
  await network(page).getByRole("button", { name: /^面向对象，/ }).click();
  await expect(detail(page).getByRole("heading", { name: "面向对象", exact: true })).toBeVisible();
  await expect(detail(page).getByRole("button", { name: /数据类型与变量/ })).toBeVisible();
  expect(state.writes).toEqual([]);
  await detail(page).getByRole("button", { name: /面向对象 · 图文精讲/ }).click();
  await expect(page).toHaveURL(/\/learn\/12\/103$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("面向对象 · 图文精讲");
  await page.getByRole("region", { name: "本节知识关联" }).getByRole("button", { name: "在图谱中查看" }).click();
  await expect(page).toHaveURL(/courseId=12&lessonId=103/);
  await expect(detail(page).getByRole("heading", { name: "面向对象", exact: true })).toBeVisible();
  await page.reload();
  await expect(detail(page).locator(".is-located")).toContainText("面向对象 · 图文精讲");
  expect(state.generationCalls).toBe(0);
});

test("完成实际关联课时后返回图谱更新覆盖进度，未自测不显示达标", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.goto("/learn/12/103");
  await page.getByRole("button", { name: "完成本课", exact: true }).click();
  await expect(page.getByRole("button", { name: "本课时已完成", exact: true })).toBeDisabled();
  expect(state.writes.some(input => input.eventType === "completed")).toBe(true);
  await page.getByRole("region", { name: "本节知识关联" }).getByRole("button", { name: "在图谱中查看" }).click();
  await expect(detail(page).locator(".curriculum-state")).toHaveText("学习中");
  await expect(detail(page).locator(".curriculum-evidence dd")).toHaveText(["50%", "暂无自测"]);
});

test("状态与知识搜索只筛选视图，不写学习记录，先修节点可继续选中", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.goto("/graph");
  await expect(page.locator(".curriculum-instructions p")).toBeHidden();
  await page.getByRole("combobox", { name: "知识学习状态" }).selectOption("review");
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(1);
  await expect(network(page).locator(".curriculum-coverage-edge")).toHaveCount(1);
  await expect(network(page).locator(".curriculum-prerequisite-edge")).toHaveCount(0);
  await network(page).getByRole("button", { name: /^多态，/ }).click();
  await detail(page).getByRole("button", { name: /继承/ }).click();
  await expect(detail(page).getByRole("heading", { name: "继承", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "知识学习状态" })).toHaveValue("all");
  await page.getByRole("textbox", { name: "搜索路径知识点" }).fill("没有这个知识点");
  await expect(network(page)).toContainText("没有符合条件的知识点");
  expect(state.writes).toEqual([]);
});

test("没有旧计划也可以选择真实课程查看图谱，切换与刷新保留课程定位", async ({ page }) => {
  await setupCurriculum(page, { available: false });
  await page.goto("/graph");
  await expect(page.getByRole("heading", { name: "从一门真实课程开始连接知识" })).toBeVisible();
  const overview = page.getByRole("region", { name: "课程知识路径概况" });
  await overview.getByRole("button", { name: "选择课程", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "选择课程" });
  await picker.getByRole("searchbox", { name: "搜索课程或方向" }).fill("面向对象");
  await picker.getByRole("button", { name: "面向对象系统分析与设计", exact: true }).click();
  await expect(page).toHaveURL(/view=path&courseId=12$/);
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(8);
  await page.reload();
  await expect(overview.getByRole("button", { name: /当前课程.*面向对象系统分析与设计/ })).toBeVisible();
});

test("电脑端课程选择器先显示当前范围，全部课程可分类搜索且弹层完整可见", async ({ page }) => {
  const title = "自然语言处理入门：文本表示、中文分词、长文分类与多语言评估方法";
  await page.setViewportSize({ width: 1280, height: 900 });
  await setupCurriculum(page, { extraCourses: Array.from({ length: 24 }, (_, index) => ({
    courseId: 100 + index,
    title: index ? `深度学习专题 ${index}` : title,
    categoryName: "人工智能",
    directionName: "机器学习"
  })) });
  await page.goto("/graph?view=path&courseId=12");
  const trigger = page.getByRole("region", { name: "课程知识路径概况" }).getByRole("button", { name: /当前课程.*面向对象系统分析与设计/ });
  const picker = page.getByRole("dialog", { name: "选择课程" });
  const search = picker.getByRole("searchbox", { name: "搜索课程或方向" });
  await trigger.click();
  await expect(picker.getByRole("list", { name: "可选课程" }).getByRole("button")).toHaveCount(1);
  await expect(picker.getByRole("button", { name: /面向对象系统分析与设计/ })).toHaveAttribute("aria-current", "true");
  await picker.getByRole("button", { name: "全部课程", exact: true }).click();
  await picker.getByRole("button", { name: /^人工智能/ }).click();
  await expect(picker.getByRole("list", { name: "可选课程" }).getByRole("button")).toHaveCount(24);
  await expect.poll(() => picker.evaluate(dialog => {
    const bounds = dialog.getBoundingClientRect();
    const results = dialog.querySelector(".curriculum-picker-results");
    const rowTitle = results.querySelector("strong");
    return bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight &&
      bounds.left >= 0 && results.scrollHeight > results.clientHeight &&
      rowTitle.scrollWidth <= rowTitle.clientWidth && rowTitle.scrollHeight <= rowTitle.clientHeight;
  })).toBe(true);
  await search.fill("多语言评估");
  await expect(picker.getByRole("list", { name: "可选课程" }).getByRole("button")).toHaveCount(1);
  await expect(picker.getByRole("button", { name: new RegExp(title) })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(search).toHaveValue("");
  await expect(picker.getByRole("list", { name: "可选课程" }).getByRole("button")).toHaveCount(1);
});

test("课程页的知识图谱使用实际课时连接，可进入个人路径", async ({ page }) => {
  await setupCurriculum(page);
  await page.goto("/course/12");
  await page.locator(".course-tabbar").getByRole("button", { name: /知识图谱/ }).click();
  await expect(page.getByRole("region", { name: "本课程知识图谱" })).toBeVisible();
  await expect(page.locator(".course-content-side")).toHaveCount(0);
  await network(page).getByRole("button", { name: /^面向对象，/ }).click();
  await expect(detail(page)).toContainText("面向对象 · 讲解视频");
  await page.getByRole("button", { name: "在我的路径中查看" }).click();
  await expect(page).toHaveURL(/view=path&courseId=12$/);
});

test("从个人路径进入 Neo4j 保留课程定位，分批显示实时节点，操作栏不遮挡画布", async ({ page }) => {
  await setupCurriculum(page);
  const topics = Array.from({ length: 12 }, (_, index) => ({
    id: `java-topic-${index}`, label: `Java 基础知识 ${index + 1}`, learningStage: "foundation",
    path: ["软件工程", "Java", `Java 基础知识 ${index + 1}`], type: "knowledge"
  }));
  await page.route("**/api/knowledge/categories/tree", route => route.fulfill({ json: {
    categories: [{ label: "软件工程", children: [{ label: "Java", children: topics }] }]
  } }));
  await page.route("**/api/knowledge-graph?*", route => route.fulfill({ json: {
    source: "neo4j",
    nodes: [{ id: "java-root", type: "root", label: "Java" }, ...topics],
    links: topics.map(topic => ({ source: "java-root", target: topic.id, type: "CONTAINS" }))
  } }));
  await page.goto("/graph?view=path&courseId=12&lessonId=103");
  await expect(network(page)).toBeVisible();
  const nav = page.getByRole("navigation", { name: "图谱视图" });
  await nav.getByRole("button", { name: "知识图谱", exact: true }).click();
  await expect(page).toHaveURL(/courseId=12&lessonId=103&mode=knowledge&subject=Java$/);
  await expect(page.locator(".graph-source-status")).toHaveText("Neo4j 实时数据");
  await expect(page.locator(".graph-stage button")).toHaveCount(4);
  await page.locator(".graph-stage").getByRole("button", { name: /^基础课程，/ }).click();
  await expect(page.locator(".graph-stage button")).toHaveCount(9);
  await page.getByRole("button", { name: "下一页节点" }).click();
  await expect(page.locator(".graph-stage")).toContainText("Java 基础知识 12");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => {
      const canvas = document.querySelector(".graph-canvas").getBoundingClientRect();
      const detail = document.querySelector(".node-detail").getBoundingClientRect();
      const controls = document.querySelector(".graph-tools").getBoundingClientRect();
      return (canvas.bottom <= controls.top || controls.bottom <= canvas.top) && (canvas.right <= detail.left || canvas.bottom <= detail.top) &&
        document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
  }
  await nav.getByRole("button", { name: "我的学习路径", exact: true }).click();
  await expect(page).toHaveURL(/view=path&courseId=12&lessonId=103$/);
});

test("Java 同义知识点合并，旧名称可搜索并保留进度与关系", async ({ page }) => {
  await setupCurriculum(page);
  const path = ["软件工程", "Java"];
  const topics = ["数据类型与变量", "变量与数据类型", "流程控制"].map((label, id) => ({
    id: `java-topic-${id}`, label, type: "knowledge", path: [...path, label], learningStage: "foundation"
  }));
  await page.route("**/api/knowledge/categories/tree", route => route.fulfill({ json: {
    categories: [{ label: path[0], children: [{ label: path[1], children: topics }] }]
  } }));
  await page.route("**/api/knowledge-graph?*", route => route.fulfill({ json: {
    source: "neo4j",
    nodes: [{ id: "java-root", label: path[1], type: "root" }, ...topics],
    links: [
      ...topics.map(topic => ({ source: "java-root", target: topic.id, type: "CONTAINS" })),
      { source: topics[1].id, target: topics[2].id, type: "PREREQUISITE_OF" }
    ]
  } }));
  await page.route("**/api/learning/knowledge-progress", route => route.fulfill({ json: [
    { subject: "Java", knowledgeNode: topics[1].label, progress: 100 }
  ] }));

  await page.goto("/graph?view=catalog&mode=knowledge&subject=Java");
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("软件工程 / Java");
  await page.getByRole("group", { name: "图谱学习阶段" }).getByRole("button", { name: "基础课程" }).click();
  await expect(graph.getByRole("button", { name: /^数据类型与变量，已完成$/ })).toHaveCount(1);
  await expect(graph.getByRole("button", { name: /^变量与数据类型，/ })).toHaveCount(0);
  await expect(graph.locator(".neo4j-edge")).toHaveCount(3);
  await expect(page.locator(".neo4j-progress-total")).toHaveText("已完成 1/2");

  await page.getByRole("textbox", { name: "搜索知识点" }).fill(topics[1].label);
  await expect(graph.getByRole("button", { name: /^数据类型与变量，已完成$/ })).toBeVisible();
  await expect(graph.getByText("1 个匹配节点", { exact: true })).toBeVisible();
});

test("网络错误保留重试入口，恢复后加载真实关联", async ({ page }) => {
  const state = await setupCurriculum(page, { fail: true });
  await page.goto("/graph");
  await expect(page.getByRole("alert")).toContainText("课程知识关联暂不可用");
  state.failed = false;
  await page.getByRole("button", { name: "重新加载", exact: true }).click();
  await expect(network(page)).toBeVisible();
});

test("图谱与详情在不同电脑分辨率下分开，节点和文字不被截断", async ({ page }, testInfo) => {
  await setupCurriculum(page);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/graph?view=path&courseId=12&lessonId=103");
  for (const width of [1920, 1440, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => page.evaluate(() => {
      const canvas = document.querySelector(".curriculum-canvas")?.getBoundingClientRect();
      const detail = document.querySelector(".curriculum-topic-detail")?.getBoundingClientRect();
      if (!canvas || !detail) return false;
      const buttons = [...document.querySelectorAll(".curriculum-canvas > button")];
      const circular = buttons.every(button => getComputedStyle(button).borderTopLeftRadius === "50%");
      const nodes = buttons.map(node => node.getBoundingClientRect());
      const contained = nodes.every(node => node.left >= canvas.left && node.right <= canvas.right && node.top >= canvas.top && node.bottom <= canvas.bottom);
      const distinct = nodes.every((node, index) => nodes.slice(index + 1).every(other => {
        const dx = node.left + node.width / 2 - other.left - other.width / 2;
        const dy = node.top + node.height / 2 - other.top - other.height / 2;
        return Math.hypot(dx, dy) > (node.width + other.width) / 2;
      }));
      return document.documentElement.scrollWidth <= innerWidth &&
        (canvas.right <= detail.left || canvas.bottom <= detail.top) && circular && contained && distinct;
    })).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`curriculum-path-${width}.png`), fullPage: true });
  }
  expect(errors).toEqual([]);
});
