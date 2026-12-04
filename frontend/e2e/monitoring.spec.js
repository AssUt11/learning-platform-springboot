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
  await expect(page.getByRole("img", { name: "每日学习分钟折线图" })).toBeVisible();
  await expect(page.getByRole("region", { name: "课程学习进度", exact: true })).toContainText("80%");
  await page.getByRole("button", { name: "2026-11-11，45分钟", exact: true }).focus();
  await expect(page.locator(".monitoring-chart-tooltip")).toContainText("45 分钟");
  await page.getByRole("button", { name: "成绩", exact: true }).click();
  await expect(page.getByRole("img", { name: "每日测验成绩折线图" })).toBeVisible();
  const download = page.waitForEvent("download"); await page.getByRole("button", { name: "下载 Word 报告", exact: true }).click();
  expect((await download).suggestedFilename()).toContain("第 3 次学情分析"); expect(state.downloads).toBe(1);
  await page.getByRole("tab", { name: "历史报告", exact: true }).click();
  await expect(page.locator(".monitoring-history > ul > li")).toHaveCount(1); await expect(page.locator(".monitoring-history")).not.toContainText(report().summary);
  await page.getByRole("button", { name: "查看", exact: true }).click(); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "去学习", exact: true }).click(); await expect(page).toHaveURL(/\/learn\/12\/35$/);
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
  await page.getByRole("button", { name: "开始学情分析", exact: true }).click(); expect(state.uploads).toBe(1); expect(state.confirms).toBe(1); expect(state.creates[0]).toMatchObject({ studentId: "external:ST-902", importId, source: "upload" });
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
  await expect(page.locator(".monitoring-metrics").getByText("—", { exact: true })).toHaveCount(3); await expect(page.getByRole("region", { name: "学习变化趋势", exact: true })).toContainText("没有可绘制的逐日时长记录"); await expect(page.locator(".monitoring-output")).toContainText("未测验不等于薄弱");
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
  await expect(page.getByRole("heading", { name: "准备生成你的学情报告", exact: true })).toBeVisible();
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
  expect(state.creates[0].modelId).toBe("local-demo-model");
  await expect(controls.getByLabel("选择 AI 模型", { exact: true })).toBeDisabled();
  await expect(page.locator(".monitoring-task-model")).toContainText("合成测试模型");
});
