import { test, expect } from "@playwright/test";
import { setupLearningFlow } from "./support/rectification-fixture";

async function setupRoute(page, late = false) {
  await setupLearningFlow(page);
  const completed = new Set([0, 5, 6, 11, 12, 17, 18, 23, 24, 29, 30]);
  const nodes = Array.from({ length: 32 }, (_, index) => ({
    id: "step-" + index, courseId: index + 1, nextLessonId: (index + 1) * 10 + 1,
    title: index === 0 ? "【功能演示】Java 语法入门" : index === 1 ? "数据库事务与索引" : "Java 学习单元 " + (index + 1),
    subject: index < 14 ? "Java" : "数据库", stage: "foundation", estimatedMinutes: 45,
    progressPercent: late ? index < 19 ? 100 : index === 19 ? 40 : 0 : completed.has(index) ? 100 : index === 1 ? 80 : index % 3 === 0 ? 35 : 0,
    learningState: index === 0 ? "优先复习" : "待学习"
  }));
  const data = { profile: { answers: { subject: "Java", dailyMinutes: 60 } }, path: {
    available: true, pathId: "route-preview", nodes,
    nextAction: { nodeId: nodes[0].id, courseId: 1, lessonId: 11, reason: "旧的已完成推荐" },
    edges: nodes.slice(1).map((node, index) => ({ source: nodes[index].id, target: node.id, relation: index % 2 ? "suggested_order" : "prerequisite" }))
  } };
  await page.route("**/api/learning/planning/current", route => route.fulfill({ json: { code: 200, data } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
}

test("已完成的下一步回退到未完成课时，状态和继续学习一致", async ({ page }) => {
  await setupRoute(page);
  await page.goto("/learning");
  const plan = page.getByRole("region", { name: "我的学习计划", exact: true });
  await expect(plan.locator('[aria-current="step"]')).toContainText("数据库事务与索引");
  await expect(plan.locator(".is-done.is-current")).toHaveCount(0);
  await expect(plan.locator(".learning-route-status")).toContainText("第 2 步学习中");
  await expect(plan.locator(".learning-route-node").first()).toContainText("已完成");
  await plan.getByRole("button", { name: "继续学习", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
});

test("A 按原顺序切换模块，桌面一屏显示当前模块且只突出未完成节点", async ({ page }) => {
  await setupRoute(page);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/learning?planPreview=A");
    const plan = page.getByRole("region", { name: "我的学习计划", exact: true });
    await plan.scrollIntoViewIfNeeded();
    const tabs = plan.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    await expect(plan.locator(".learning-route-node")).toHaveCount(7);
    await expect(plan.locator(".is-done.is-current")).toHaveCount(0);
    await expect(plan).not.toContainText("【功能演示】");
    await expect(plan.getByRole("progressbar", { name: "学习路线完成比例", exact: true })).toHaveAttribute("value", "11");
    await expect(plan).toContainText("还剩 21 步");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const geometry = await plan.locator(".learning-route-node").evaluateAll(cards => cards.map(card => ({ bottom: card.getBoundingClientRect().bottom, title: card.querySelector("strong").getBoundingClientRect().height })));
    expect(Math.max(...geometry.map(card => card.bottom)) - Math.min(...geometry.map(card => card.bottom))).toBeLessThan(1);
    expect(geometry.every(card => card.title === 44)).toBe(true);
    await tabs.nth(1).click();
    await expect(plan.locator(".learning-route-node").first()).toHaveAttribute("data-route-index", "7");
    await expect(plan.locator('[data-route-state="todo"] progress')).toHaveCount(0);
    await tabs.nth(1).press("Home");
    await expect(tabs.first()).toBeFocused();
    await expect(plan.locator(".learning-route-node").first()).toHaveAttribute("data-route-index", "0");
    await expect(plan.getByRole("button", { name: "继续学习", exact: true })).toBeInViewport();
  }
  await page.getByRole("region", { name: "我的学习计划", exact: true }).getByRole("button", { name: "继续学习", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
});

test("B 较后的当前节点自动位于第二张，翻页、滚轮和定位均可用", async ({ page }) => {
  await setupRoute(page, true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/learning?planPreview=B");
  const plan = page.getByRole("region", { name: "我的学习计划", exact: true });
  const chain = plan.locator(".learning-route-chain");
  const current = chain.locator('[aria-current="step"]');
  await expect(current).toHaveAttribute("data-route-index", "19");
  await expect(current).toBeInViewport();
  const frame = await chain.boundingBox(), node = await current.boundingBox();
  expect(node.x - frame.x).toBeGreaterThan(230);
  expect(node.x - frame.x).toBeLessThan(270);
  const initial = await chain.evaluate(element => element.scrollLeft);
  expect(initial).toBeGreaterThan(0);
  await plan.getByRole("button", { name: "下一页学习节点", exact: true }).click();
  await expect.poll(() => chain.evaluate(element => element.scrollLeft)).toBeGreaterThan(initial + 200);
  const beforeWheel = await chain.evaluate(element => element.scrollLeft);
  const scrollY = await page.evaluate(() => window.scrollY);
  await chain.hover();
  await page.mouse.wheel(0, 350);
  await expect.poll(() => chain.evaluate(element => element.scrollLeft)).toBeGreaterThan(beforeWheel + 100);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await plan.getByRole("button", { name: "定位当前", exact: true }).click();
  await expect.poll(() => chain.evaluate(element => element.scrollLeft)).toBeCloseTo(initial, 0);
  await expect(current).toBeInViewport();
  await expect(chain.locator(".is-done.is-current")).toHaveCount(0);
  await setupRoute(page);
  await page.goto("/learning?planPreview=B");
  await plan.getByRole("button", { name: "继续学习", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
});
