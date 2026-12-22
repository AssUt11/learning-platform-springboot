import { expect, test } from "@playwright/test";
import { completeTask, importId, makeTask, report, setupMonitoring, taskId } from "./fixtures/monitoring.mjs";

test("选择周期后只创建一次，完成显示同一数据图表、历史与 Word 下载", async ({ page }, testInfo) => {
  const state = await setupMonitoring(page);
  await page.getByLabel("统计周期", { exact: true }).selectOption("custom");
  await page.getByLabel("开始日期", { exact: true }).fill("2026-11-01"); await page.getByLabel("结束日期", { exact: true }).fill("2026-11-13");
  await page.getByRole("button", { name: "开始学情分析", exact: true }).click();
  await expect(page.getByRole("button", { name: "当前分析正在进行", exact: true })).toBeDisabled();
  expect(state.creates).toEqual([{ studentId: 41, source: "platform", modelId: "default", startDate: "2026-11-01", endDate: "2026-11-13" }]);
  await expect(page.getByRole("complementary", { name: "多智能体分析流程" })).toContainText("1 / 4 已完成");
  state.tasks[0] = completeTask(state.tasks[0]);
  await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`monitoring-completed-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("link", { name: "查看完整报告", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`report=${taskId(901)}`));
  await expect(page.getByRole("img", { name: "每日测验成绩折线图" })).toBeVisible();
  await expect(page.getByRole("img", { name: "每日学习分钟折线图" })).toBeVisible();
  await page.getByText("课程进度与学习记录（3 门课程）", { exact: true }).click();
  await expect(page.getByRole("region", { name: "课程学习进度", exact: true })).toContainText("80%");
  await page.getByRole("button", { name: "2026-11-11，45分钟", exact: true }).focus();
  await expect(page.locator(".monitoring-chart-tooltip")).toContainText("45 分钟");
  await expect(page.getByRole("img", { name: "每日测验成绩折线图" })).toBeVisible();
  const download = page.waitForEvent("download"); await page.getByRole("button", { name: "下载 Word 报告", exact: true }).click();
  expect((await download).suggestedFilename()).toContain("第 3 次学情分析"); expect(state.downloads).toBe(1);
  await page.getByRole("dialog", { name: "完整学情报告", exact: true }).getByRole("button", { name: "关闭", exact: true }).click();
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await expect(page.locator(".monitoring-history > ul > li")).toHaveCount(1); await expect(page.locator(".monitoring-history")).not.toContainText(report().summary);
  await page.getByRole("button", { name: "查看", exact: true }).click(); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "去学习", exact: true }).click(); await expect(page).toHaveURL(/\/learn\/12\/35$/);
});

test("图表优先展示，学习安排与建议置后并缩小，六维指标可核对", async ({ page }, testInfo) => {
  await setupMonitoring(page, { tasks: [completeTask(makeTask())] });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await page.getByRole("button", { name: "查看", exact: true }).click();
  const quality = page.getByRole("region", { name: "学习质量与答题表现", exact: true });
  await expect(quality.getByRole("region", { name: "学习诊断", exact: true })).toContainText(report().diagnosis);
  await expect(page.getByRole("region", { name: "学习安排", exact: true })).toContainText(report().plan);
  await expect(page.getByText(report().conclusion, { exact: true })).toBeVisible();
  await expect(quality.locator('[data-quality-shape="complete"]')).toHaveCount(1);
  await expect(quality.locator(".quality-radar-dot")).toHaveCount(6);
  await expect(quality).toContainText("29/40");
  const trends = page.getByRole("region", { name: "学习与测验趋势", exact: true });
  await expect(trends.getByRole("img", { name: "每日学习分钟折线图", exact: true })).toBeInViewport();
  const layout = await page.locator(".monitoring-report").evaluate(root => ({
    chartsFirst: root.firstElementChild.classList.contains("monitoring-performance-trends"),
    recommendationsLast: root.lastElementChild.classList.contains("monitoring-next-learning"),
    planSize: getComputedStyle(root.querySelector(".monitoring-learning-plan p")).fontSize,
    suggestionSize: getComputedStyle(root.querySelector(".monitoring-recommendations p")).fontSize
  }));
  expect(layout).toEqual({ chartsFirst: true, recommendationsLast: true, planSize: "12px", suggestionSize: "12px" });
  await expect(trends.getByRole("region", { name: "学习时长趋势", exact: true })).toBeVisible();
  await expect(trends.getByRole("region", { name: "测验成绩趋势", exact: true })).toBeVisible();
  await expect(trends.getByRole("button", { name: /^(时长|成绩)$/ })).toHaveCount(0);
  const scoreLabels = await trends.getByRole("img", { name: "每日测验成绩折线图" }).locator("text").allTextContents();
  expect(scoreLabels).toContain("100");expect(scoreLabels).not.toContain("200");
  const courseSummary = page.getByText("课程进度与学习记录（3 门课程）", { exact: true });
  await expect(courseSummary.locator("..")).not.toHaveAttribute("open", "");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const radar = quality.getByRole("img", { name: /^六维学习表现雷达图/ });
    await radar.scrollIntoViewIfNeeded();
    await expect(radar).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`learning-quality-${width}.png`), fullPage: true });
  }
  await quality.getByText("查看六维计算依据", { exact: true }).click();
  await expect(quality.locator("tbody tr")).toHaveCount(6);
  await expect(quality.locator("table")).toContainText("答对 29/40 题");
  await expect(quality.locator("table")).toContainText("至少 3 题");
  const process = page.locator(".monitoring-generation-record");
  await expect(process).not.toHaveAttribute("open", "");
  await process.locator("summary").click();
  expect(await process.locator("li").first().evaluate(element => getComputedStyle(element).fontSize)).toBe("12px");
});

test("历史报告缺失维度留空，真实零分仍显示零，不用进度补齐六维", async ({ page }) => {
  const output = report();
  output.metrics.averageScore = 0;
  delete output.learningQuality;
  await setupMonitoring(page, { tasks: [completeTask(makeTask(), output)] });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await page.getByRole("button", { name: "查看", exact: true }).click();
  const quality = page.getByRole("region", { name: "学习质量与答题表现", exact: true });
  await expect(quality.locator('[data-quality-shape="complete"]')).toHaveCount(0);
  await expect(quality.locator(".quality-radar-dot")).toHaveCount(1);
  await expect(quality.locator(".quality-radar-missing")).toHaveCount(5);
  await expect(quality.locator(".quality-radar-score")).toHaveText("0分");
  await expect(quality).toContainText("历史报告未保留全部逐题明细");
});

test("大量结果只显示两条例子，独立报告可刷新、返回并下载", async ({ page }, testInfo) => {
  const output = report(), templates = output.courses;
  output.courses = Array.from({ length: 24 }, (_, index) => ({ ...templates[index % 3], id: 200 + index, title: `课程示例 ${index + 1}` }));
  output.metrics = { ...output.metrics, courseCount: 24, completedCourses: 8 };
  output.completion = [{ name: "已完成", value: 8 }, { name: "学习中", value: 8 }, { name: "未开始", value: 8 }];
  output.weakTopics = Array.from({ length: 10 }, (_, index) => ({ title: `待巩固知识 ${index + 1}`, accuracy: 50, questionCount: 4, reason: "相关作答中答对 2/4。" }));
  const saved = completeTask(makeTask(), output);
  const state = await setupMonitoring(page, { tasks: [saved] });
  await page.evaluate(id => sessionStorage.setItem("monitoring-task-41", id), saved.id);
  await page.reload();
  const preview = page.getByRole("region", { name: "学习报告预览", exact: true });
  await expect(preview.getByRole("region", { name: "课程进度预览", exact: true }).locator("li")).toHaveCount(2);
  await expect(preview.getByRole("region", { name: "待巩固内容预览", exact: true }).locator("li")).toHaveCount(2);
  await expect(preview).toContainText("共 24 门");
  await expect(preview).toContainText("共 10 项");
  await expect(page.getByRole("img", { name: "每日学习分钟折线图", exact: true })).toHaveCount(0);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("link", { name: "查看完整报告", exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`monitoring-preview-${width}.png`), fullPage: true });
  }
  await page.getByRole("link", { name: "查看完整报告", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "完整学情报告", exact: true })).toBeVisible();
  await expect(page.locator(".monitoring-course-progress li")).toHaveCount(24);
  await expect(page.locator(".monitoring-weak-list li")).toHaveCount(10);
  await expect(page.getByRole("tablist", { name: "学情监测视图", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`report=${saved.id}`));
  await expect(page.locator(".monitoring-course-progress li")).toHaveCount(24);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: testInfo.outputPath("monitoring-report-detail.png") });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载 Word 报告", exact: true }).click();
  expect((await download).suggestedFilename()).toContain("第 3 次学情分析");
  await page.goBack();
  await expect(preview).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("dialog", { name: "完整学情报告", exact: true })).toBeVisible();
  await page.getByRole("dialog", { name: "完整学情报告", exact: true }).getByRole("button", { name: "关闭", exact: true }).click();
  await expect(preview).toBeVisible();
  expect(state.creates).toHaveLength(0);
  expect(state.downloads).toBe(1);
});

test("完整报告居中弹出，内容独立滚动并支持键盘、遮罩和关闭后返回原入口", async ({ page }, testInfo) => {
  const saved = completeTask(makeTask());
  const state = await setupMonitoring(page, { tasks: [saved] });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  const trigger = page.getByRole("button", { name: "查看", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "完整学情报告", exact: true });
  const body = dialog.getByRole("region", { name: "完整报告内容", exact: true });
  await expect(dialog.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const box = await dialog.boundingBox();
    expect(Math.abs(box.x * 2 + box.width - width)).toBeLessThan(16);
    expect(box.width).toBe(1040);
    expect(box.y).toBeGreaterThan(0);
    expect(box.y + box.height).toBeLessThanOrEqual(900);
    await expect(dialog.getByRole("button", { name: "关闭", exact: true })).toBeInViewport();
    await expect(dialog.getByRole("button", { name: "关闭完整报告", exact: true })).toBeInViewport();
    expect(await body.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("full-report-dialog-" + width + ".png") });
  }
  const closeIcon = dialog.getByRole("button", { name: "关闭完整报告", exact: true });
  const closeButton = dialog.getByRole("button", { name: "关闭", exact: true });
  await closeIcon.focus();
  await closeIcon.press("Shift+Tab");
  await expect(closeButton).toBeFocused();
  await closeButton.press("Tab");
  await expect(closeIcon).toBeFocused();
  const scrollY = await page.evaluate(() => window.scrollY);
  const headerBefore = await dialog.locator(".monitoring-report-dialog-header").boundingBox();
  await body.hover();
  await page.mouse.wheel(0, 700);
  await expect.poll(() => body.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  expect((await dialog.locator(".monitoring-report-dialog-header").boundingBox()).y).toBeCloseTo(headerBefore.y, 0);
  await expect(closeButton).toBeInViewport();
  await closeButton.click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByRole("tab", { name: "历史报告", exact: true })).toHaveAttribute("aria-selected", "true");
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  await page.mouse.click(bounds.x - 20, bounds.y + 30);
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  expect(state.creates).toHaveLength(0);
});

test("独立报告读取失败可重试，打开链接不重新生成", async ({ page }) => {
  const saved = completeTask(makeTask());
  const state = await setupMonitoring(page, { tasks: [saved] });
  let unavailable = true;
  await page.route(`**/api/monitoring/tasks/${saved.id}`, route => route.fulfill(unavailable
    ? { status: 503, json: { code: 503, message: "报告暂不可用" } }
    : { json: { code: 200, data: saved } }));
  await page.goto(`/agents?report=${saved.id}&tab=history`);
  await expect(page.getByRole("alert")).toContainText("报告暂不可用");
  await expect(page.getByRole("button", { name: "下载 Word 报告", exact: true })).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: "重新加载报告", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  await page.getByRole("dialog", { name: "完整学情报告", exact: true }).getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.getByRole("tab", { name: "历史报告", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".monitoring-history > ul > li")).toHaveCount(1);
  expect(state.creates).toHaveLength(0);
});

test("教师材料先核对确认，外部学生只使用导入记录分析", async ({ page }) => {
  const state = await setupMonitoring(page, { role: "teacher", external: true });
  await page.getByLabel("数据来源", { exact: true }).selectOption("upload");
  await page.getByLabel("上传学习材料", { exact: true }).setInputFiles([{ name: "学习明细.csv", mimeType: "text/csv", buffer: Buffer.from("学生标识,学生姓名,课程,学习日期,学习分钟,进度,成绩,满分\nST-902,周同学,数据库系统基础,2026-11-12,35,80,70,100") }, { name: "教师评语.txt", mimeType: "text/plain", buffer: Buffer.from("建议加强事务隔离练习。") }]);
  const preview = page.getByRole("region", { name: "上传材料核对", exact: true }); await expect(preview).toContainText("周同学");
  await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeDisabled(); await page.getByRole("button", { name: "确认这份材料", exact: true }).click();
  await expect(preview).toContainText("材料已确认"); await expect(page.getByLabel("分析对象", { exact: true })).toHaveValue("external:ST-902");
  await expect(page.getByLabel("数据来源", { exact: true }).locator('option[value="combined"]')).toHaveJSProperty("disabled", true);
  await page.getByLabel("分析对象", { exact: true }).selectOption("41");
  await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeDisabled();
  await expect(page.getByText("这份材料没有当前学生的记录，请切换学生或材料批次。", { exact: true })).toBeVisible();
  await page.getByLabel("分析对象", { exact: true }).selectOption("external:ST-902");
  await page.getByRole("button", { name: "开始学情分析", exact: true }).click();
  await expect.poll(() => state.creates).toHaveLength(1);
  expect(state.uploads).toBe(1); expect(state.confirms).toBe(1); expect(state.creates[0]).toMatchObject({ studentId: "external:ST-902", importId, source: "upload" });
});

test("异常材料阻止确认与生成", async ({ page }) => {
  await setupMonitoring(page, { role: "teacher", badImport: true }); await page.getByLabel("数据来源", { exact: true }).selectOption("upload");
  await page.getByLabel("上传学习材料", { exact: true }).setInputFiles({ name: "异常记录.csv", mimeType: "text/csv", buffer: Buffer.from("学生标识,成绩,满分\n41,120,100") });
  await expect(page.getByRole("region", { name: "上传材料核对", exact: true })).toContainText("成绩超过满分"); await expect(page.getByRole("button", { name: "确认这份材料", exact: true })).toBeDisabled(); await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeDisabled();
});

test("上传测验平均分单独标注次数，不冒充逐题正确率记录", async ({ page }) => {
  const output = report();
  output.weakTopics = [{ title: "Python 基础", accuracy: 60, measurement: "assessment_average", assessmentCount: 2, questionCount: null, reason: "上传测验平均得分较低，材料未提供逐题作答。" }];
  await setupMonitoring(page, { tasks: [completeTask(makeTask(), output)] });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await page.getByRole("button", { name: "查看", exact: true }).click();
  const weak = page.locator(".monitoring-weak-list");
  await expect(weak).toContainText("2 次上传测验");
  await expect(weak).toContainText("材料未提供逐题作答");
  await expect(weak).not.toContainText("题记录");
});

test("缺失时长不伪造零值和曲线，三个宽度均完整可读", async ({ page }, testInfo) => {
  const output = report(); output.metrics.studyMinutes = null; output.metrics.activeDays = null; output.metrics.averageScore = null; output.trend = []; output.weakTopics = [];
  await setupMonitoring(page, { tasks: [completeTask(makeTask(), output)] }); await page.getByRole("tab", { name: "历史报告", exact: true }).click(); await page.getByRole("button", { name: "查看", exact: true }).click();
  await expect(page.locator(".monitoring-metrics").getByText("—", { exact: true })).toHaveCount(3); await expect(page.getByRole("region", { name: "学习时长趋势", exact: true })).toContainText("没有可绘制的逐日时长记录"); await expect(page.getByRole("region", { name: "测验成绩趋势", exact: true })).toContainText("没有可绘制的测验成绩记录"); await expect(page.locator(".monitoring-output")).toContainText("未测验不等于薄弱");
  for (const width of [1280, 1440, 1920]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: testInfo.outputPath(`monitoring-report-${width}.png`), fullPage: true }); }
});

test("读取失败提供重试，重复刷新不创建任务", async ({ page }) => {
  const state = await setupMonitoring(page); let failed = true;
  await page.route("**/api/monitoring/options", route => route.fulfill(failed ? { status: 503, json: { code: 503, message: "学习数据暂不可用" } } : { json: { code: 200, data: { students: [{ id: 41, name: "陈同学" }], imports: [] } } }));
  await page.reload(); await expect(page.getByRole("alert")).toContainText("学习数据暂不可用"); failed = false; await page.getByRole("button", { name: "重新加载", exact: true }).click(); await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeEnabled(); expect(state.creates).toHaveLength(0);
});

test("UUID 文档按生成时间排序，查看历史不会被编号误排", async ({ page }) => {
  const older = completeTask(makeTask({ id: taskId(999), sequence: 2, createdAt: "2026-11-11T08:00:00Z" }));
  const recent = completeTask(makeTask({ id: taskId(1), sequence: 3, createdAt: "2026-11-13T08:00:00Z" }));
  await setupMonitoring(page, { tasks: [older, recent] });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  const rows = page.locator(".monitoring-history > ul > li");
  await expect(rows.first()).toContainText("第 3 次学情分析");
  await expect(rows.last()).toContainText("第 2 次学情分析");
  await rows.last().getByRole("button", { name: "查看", exact: true }).click();
  await expect(page.locator(".monitoring-output-heading")).toContainText("第 2 次学情分析");
});

test("周期超过一年时阻止提交，下载错误响应不保存成 Word", async ({ page }) => {
  const state = await setupMonitoring(page, { tasks: [completeTask(makeTask())] });
  await page.getByLabel("统计周期", { exact: true }).selectOption("custom");
  await page.getByLabel("开始日期", { exact: true }).fill("2024-01-01");
  await page.getByLabel("结束日期", { exact: true }).fill("2026-11-13");
  await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeDisabled();
  await expect(page.getByText(/跨度不超过 366 天/)).toBeVisible();
  expect(state.creates).toHaveLength(0);
  await page.route("**/api/monitoring/tasks/*/download", route => route.fulfill({ contentType: "application/json", body: '{"message":"报告尚未准备好"}' }));
  let downloads = 0; page.on("download", () => downloads++);
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await page.getByRole("button", { name: "下载 Word", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("有效的 Word 文档");
  expect(downloads).toBe(0);
});

test("趋势按真实日期排列，缺失日期不连成已知学习时长", async ({ page }) => {
  const output = report();
  output.trend = [{ date: "2026-11-13", minutes: 20 }, { date: "2026-11-10", minutes: 30 }];
  await setupMonitoring(page, { tasks: [completeTask(makeTask(), output)] });
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await page.getByRole("button", { name: "查看", exact: true }).click();
  const chart = page.getByRole("img", { name: "每日学习分钟折线图" });
  await expect(chart.getByRole("button").first()).toHaveAttribute("aria-label", "2026-11-10，30分钟");
  const path = await chart.locator(".monitoring-chart-line").getAttribute("d");
  expect((path.match(/M/g) || []).length).toBe(2);
  expect(path).not.toContain("L");
});

test("新建工作台三个宽度显示范围和真实流程起点", async ({ page }, testInfo) => {
  await setupMonitoring(page, { role: "teacher" });
  await expect(page.getByRole("heading", { name: "待开始分析", exact: true })).toBeVisible();
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`monitoring-ready-${width}.png`), fullPage: true });
  }
});

test("在分析操作旁选择并启动模型，任务固定使用所选模型", async ({ page }) => {
  const state = await setupMonitoring(page);
  let ready = false, starts = 0;
  await page.route("**/api/ai/models", route => route.fulfill({ json: { models: [
    { id: "default", label: "当前模型", available: true, status: "ready", canStart: false },
    { id: "local-demo-model", label: "另一个已安装模型", available: ready, status: ready ? "ready" : "offline", canStart: !ready }
  ], defaultId: "default", enabled: true } }));
  await page.route("**/api/ai/models/local-demo-model/start", route => { starts++; ready = true; return route.fulfill({ json: { status: "starting" } }); });
  await page.reload();
  const controls = page.getByRole("tabpanel", { name: "新建分析", exact: true });
  await controls.getByLabel("选择 AI 模型", { exact: true }).selectOption("local-demo-model");
  await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeDisabled();
  await controls.getByRole("button", { name: "启动模型", exact: true }).click();
  await expect(page.getByRole("button", { name: "开始学情分析", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "开始学情分析", exact: true }).click();
  expect(starts).toBe(1);
  await expect.poll(() => state.creates).toHaveLength(1);
  expect(state.creates[0].modelId).toBe("local-demo-model");
  await expect(controls.getByLabel("选择 AI 模型", { exact: true })).toBeDisabled();
  await expect(page.locator(".monitoring-task-model")).toContainText("合成测试模型");
});
