import { test, expect } from "@playwright/test";
import { setupLearningFlow } from "./support/rectification-fixture";

test("课程搜索、首屏路径、章节提问、独立测验和学情更新形成完整闭环", async ({ page }) => {
  const state = await setupLearningFlow(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "课程推荐", exact: true })).toBeVisible();
  const search = page.getByRole("textbox", { name: "搜索课程或知识点" });
  await expect(search).toBeInViewport();
  await search.fill("面向对象");
  await expect(page.getByRole("region", { name: "课程列表" }).locator(".resource-card")).toHaveCount(1);
  await page.getByRole("navigation", { name: "学习快捷入口" }).getByRole("button", { name: "我的学习" }).click();
  const path = page.getByRole("region", { name: "我的学习计划" });
  await expect(path).toContainText("推荐依据：你选择了 Java 后端 方向");
  await expect(path.locator('[aria-current="step"]')).toContainText("面向对象");
  await expect(path.getByRole("button", { name: "继续学习", exact: true })).toBeInViewport();
  await expect(path.getByLabel("先修：Java 语法入门")).toBeVisible();
  await path.getByRole("button", { name: "继续学习", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
  await page.getByRole("button", { name: "向老师提问", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "向老师提问" });
  await expect(dialog).toContainText("林老师"); await expect(dialog).toContainText("异常处理");
  await dialog.getByLabel("你的问题").fill("finally 在什么情况下不会执行？");
  await dialog.getByRole("button", { name: "提交给老师" }).click();
  await expect(dialog).not.toBeVisible();
  expect(state.questions).toEqual([{ content: "finally 在什么情况下不会执行？", lessonId: 21 }]);
  await page.getByRole("button", { name: "完成本课", exact: true }).click();
  await expect(page.getByRole("button", { name: "本课时已完成", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "开始测验", exact: true }).click();
  await expect(page).toHaveURL(/\/quiz\/2\/21$/);
  await page.getByRole("radio").nth(0).check(); await page.getByRole("radio").nth(4).check();
  await page.getByRole("button", { name: "提交并查看解析" }).click();
  await expect(page.locator(".practice-result")).toContainText("本次自测 50 分");
  await page.getByRole("button", { name: "返回原课时", exact: true }).first().click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
  await page.getByRole("navigation", { name: "主导航" }).getByRole("button", { name: "学情监测", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学情监测", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "学习统计", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学情分析", exact: true })).toBeVisible();
  await expect(page.locator(".report-metrics")).toContainText("1 / 1 课时");
  await expect(page.locator(".report-suggestions")).toContainText("答对 1/2 题");
  await page.getByRole("button", { name: "近 30 天" }).click();
  await expect.poll(() => state.reportRequests.at(-1)).toBe(30);
  await page.getByRole("button", { name: "回看对应课时", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/2\/21$/);
  await page.goto("/learning");
  await expect(path).toContainText("已完成 2 步");
  await expect(path.locator('[aria-current="step"]')).toContainText("Spring Boot");
});

test("无测验数据和网络错误有明确状态，可刷新重试", async ({ page }) => {
  const state = await setupLearningFlow(page);
  await page.goto("/report");
  await expect(page.locator(".report-suggestions")).toContainText("继续完成一次测验后生成分析");
  state.failReport = true;
  await page.getByRole("button", { name: "刷新记录" }).click();
  await expect(page.getByRole("alert")).toContainText("记录暂时不可用");
  state.failReport = false; state.submitted = true;
  await page.getByRole("button", { name: "重新加载" }).click();
  await expect(page.locator(".report-suggestions")).toContainText("答对 1/2 题");
});

test("提问失败保留草稿，独立测验刷新与浏览器返回保留原章节", async ({ page }) => {
  const state = await setupLearningFlow(page);
  await page.goto("/learn/2/21");
  await page.getByRole("button", { name: "向老师提问", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "向老师提问" });
  await dialog.getByLabel("你的问题").fill("资源释放的问题"); state.failQuestion = true;
  await dialog.getByRole("button", { name: "提交给老师" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("你的问题")).toHaveValue("资源释放的问题");
  await dialog.getByRole("button", { name: "关闭提问" }).click();
  await page.getByRole("button", { name: "开始测验", exact: true }).click();
  await page.reload(); await expect(page.getByRole("heading", { name: "章节测验", exact: true })).toBeVisible();
  await page.goBack(); await expect(page).toHaveURL(/\/learn\/2\/21$/);
});

test("桌面首屏可见路径与下一步，页面无横向溢出", async ({ page }, info) => {
  await setupLearningFlow(page);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/learning");
    const next = page.getByRole("region", { name: "我的学习计划" }).getByRole("button", { name: "继续学习", exact: true });
    await expect(next).toBeInViewport();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`learning-${width}.png`), fullPage: true });
    await page.goto("/report");
    await expect(page.getByRole("img", { name: /每日有效学习时长/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`report-${width}.png`), fullPage: true });
  }
});
