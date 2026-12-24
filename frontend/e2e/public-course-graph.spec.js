import { expect, test } from "@playwright/test";

const categories = [
  { id: 1, name: "软件工程", directions: [{ id: 10, name: "Java" }, { id: 11, name: "Python" }, { id: 12, name: "C#" }] },
  { id: 2, name: "人工智能", directions: [{ id: 20, name: "机器学习" }] },
  ...["大数据", "云计算", "网络安全", "移动与物联网", "考研备考"].map((name, index) => ({ id: index + 3, name, directions: name === "考研备考" ? ["考研数学","考研英语","考研政治","计算机408"].map((name,index) => ({id:70+index,name})) : [] }))
];
const courses = [
  ...Array.from({ length: 10 }, (_, index) => ({ id: index + 101, title: index === 0 ? "变量入门" : `Java 基础练习 ${index + 1}`, categoryId: 1, directionId: 10, learningStage: "foundation" })),
  { id: 201, title: "Java 接口实战", categoryId: 1, directionId: 10, learningStage: "intermediate" },
  { id: 301, title: "Java 并发进阶", categoryId: 1, directionId: 10, learningStage: "advanced" },
  { id: 401, title: "Python 变量入门", categoryId: 1, directionId: 11, learningStage: "foundation" },
  { id: 501, title: "高等数学", categoryId: 7, directionId: 70, categoryName: "考研备考", directionName:"考研数学", learningStage:"foundation" },
  { id: 502, title: "线性代数综合题", categoryId: 7, directionId: 70, categoryName: "考研备考", directionName:"考研数学", learningStage:"advanced" },
  { id: 503, title: "数据结构与计算机组成", categoryId: 7, directionId: 73, categoryName: "考研备考", directionName:"计算机408", learningStage:"intermediate" }
];
const canvas = page => page.locator(".public-course-canvas");

