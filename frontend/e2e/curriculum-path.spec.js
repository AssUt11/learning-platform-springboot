import { expect, test } from "@playwright/test";
import { setupCurriculum } from "./fixtures/curriculum-path";

const network = page => page.getByRole("region", { name: "课程知识网络", exact: true });
const detail = page => page.getByRole("complementary", { name: "知识点与课程课时详情" });

test("路径规划作为主要板块说明用途，点击后进入五问设置且不会直接调用出题", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.goto("/graph");
  const planner = page.getByRole("region", { name: "AI 学习路径规划", exact: true });
  await expect(planner).toBeInViewport();
  await expect(planner).toContainText("学习方向、基础、目标、起点和每日时间");
  await expect(planner).toContainText("先预览后采用");
  await planner.getByRole("button", { name: "调整并重新规划", exact: true }).click();
  await expect(page).toHaveURL(/\/planning$/);
  await expect(page.getByRole("region", { name: "学习规划对话" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "你现在最想学习什么？", exact: true })).toBeVisible();
  expect(state.generationCalls).toBe(0);
  expect(state.writes).toEqual([]);
});

test("一个旧计划步骤展开成知识与课时网络，点击知识点可准确进入课时再定位回来", async ({ page }) => {
  const state = await setupCurriculum(page);
  await page.goto("/graph?view=path&pathId=linked-path");
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(8);
  await expect(network(page).locator(".curriculum-prerequisite-edge")).toHaveCount(4);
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
  await page.getByRole("combobox", { name: "知识学习状态" }).selectOption("review");
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(1);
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
  await page.getByRole("combobox", { name: "定位课程知识图谱" }).selectOption("12");
  await expect(page).toHaveURL(/view=path&courseId=12$/);
  await expect(network(page).locator(".curriculum-topic")).toHaveCount(8);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "定位课程知识图谱" })).toHaveValue("12");
});

test("课程页的知识图谱使用实际课时连接，可进入个人路径", async ({ page }) => {
  await setupCurriculum(page);
  await page.goto("/course/12");
  await page.locator(".course-tabbar").getByRole("button", { name: /知识图谱/ }).click();
  await expect(page.getByRole("region", { name: "本课程知识图谱" })).toBeVisible();
  await network(page).getByRole("button", { name: /^面向对象，/ }).click();
  await expect(detail(page)).toContainText("面向对象 · 讲解视频");
  await page.getByRole("button", { name: "在我的路径中查看" }).click();
  await expect(page).toHaveURL(/view=path&courseId=12$/);
});

test("网络错误保留重试入口，恢复后加载真实关联", async ({ page }) => {
  const state = await setupCurriculum(page, { fail: true });
  await page.goto("/graph");
  await expect(page.getByRole("alert")).toContainText("课程知识关联暂不可用");
  state.failed = false;
  await page.getByRole("button", { name: "重新加载", exact: true }).click();
  await expect(network(page)).toBeVisible();
});

test("图谱与详情在桌面、平板、手机下分开，节点和文字不被截断", async ({ page }, testInfo) => {
  await setupCurriculum(page);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/graph?view=path&courseId=12&lessonId=103");
  for (const width of [1440, 1100, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => page.evaluate(() => {
      const canvas = document.querySelector(".curriculum-canvas")?.getBoundingClientRect();
      const detail = document.querySelector(".curriculum-topic-detail")?.getBoundingClientRect();
      if (!canvas || !detail) return false;
      const nodes = [...document.querySelectorAll(".curriculum-topic")].map(node => node.getBoundingClientRect());
      return document.documentElement.scrollWidth <= innerWidth && (canvas.right <= detail.left || canvas.bottom <= detail.top) && nodes.every(node => node.left >= canvas.left && node.right <= canvas.right && node.top >= canvas.top && node.bottom <= canvas.bottom);
    })).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`curriculum-path-${width}.png`), fullPage: true });
  }
  expect(errors).toEqual([]);
});
