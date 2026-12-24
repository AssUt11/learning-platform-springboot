import { expect, test } from "@playwright/test";

async function fixture(page, { offline = false } = {}) {
  const state = { headers: [], starts: 0, readsAfterStart: 0 };
  await page.addInitScript(() => {
    if (!localStorage.getItem("learning_user")) localStorage.setItem("learning_user", JSON.stringify({ id: 41, name: "模型选择验证", role: "student" }));
    localStorage.setItem("learning_token", "model-fixture-token");
  });
  await page.route("**/api/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    state.headers.push({ path, model: req.headers()["x-ai-model"] });
    let data = {};
    if (path === "/api/ai/models") {
      if (state.starts) state.readsAfterStart++;
      const ready = !offline || state.readsAfterStart >= 2;
      data = { enabled: true, defaultId: "llamafactory", startupEnabled: true, models: [
        { id: "llamafactory", label: "知度微调 · Qwen3", provider: "llamafactory", available: ready, status: ready ? "ready" : state.starts ? "starting" : "offline", canStart: !ready && !state.starts, reason: ready ? "服务已就绪" : "服务尚未运行" },
        { id: "ollama-test", label: "Qwen3 通用模型", provider: "ollama", available: true, status: "ready", canStart: false }
      ] };
    } else if (path.endsWith("/llamafactory/start")) { state.starts++; data = { id: "llamafactory", status: "starting", available: false }; }
    else if (path === "/api/agent-chat/status") data = { available: !offline || state.readsAfterStart >= 2, model: "Qwen3", provider: "llamafactory" };
    else if (path === "/api/agent-chat/conversations") data = [];
    else if (path === "/api/agent-chat/stream") {
      return route.fulfill({ contentType: "text/event-stream", body: [
        ["conversation.created", { conversationId: 1, messageId: 2, requestId: "model-choice", model: req.headers()["x-ai-model"] }],
        ["message.started", { messageId: 2 }], ["message.delta", { content: "这次回答来自选中的模型。" }], ["message.completed", { messageId: 2 }]
      ].map(([name, body]) => `event: ${name}\ndata: ${JSON.stringify(body)}\n\n`).join("") });
    } else if (path === "/api/preferences") data = { subjects: ["Java"] };
    else if (path === "/api/categories") data = [];
    return route.fulfill({ json: { code: 200, data } });
  });
  await page.goto("/chat");
  await expect(page.getByLabel("选择 AI 模型")).toHaveValue("llamafactory");
  return state;
}

test("选择真实目录模型后，SSE使用对应请求头且刷新保留选择", async ({ page }) => {
  const state = await fixture(page);
  await expect(page.getByLabel("选择 AI 模型").getByRole("option")).toHaveText(["知度·课程专研", "通义千问·通用智答"]);
  await expect(page.locator(".agent-chat-model")).toContainText("知度·课程专研");
  await page.getByLabel("选择 AI 模型").selectOption("ollama-test");
  await expect(page.locator(".agent-chat-model")).toContainText("通义千问·通用智答");
  await page.getByRole("textbox", { name: "发送给 Agent 的问题" }).fill("解释事务");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.locator(".agent-chat-transcript")).toContainText("这次回答来自选中的模型。");
  expect(state.headers.find(item => item.path === "/api/agent-chat/stream").model).toBe("ollama-test");
  await page.reload();
  await expect(page.getByLabel("选择 AI 模型")).toHaveValue("ollama-test");
});

test("离线模型可一键启动，真实状态轮询就绪前保持生成禁用", async ({ page }) => {
  const state = await fixture(page, { offline: true });
  await page.getByRole("textbox", { name: "发送给 Agent 的问题" }).fill("准备开始学习");
  await expect(page.getByRole("button", { name: "发送", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "启动模型", exact: true }).click();
  await expect(page.locator(".ai-model-control")).toContainText("启动中");
  await expect(page.locator(".ai-model-status")).toHaveText("就绪", { timeout: 10000 });
  await expect(page.getByRole("button", { name: "发送", exact: true })).toBeEnabled();
  expect(state.starts).toBe(1);
});

test("模型偏好按账号保存，另一账号使用自己的默认模型", async ({ page }) => {
  await fixture(page);
  await page.getByLabel("选择 AI 模型").selectOption("ollama-test");
  await page.evaluate(() => localStorage.setItem("learning_user", JSON.stringify({ id: 42, name: "第二位验证学生", role: "student" })));
  await page.reload();
  await expect(page.getByLabel("选择 AI 模型")).toHaveValue("llamafactory");
  await page.evaluate(() => localStorage.setItem("learning_user", JSON.stringify({ id: 41, name: "模型选择验证", role: "student" })));
  await page.reload();
  await expect(page.getByLabel("选择 AI 模型")).toHaveValue("ollama-test");
});

test("启动模型后，同页与保活页面的控件自动同步服务状态", async ({ page }) => {
  const state = await fixture(page, { offline: true });
  await page.getByRole("button", { name: "学情分析", exact: true }).click();
  await page.getByRole("button", { name: "AI 深度分析" }).click();
  await expect(page.getByLabel("选择 AI 模型", { exact: true })).toHaveCount(2);
  await expect(page.locator(".ai-model-status")).toHaveText(["未运行", "未运行"]);
  await page.getByRole("button", { name: "启动模型", exact: true }).click();
  await expect(page.locator(".ai-model-status")).toHaveText(["就绪", "就绪"], { timeout: 10000 });
  await page.getByRole("button", { name: "知小度", exact: true }).click();
  await page.getByRole("textbox", { name: "发送给 Agent 的问题" }).fill("启动后继续答疑");
  await expect(page.getByRole("button", { name: "发送", exact: true })).toBeEnabled();
  expect(state.starts).toBe(1);
});

test("模型目录失败可刷新恢复，手机和桌面控件不横向溢出", async ({ page }) => {
  await fixture(page);
  await page.route("**/api/ai/models", route => route.fulfill({ status: 503, json: { message: "模型目录暂时不可用" } }));
  await page.getByRole("button", { name: "刷新模型状态" }).click();
  await expect(page.locator(".ai-model-error")).toContainText("模型目录暂时不可用");
  await page.unroute("**/api/ai/models");
  await page.getByRole("button", { name: "刷新模型状态" }).click();
  await expect(page.locator(".ai-model-error")).toHaveCount(0);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