test("公共目录和 Neo4j 列表可逐级进入，目录请求合并缓存", async ({ page }, testInfo) => {
  const state = await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  let categoryRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/categories") categoryRequests += 1; });
  await page.goto("/graph?view=catalog");
  await page.getByRole("button", { name: "知识目录", exact: true }).click();
  const list = page.getByRole("list", { name: "当前图谱节点" });
  await list.getByRole("button", { name: /^软件工程/ }).click();
  await list.getByRole("button", { name: /^Java/ }).click();
  await list.getByRole("button", { name: /^中级课程/ }).click();
  await list.getByRole("button", { name: /^Java 接口实战/ }).click();
  await expect(page).toHaveURL(/\/course\/201$/);
  expect(categoryRequests).toBe(1);
  await page.goto("/graph?view=path");
  await page.getByRole("navigation", { name: "图谱视图" }).getByRole("button", { name: "知识图谱", exact: true }).click();
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const knowledgeList = graph.getByRole("list", { name: "当前图谱节点" });
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const nodes = knowledgeList.getByRole("button");
    const first = await nodes.nth(0).boundingBox(), second = await nodes.nth(1).boundingBox(), third = await nodes.nth(2).boundingBox();
    const frame = await knowledgeList.boundingBox();
    expect(Math.abs(first.y + first.height / 2 - frame.y - frame.height / 2)).toBeLessThan(4);
    const categoriesColumn = knowledgeList.locator('[data-hierarchy-column="categories"]');
    await expect(categoriesColumn.getByRole("button")).toHaveCount(7);
    const categoryBoxes = await categoriesColumn.getByRole("button").evaluateAll(buttons => buttons.map(button => ({ top: button.getBoundingClientRect().top, bottom: button.getBoundingClientRect().bottom, height: button.getBoundingClientRect().height })));
    expect(categoryBoxes.every(box => box.top >= frame.y && box.bottom <= frame.y + frame.height && box.height <= 50)).toBe(true);
    expect(await categoriesColumn.locator("ul").evaluate(element => element.scrollHeight <= element.clientHeight)).toBe(true);
    expect(second.x).toBeGreaterThan(first.x + first.width);
    expect(Math.abs(second.x - third.x)).toBeLessThan(1);
    expect(third.y).toBeGreaterThan(second.y + second.height);
    const parentId = await nodes.first().getAttribute("data-graph-list-node");
    await expect(nodes.nth(1)).toHaveAttribute("data-graph-parent-id", parentId);
    await expect(nodes.nth(2)).toHaveAttribute("data-graph-parent-id", parentId);
    await expect(knowledgeList.locator(".graph-list-connector")).toHaveCount(0);
    expect((await graph.locator(".graph-canvas").boundingBox()).height).toBeLessThanOrEqual((await knowledgeList.boundingBox()).height + 1);
    await nodes.first().focus();
    await nodes.first().press("ArrowRight");
    await expect(nodes.nth(1)).toBeFocused();
    await nodes.nth(1).press("ArrowDown");
    await expect(nodes.nth(2)).toBeFocused();
    await nodes.nth(2).press("ArrowLeft");
    await expect(nodes.first()).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await graph.screenshot({ path: testInfo.outputPath(`knowledge-hierarchy-${width}.png`), animations: "disabled" });
  }
  await knowledgeList.getByRole("button", { name: /^软件工程/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("软件工程");
  await graph.getByRole("button", { name: "图谱视图", exact: true }).click();
  await expect(graph.locator(".graph-stage")).toBeVisible();
  expect(state.writes).toEqual([]);
});
test("Neo4j 列表在普通和全屏下横向铺开，展开与返回后各列仍在画布内", async ({ page }, testInfo) => {
  const state = await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/graph?view=catalog&mode=knowledge");
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const list = graph.getByRole("list", { name: "当前图谱节点" });
  const directions = list.locator('[data-hierarchy-column="directions"]');
  const stages = list.locator('[data-hierarchy-column="stages"]');
  const checkLayout = async () => {
    await expect.poll(() => list.evaluate(root => {
      const frame = root.closest(".graph-canvas").getBoundingClientRect();
      const cards = [...root.querySelectorAll("[data-hierarchy-column]")].map(column =>
        column.querySelector("[data-graph-list-node]")?.getBoundingClientRect()
      ).filter(Boolean);
      return {
        wide: cards.at(-1).right >= frame.left + frame.width * 0.8,
        separated: cards.every((card, i) => !i || card.left > cards[i - 1].right),
        visible: cards.every(card => card.left >= frame.left - 1 && card.right <= frame.right + 1),
        noOverflow: root.scrollWidth <= root.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth
      };
    })).toEqual({ wide: true, separated: true, visible: true, noOverflow: true });
  };

  await list.getByRole("button", { name: /^软件工程，/ }).click();
  await expect(directions.getByRole("button")).toHaveCount(3);
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await checkLayout();
    await graph.screenshot({ path: testInfo.outputPath(`directions-${width}.png`), animations: "disabled" });
    await graph.getByRole("button", { name: "全屏查看", exact: true }).click();
    await expect.poll(() => graph.evaluate(node => document.fullscreenElement === node)).toBe(true);
    await checkLayout();
    await graph.screenshot({ path: testInfo.outputPath(`directions-fullscreen-${width}.png`), animations: "disabled" });
    await directions.getByRole("button", { name: /^Java，/ }).click();
    await expect(stages.getByRole("button")).toHaveCount(3);
    await checkLayout();
    await graph.getByRole("button", { name: "返回上一级", exact: true }).click();
    await expect(stages).toHaveCount(0);
    await expect(directions.getByRole("button")).toHaveCount(3);
    await checkLayout();
    await graph.getByRole("button", { name: "退出全屏", exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await checkLayout();
  }
  await page.route("**/api/knowledge/course-targets?*", route => route.fulfill({
    json: { code: 200, data: [{ courseId: 101, lessonId: 701, courseTitle: "Java 基础：变量的定义与使用", lessonTitle: "变量讲解", topicTitle: "变量" }] }
  }));
  await directions.getByRole("button", { name: /^Java，/ }).click();
  await list.locator('[data-hierarchy-column="topics"] button').first().click();
  await expect(list.locator(".kind-course button")).toContainText("变量的定义与使用");
  await expect(list.locator("[data-hierarchy-column]")).toHaveCount(6);
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await checkLayout();
  }
  expect(state.writes).toEqual([]);
});

test("知识分类按阶梯分支展开，阶段互为同级，展开后保留上级", async ({ page }, testInfo) => {
  const state = await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/graph?view=catalog&mode=knowledge");
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const list = graph.getByRole("list", { name: "当前图谱节点" });
  await list.getByRole("button", { name: /^软件工程，/ }).click();
  await list.getByRole("button", { name: /^Java，/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("软件工程 / Java");
  await expect(list.getByRole("button", { name: /^全部大类，/ })).toBeVisible();
  await expect(list.locator('[data-hierarchy-column="categories"]').getByRole("button")).toHaveCount(7);
  const parent = list.getByRole("button", { name: /^Java，/ });
  const stages = ["基础课程", "中级课程", "进阶课程"].map(label => list.getByRole("button", { name: new RegExp(`^${label}，`) }));
  const parentId = await parent.getAttribute("data-graph-list-node");
  for (const stage of stages) await expect(stage).toHaveAttribute("data-graph-parent-id", parentId);
  const targets = await Promise.all(stages.map(stage => stage.getAttribute("data-graph-list-node")));
  await expect.poll(async () => graph.locator(".knowledge-hierarchy-edge").evaluateAll((edges, parentId) => edges.filter(edge => edge.dataset.source === parentId).length, parentId)).toBe(3);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await Promise.all(stages.map(stage => stage.boundingBox()));
    expect(Math.abs(boxes[0].x - boxes[1].x)).toBeLessThan(1);
    expect(boxes[1].y).toBeGreaterThan(boxes[0].y + boxes[0].height);
    expect(await list.locator(".knowledge-hierarchy-edge").evaluateAll((edges, targets) => edges.some(edge => targets.includes(edge.dataset.source) && targets.includes(edge.dataset.target)), targets)).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`knowledge-branches-${width}.png`), animations: "disabled" });
  }
  await stages[0].click();
  await expect(list.getByRole("button", { name: /^软件工程，/ })).toBeVisible();
  await list.getByRole("button", { name: /^Java，/ }).click();
  await expect(page.getByRole("group", { name: "图谱学习阶段" }).getByRole("button", { name: "全部阶段", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("button", { name: /^中级课程，/ })).toBeVisible();
  await list.getByRole("button", { name: /^软件工程，/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("软件工程");
  expect(state.writes).toEqual([]);
});
const center = page => canvas(page).getByRole("heading", { level: 2 });
const clickNode = (page, name) => canvas(page).getByRole("button", { name: `打开：${name}`, exact: true }).click();

async function setup(page, { failCategories = false, delayedCourses = false } = {}) {
  const state = { queries: [], knowledgeCalls: 0, writes: [], failCategories, release: null };
  const gate = delayedCourses ? new Promise(resolve => { state.release = resolve; }) : Promise.resolve();
  await page.addInitScript(() => { localStorage.setItem("learning_user", JSON.stringify({ id: 80, name: "分层图谱学生", role: "student" })); localStorage.setItem("learning_token", "catalog-graph-token"); });
  await page.route("**/api/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (!path.startsWith("/api/")) return route.continue();
    if (request.method() !== "GET") state.writes.push(path);
    let data = {};
    if (path === "/api/preferences") data = { subjects: ["Java"] };
    if (path === "/api/learning/profile") data = { needsPlanning: false };
    if (path === "/api/categories") {
      if (state.failCategories) return route.fulfill({ status: 503, json: { code: 503, message: "分类暂不可用" } });
      data = categories;
    }
    if (path === "/api/knowledge/categories/tree") data = { categories: categories.map(category => ({
      label: category.name,
      children: category.directions.map(direction => ({
        label: direction.name,
        children: direction.name === "Java" ? [{ label: "变量" }] : []
      }))
    })) };
    if (path === "/api/knowledge-graph") { state.knowledgeCalls++; data = { source: "category", nodes: [], links: [] }; }
    if (path === "/api/learning/knowledge-map") data = { version: 1, path: { available: false }, courses: [], availableCourses: [], topics: [], relations: [], recommendation: {}, unmappedSteps: [] };
    if (path === "/api/courses") {
      state.queries.push(Object.fromEntries(url.searchParams));
      let list = courses.filter(course => (!url.searchParams.get("categoryId") || String(course.categoryId) === url.searchParams.get("categoryId")) && (!url.searchParams.get("directionId") || String(course.directionId) === url.searchParams.get("directionId")) && (!url.searchParams.get("learningStage") || course.learningStage === url.searchParams.get("learningStage")) && (!url.searchParams.get("keyword") || course.title.includes(url.searchParams.get("keyword"))));
      const size = Number(url.searchParams.get("pageSize") || 12), num = Number(url.searchParams.get("pageNum") || 1), total = list.length;
      data = { list: list.slice((num - 1) * size, num * size), total, totalPages: Math.ceil(total / size), pageNum: num, pageSize: size };
      await gate;
    }
    if (/^\/api\/courses\/\d+$/.test(path)) {
      const course = courses.find(course => course.id === Number(path.split("/").at(-1)));
      data = { ...course, teacher: "课程教师", subject: "Java", type: "material", outline: { chapters: [{ id: 1, title: "概念准备", lessons: [{ id: 701, title: "变量讲解", lessonType: "article", contentText: "变量保存程序运行时使用的数据。" }] }] } };
    }
    await route.fulfill({ json: { code: 200, data } }).catch(() => {});
  });
  return state;
}

async function openJava(page) {
  await page.goto("/graph?view=catalog");
  await clickNode(page, "软件工程");
  await clickNode(page, "Java");
}

test("每次只显示下一层，知度课程到阶段课程再直接打开实际课程", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/graph?view=catalog");
  await expect(center(page)).toHaveText("知度课程");
  await expect(canvas(page).locator("[data-catalog-kind=category]")).toHaveCount(7);
  await expect(canvas(page).getByRole("button", { name: "打开：Java", exact: true })).toHaveCount(0);
  await clickNode(page, "软件工程");
  await expect(center(page)).toHaveText("软件工程");
  await expect(canvas(page).locator("[data-catalog-kind=direction]")).toHaveCount(3);
  await expect(canvas(page).getByRole("button", { name: "打开：基础课程", exact: true })).toHaveCount(0);
  await clickNode(page, "Java");
  await expect(center(page)).toHaveText("Java");
  await expect(canvas(page).locator("[data-catalog-kind=stage]")).toHaveCount(3);
  await expect(canvas(page)).toContainText("中级课程");
  await clickNode(page, "基础课程");
  await expect(center(page)).toHaveText("基础课程");
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(8);
  expect(state.queries.at(-1)).toMatchObject({ categoryId: "1", directionId: "10", learningStage: "foundation", pageSize: "8" });
  expect(state.knowledgeCalls).toBe(0);
  expect(state.writes).toEqual([]);
  await canvas(page).getByRole("button", { name: "进入课程：变量入门", exact: true }).click();
  await expect(page).toHaveURL(/\/course\/101$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("变量入门");
});

test("独立总分类按钮、上一级和面包屑都能返回正确层级", async ({ page }) => {
  await setup(page);
  await openJava(page);
  await clickNode(page, "基础课程");
  await page.getByRole("button", { name: "返回上一级", exact: true }).click();
  await expect(center(page)).toHaveText("Java");
  await page.getByRole("navigation", { name: "课程分类路径" }).getByRole("button", { name: "软件工程", exact: true }).click();
  await expect(center(page)).toHaveText("软件工程");
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  await expect(center(page)).toHaveText("知度课程");
  await expect(page).toHaveURL(/\/graph\?view=catalog$/);
});

test("考研图谱按科目直接展开课程，不出现阶段且兼容旧阶段链接", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/graph?view=catalog");
  await clickNode(page,"考研备考");
  await expect(canvas(page).locator("[data-catalog-kind=direction]")).toHaveCount(4);
  await expect(canvas(page)).toContainText("专业课（408）");
  await clickNode(page,"数学");
  await expect(center(page)).toHaveText("数学");
  await expect(canvas(page).locator("[data-catalog-kind=stage]")).toHaveCount(0);
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(2);
  expect(state.queries.at(-1)).toMatchObject({categoryId:"7",directionId:"70"});
  expect(state.queries.at(-1)).not.toHaveProperty("learningStage");
  await page.goto("/graph?view=catalog&categoryId=7&directionId=70&stage=advanced");
  await expect(page).not.toHaveURL(/stage=/);
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(2);
  await page.getByRole("button",{name:"返回上一级",exact:true}).click();
  await expect(center(page)).toHaveText("考研备考");
  await clickNode(page,"专业课（408）");
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(1);
  await canvas(page).getByRole("button",{name:"进入课程：数据结构与计算机组成",exact:true}).click();
  await expect(page).toHaveURL(/\/course\/503$/);
});

test("首页考研按科目筛选，清除先前阶段限制，课程标签显示科目", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/home");
  await page.getByRole("group",{name:"课程学习阶段"}).getByRole("button",{name:"进阶课程",exact:true}).click();
  await page.getByRole("tab",{name:"考研备考",exact:true}).click();
  await expect(page.getByRole("group",{name:"课程学习阶段"})).toHaveCount(0);
  const subjects=page.getByRole("group",{name:"考研课程科目"});
  await subjects.getByRole("button",{name:"数学",exact:true}).click();
  await expect(page.locator(".studio-course-grid .resource-card")).toHaveCount(2);
  expect(state.queries.at(-1)).not.toHaveProperty("learningStage");
  await expect(page.locator(".studio-course-grid .course-level-row > span:first-child")).toHaveText(["数学","数学"]);
  await subjects.getByRole("button",{name:"专业课（408）",exact:true}).click();
  await expect(page.locator(".studio-course-grid .resource-card")).toHaveCount(1);
  await expect(page.locator(".studio-course-grid .course-level-row")).toContainText("专业课（408）");
  await page.getByRole("tab",{name:"软件工程",exact:true}).click();
  await expect(page.getByRole("group",{name:"课程学习阶段"})).toBeVisible();
});

