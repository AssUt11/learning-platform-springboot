import { expect, test } from "@playwright/test";
import { completeTask, makeTask, navigate, setupMonitoring } from "./fixtures/monitoring.mjs";

test("分析切页继续，返回读取真实步骤并保留完成报告", async ({ page }) => {
  const state = await setupMonitoring(page); await page.getByRole("button", { name: "开始学情分析", exact: true }).click(); await expect(page.getByRole("heading", { name: "正在分析学习情况", exact: true })).toBeVisible();
  await navigate(page, "课程中心"); await navigate(page, "学情监测"); await expect(page.getByRole("button", { name: "当前分析正在进行", exact: true })).toBeDisabled(); expect(state.creates).toHaveLength(1);
  await navigate(page, "课程中心"); state.tasks[0] = completeTask(state.tasks[0]); await navigate(page, "学情监测"); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible(); expect(state.creates).toHaveLength(1);
});

test("刷新恢复已保存报告，不重新提交或生成", async ({ page }) => {
  const state = await setupMonitoring(page, { tasks: [completeTask(makeTask())] }); await page.getByRole("tab", { name: "历史报告", exact: true }).click(); await page.getByRole("button", { name: "查看", exact: true }).click(); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible(); expect(state.creates).toHaveLength(0);
});

test("离页后失败保留步骤，重试同一个任务", async ({ page }) => {
  const state = await setupMonitoring(page, { tasks: [makeTask()] }); await expect(page.getByRole("heading", { name: "正在分析学习情况", exact: true })).toBeVisible(); await navigate(page, "课程中心");
  state.tasks[0] = { ...state.tasks[0], status: "failed", error: "分析模型暂时未连接，请重试。", steps: state.tasks[0].steps.map(step => step.id === "diagnosis" ? { ...step, status: "failed" } : step) }; await navigate(page, "学情监测");
  await page.getByRole("tab", { name: "历史报告", exact: true }).click(); await page.getByRole("button", { name: "查看", exact: true }).click(); await expect(page.getByRole("alert")).toContainText("分析模型暂时未连接"); await page.getByRole("button", { name: "重试分析", exact: true }).click(); await expect(page.getByRole("heading", { name: "正在分析学习情况", exact: true })).toBeVisible(); expect(state.retries).toBe(1); expect(state.tasks).toHaveLength(1);
  state.tasks[0] = completeTask(state.tasks[0]); await expect(page.getByRole("heading", { name: "学习分析报告", exact: true })).toBeVisible();
});

test("退出换账号隔离旧报告，迟到响应不写入新账号", async ({ page }) => {
  const state = await setupMonitoring(page, { tasks: [makeTask()] }); await expect(page.getByRole("heading", { name: "正在分析学习情况", exact: true })).toBeVisible(); state.holdRead = true; await expect.poll(() => Boolean(state.pendingTaskRead)).toBe(true);
  await page.getByRole("button", { name: /陈同学/ }).click(); await page.getByRole("menuitem", { name: /退出登录/ }).click(); await page.getByPlaceholder("name@example.com").fill("other@example.edu.cn"); await page.getByPlaceholder("请输入密码").fill("Test-password-2026"); await page.getByRole("button", { name: "登录系统", exact: true }).click(); await navigate(page, "学情监测");
  await state.pendingTaskRead(); state.holdRead = false; await expect(page.getByRole("heading", { name: "待开始分析", exact: true })).toBeVisible(); await expect(page.locator(".monitoring-output")).not.toContainText("陈同学"); await page.getByRole("tab", { name: "历史报告", exact: true }).click(); await expect(page.locator(".monitoring-history")).toContainText("还没有学情报告");
  await page.reload(); await expect(page.getByRole("tab", { name: "历史报告", exact: true })).toHaveAttribute("aria-selected", "true"); await expect(page.locator(".monitoring-history")).not.toContainText("陈同学"); await expect(page.locator(".monitoring-history")).toContainText("还没有学情报告"); expect(state.creates).toHaveLength(0);
});