test("阶段范围和实际课程分页准确，搜索不混入别的方向或阶段", async ({ page }) => {
  await setup(page);
  await openJava(page);
  await clickNode(page, "基础课程");
  await page.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(2);
  await page.getByRole("textbox", { name: "搜索当前层级" }).fill("变量");
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(1);
  await expect(canvas(page).getByRole("button", { name: "进入课程：变量入门", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回上一级", exact: true }).click();
  await clickNode(page, "中级课程");
  await expect(canvas(page).getByRole("button", { name: "进入课程：Java 接口实战", exact: true })).toBeVisible();
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(1);
});

test("刷新、浏览器前进后退和从课程返回都会保留分类定位", async ({ page }) => {
  await setup(page);
  await page.goto("/graph?view=catalog&categoryId=1&directionId=10");
  await clickNode(page, "基础课程");
  await page.reload();
  await expect(center(page)).toHaveText("基础课程");
  await page.goBack(); await expect(center(page)).toHaveText("Java");
  await page.goForward(); await expect(center(page)).toHaveText("基础课程");
  await canvas(page).getByRole("button", { name: "进入课程：变量入门", exact: true }).click();
  await expect(page).toHaveURL(/\/course\/101$/);
  await page.goBack();
  await expect(center(page)).toHaveText("基础课程");
  await expect(page.getByRole("navigation", { name: "课程分类路径" })).toContainText("软件工程");
});

test("读取失败可重试，错误方向不能跨分类查询课程", async ({ page }) => {
  const state = await setup(page, { failCategories: true });
  await page.goto("/graph?view=catalog");
  await expect(page.getByRole("alert")).toContainText("分类暂不可用");
  state.failCategories = false;
  await page.getByRole("button", { name: "重新读取目录", exact: true }).click();
  await expect(center(page)).toHaveText("知度课程");
  await page.goto("/graph?view=catalog&categoryId=1&directionId=20&stage=foundation");
  await expect(page.getByRole("alert")).toContainText("当前分类不存在或已调整");
  expect(state.queries).toEqual([]);
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  await expect(canvas(page).locator("[data-catalog-kind=category]")).toHaveCount(7);
});

test("返回总分类后迟到的课程请求不会把页面带回旧层级", async ({ page }) => {
  const state = await setup(page, { delayedCourses: true });
  await openJava(page);
  await clickNode(page, "基础课程");
  await expect.poll(() => state.queries.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  state.release();
  await expect(center(page)).toHaveText("知度课程");
  await expect(canvas(page).locator("[data-catalog-kind=category]")).toHaveCount(7);
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(0);
});

test("从个人路径和知识点视图也可一键返回课程总分类", async ({ page }) => {
  await setup(page);
  await page.goto("/graph?view=path");
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  await expect(center(page)).toHaveText("知度课程");
  await page.getByRole("button", { name: "查看知识点关系", exact: true }).click();
  await expect(page).toHaveURL(/mode=knowledge/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("全部大类");
  await expect(page.getByRole("navigation", { name: "图谱视图" }).getByRole("button", { name: "公共知识图谱", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  await expect(center(page)).toHaveText("知度课程");
  await expect(page.locator(".graph-stage")).toHaveCount(0);
});

test("Neo4j 从全部大类开始，支持逐级进入和返回", async ({ page }, testInfo) => {
  const state = await setup(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/graph?view=path");
  await page.getByRole("navigation", { name: "图谱视图" }).getByRole("button", { name: "知识图谱", exact: true }).click();
  const title = page.getByRole("heading", { level: 1 });
  const graph = page.getByRole("region", { name: "Neo4j 图谱画布" });
  const back = graph.getByRole("button", { name: "返回上一级", exact: true });
  const toolbar = graph.locator(".knowledge-plot-toolbar");
  await expect(toolbar.getByRole("button", { name: "返回上一级", exact: true })).toBeVisible();
  const toolbarBounds = await toolbar.boundingBox(), backBounds = await back.boundingBox();
  expect(Math.abs(backBounds.x + backBounds.width - toolbarBounds.x - toolbarBounds.width + 16)).toBeLessThan(2);
  const fullscreen = toolbar.getByRole("button", { name: "全屏查看", exact: true });
  await expect(fullscreen).toBeInViewport();
  const fullscreenBounds = await fullscreen.boundingBox();
  expect(fullscreenBounds.x + fullscreenBounds.width).toBeLessThan(backBounds.x);
  await fullscreen.click();
  await expect.poll(() => graph.evaluate(node => document.fullscreenElement === node)).toBe(true);
  await toolbar.getByRole("button", { name: "退出全屏", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  const category = page.getByRole("combobox", { name: "课程大类" });
  await expect(title).toHaveText("全部大类");
  await expect(back).toBeDisabled();
  await expect(category).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "学习方向" })).toBeDisabled();
  await expect(graph.locator(".graph-node .neo4j-node-label")).toHaveText(categories.map(item => item.name));
  expect(state.knowledgeCalls).toBe(0);

  await graph.getByRole("button", { name: /^软件工程，/ }).click();
  await expect(title).toHaveText("软件工程");
  await graph.getByRole("button", { name: /^Java，/ }).click();
  await expect(title).toHaveText("软件工程 / Java");
  await expect(page.getByRole("group", { name: "图谱学习阶段" })).toBeVisible();
  await graph.getByRole("button", { name: "知识目录", exact: true }).click();
  const stages = page.getByRole("group", { name: "图谱学习阶段" });
  await stages.getByRole("button", { name: "基础课程", exact: true }).click();
  await graph.screenshot({ path: testInfo.outputPath("knowledge-top-right-back.png"), animations: "disabled" });
  await back.click();
  await expect(title).toHaveText("软件工程 / Java");
  await expect(stages.getByRole("button", { name: "全部阶段", exact: true })).toHaveAttribute("aria-pressed", "true");
  await back.click();
  await expect(title).toHaveText("软件工程");
  await back.click();
  await expect(title).toHaveText("全部大类");
  await expect(back).toBeDisabled();
  await expect(graph.getByRole("button", { name: "知识目录", exact: true })).toHaveAttribute("aria-pressed", "true");
  await graph.getByRole("button", { name: "图谱视图", exact: true }).click();
  await category.selectOption({ label: "全部大类" });
  await page.getByRole("button", { name: "确认查看" }).click();
  await expect(title).toHaveText("全部大类");

  await page.getByRole("textbox", { name: "搜索大类" }).fill("人工智能");
  await expect(graph.locator(".graph-node .neo4j-node-label")).toHaveText(["人工智能"]);
  await graph.getByRole("button", { name: /^人工智能，/ }).click();
  await expect(title).toHaveText("人工智能");
  await back.click();
  await expect(graph.locator(".graph-node .neo4j-node-label")).toHaveText(categories.map(item => item.name));
});

test("各层在不同电脑分辨率下圆形节点不碰撞、不溢出", async ({ page }, testInfo) => {
  await setup(page);
  for (const width of [1920, 1440, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/graph?view=catalog");
    for (const level of ["root", "category", "direction", "courses"]) {
      if (level === "category") await clickNode(page, "软件工程");
      if (level === "direction") await clickNode(page, "Java");
      if (level === "courses") await clickNode(page, "基础课程");
      await expect.poll(() => page.evaluate(() => {
        const canvas = document.querySelector(".public-course-canvas")?.getBoundingClientRect();
        const nodes = [...document.querySelectorAll(".public-course-center,.public-course-node")].map(element => element.getBoundingClientRect());
        return canvas && nodes.length > 1 && document.documentElement.scrollWidth <= innerWidth && nodes.every(node => node.left >= canvas.left - 1 && node.right <= canvas.right + 1 && node.top >= canvas.top - 1 && node.bottom <= canvas.bottom + 1) && nodes.every((a, i) => nodes.every((b, j) => i === j || Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) >= (a.width + b.width) / 2 - 1));
      })).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`public-graph-${level}-${width}.png`) });
    }
  }
});

test("点击大类后下一层从中心展开，结束后仍可继续逐级选课", async ({ page }) => {
  const state = await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/graph?view=catalog");
  await clickNode(page, "软件工程");
  const distances = await canvas(page).evaluate(element => new Promise(resolve => {
    const frames = [];
    const sample = () => {
      const node = element.querySelector("[data-catalog-kind=direction]");
      if (node) {
        const bounds = element.getBoundingClientRect(), rect = node.getBoundingClientRect();
        frames.push(Math.hypot(rect.x + rect.width / 2 - bounds.x - bounds.width / 2, rect.y + rect.height / 2 - bounds.y - bounds.height / 2));
      }
      const running = element.getAnimations({ subtree: true }).some(animation => animation.playState === "running" || animation.pending);
      if (frames.length > 1 && !running) resolve(frames);
      else requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }));
  expect(Math.max(...distances) - Math.min(...distances)).toBeGreaterThan(10);
  expect(distances.at(-1)).toBeGreaterThan(distances[0]);
  await expect(center(page)).toHaveText("软件工程");
  await expect(canvas(page).locator("[data-catalog-kind=direction]")).toHaveCount(3);
  await clickNode(page, "Java");
  await expect(center(page)).toHaveText("Java");
  await expect(canvas(page).locator("[data-catalog-kind=stage]")).toHaveCount(3);
  expect(state.writes).toEqual([]);
});

test("展开途中返回总分类会取消旧动效，旧动画结束也不会导航回来", async ({ page }) => {
  await setup(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/graph?view=catalog");
  await clickNode(page, "软件工程");
  await expect.poll(() => canvas(page).evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === "running" || animation.pending).length)).toBeGreaterThan(0);
  await canvas(page).evaluate(element => {
    window.__catalogBeforeReturnFinished = Promise.allSettled(element.getAnimations({ subtree: true }).map(animation => animation.finished));
  });
  await page.getByRole("button", { name: "返回总分类", exact: true }).click();
  await expect(center(page)).toHaveText("知度课程");
  await page.evaluate(async () => {
    await window.__catalogBeforeReturnFinished;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect.poll(() => canvas(page).evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === "running" || animation.pending).length)).toBe(0);
  await expect(page).toHaveURL(/\/graph\?view=catalog$/);
  await expect(center(page)).toHaveText("知度课程");
  await expect(canvas(page).locator("[data-catalog-kind=category]")).toHaveCount(7);
  await expect(canvas(page).locator("[data-catalog-kind=direction]")).toHaveCount(0);
});

test("减少动态效果时不播放图谱动画，仍可立即逐级进入课程", async ({ page }) => {
  const state = await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    window.__catalogMotionStarts = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.closest(".public-course-canvas")) window.__catalogMotionStarts += 1;
      return animate.apply(this, args);
    };
  });
  await openJava(page);
  await clickNode(page, "基础课程");
  await expect(center(page)).toHaveText("基础课程");
  await expect(canvas(page).locator("[data-catalog-kind=course]")).toHaveCount(8);
  expect(await page.evaluate(() => window.__catalogMotionStarts)).toBe(0);
  await canvas(page).getByRole("button", { name: "进入课程：变量入门", exact: true }).click();
  await expect(page).toHaveURL(/\/course\/101$/);
  expect(state.writes).toEqual([]);
});
