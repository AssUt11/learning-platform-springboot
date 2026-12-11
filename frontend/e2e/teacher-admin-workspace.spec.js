import { expect, test } from "@playwright/test";

async function setup(page, role, { failBatch = false } = {}) {
  const writes = [];
  let courses = Array.from({ length: 27 }, (_, index) => ({ id: index + 1, title: `课程 ${index + 1}`, subject: "Java", type: "material", learningStage: "foundation", level: "入门", description: "教学课程简介", content: "课程正文", status: 0, lifecycleStatus: "active", reviewStatus: index < 2 ? "rejected" : "pending", reviewFeedback: index < 2 ? "请补充本章讲义" : "", teacher: "陈老师", chapterCount: 2, totalLessonCount: 4, missingMaterialCount: 0, learnerCount: 12, contentComplete: index !== 2, ownershipMissing: false, reasons: index === 2 ? ["第 1 章缺少课时资料"] : [], updatedAt: "2026-12-09T10:00:00", createdAt: "2026-12-08T10:00:00" }));
  let questions = [{ id: 41, resourceTitle: "课程 1", content: "接口应该怎么设计？", authorName: "小林", createdAt: "2026-12-09T10:00:00", replyCount: 0 }, { id: 42, resourceTitle: "课程 2", content: "这节课理解了", authorName: "小周", createdAt: "2026-12-08T10:00:00", replyCount: 1 }];
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(role => { localStorage.setItem("learning_user", JSON.stringify({ id: 10, name: role === "teacher" ? "陈老师" : "管理员", role })); localStorage.setItem("learning_token", "workspace-test"); }, role);
  await page.route("**/api/**", async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (request.method() !== "GET") writes.push({ path, method: request.method(), body: request.postDataJSON() });
    if (path === "/api/teacher/resources") data = { resources: courses, total: courses.length };
    else if (path === "/api/teacher/analytics") data = { summary: { studentCount: 12, resourceCount: courses.length, unansweredFeedbackCount: questions.filter(item => !item.replyCount).length }, resourceStats: [], reviews: [], questions, warningStudents: [{ id: 5, name: "小林", riskLevel: "high", reason: "Needs teacher attention", avgProgress: 30, inactiveDays: 8 }] };
    else if (/^\/api\/teacher\/resources\/\d+$/.test(path) && request.method() === "DELETE") courses = courses.map(item => item.id === Number(path.split("/").at(-1)) ? { ...item, reviewStatus: "pending" } : item);
    else if (path === "/api/teacher/feedback/question/41/reply") questions = questions.map(item => item.id === 41 ? { ...item, replyCount: 1 } : item);
    else if (path === "/api/admin/dashboard") data = { summary: { pendingCount: courses.filter(item => item.reviewStatus === "pending").length, resourceCount: courses.length, studentCount: 12, teacherCount: 1, reviewCount: 1, questionCount: 1 }, health: { database: 1 }, auditLogs: [] };
    else if (path === "/api/admin/resources") {
      const query = url.searchParams.get("query") || "", status = url.searchParams.get("reviewStatus");
      const rows = courses.filter(item => (!status || item.reviewStatus === status) && `${item.title} ${item.teacher}`.includes(query));
      const size = Number(url.searchParams.get("size")) || 12, pages = Math.max(1, Math.ceil(rows.length / size)), current = Math.min(Number(url.searchParams.get("page")) || 1, pages);
      data = { resources: rows.slice((current - 1) * size, current * size), total: rows.length, page: current, totalPages: pages };
    } else if (path === "/api/admin/resources/review-batch") {
      if (failBatch) return route.fulfill({ status: 409, json: { code: 409, message: "课程审核状态已变化，请刷新队列" } });
      const ids = request.postDataJSON().resourceIds;
      courses = courses.map(item => ids.includes(item.id) ? { ...item, reviewStatus: "approved", status: 1 } : item);
      data = { detail: `已通过并发布 ${ids.length} 门课程`, approvedCount: ids.length };
    } else if (/^\/api\/admin\/resources\/\d+\/review$/.test(path)) {
      const id = Number(path.split("/")[4]), body = request.postDataJSON();
      courses = courses.map(item => item.id === id ? { ...item, reviewStatus: body.action === "approve" ? "approved" : "rejected", reviewFeedback: body.feedback } : item);
    } else if (/^\/api\/courses\/\d+$/.test(path)) {
      const course = courses.find(item => item.id === Number(path.split("/").at(-1)));
      if (course?.id === 4) await new Promise(resolve => setTimeout(resolve, 350));
      data = { ...course, outline: { chapters: [{ id: 1, title: "第 1 章", lessons: [{ id: 11, title: `${course?.title}的讲义`, lessonType: "article", status: "draft", contentText: "这是一份供管理员核对的实际课时正文。", assets: [] }] }] } };
    } else if (path === "/api/admin/community") data = { items: [{ id: 71, resourceTitle: "课程 1", authorName: "小林", content: "待治理的内容", rating: 3 }], total: 1, page: 1, totalPages: 1 };
    return route.fulfill({ json: { code: 200, data } });
  });
  return writes;
}

test("教师课程表格紧凑排列，待办可定位，编辑和撤回都保留操作上下文", async ({ page }, testInfo) => {
  const writes = await setup(page, "teacher");
  await page.goto("/teacher?tab=courses");
  await expect(page.locator(".teacher-resource-item")).toHaveCount(10);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const row = await page.locator(".teacher-resource-item").first().boundingBox(); expect(row.height).toBeLessThan(110);
    await page.screenshot({ path: testInfo.outputPath(`teacher-courses-${width}.png`) });
  }
  await page.getByRole("button", { name: /2 门课程需修改/ }).click();
  await expect(page.getByRole("combobox", { name: "筛选课程审核状态" })).toHaveValue("rejected");
  await expect(page.locator(".teacher-resource-item")).toHaveCount(2);
  await page.getByRole("combobox", { name: "筛选课程审核状态" }).selectOption("");
  await page.getByRole("searchbox", { name: "搜索我的课程" }).fill("课程 27");
  const row = page.locator(".teacher-resource-item"); await expect(row).toHaveCount(1);
  const edit = row.getByRole("button", { name: "编辑", exact: true }); await edit.click();
  const dialog = page.getByRole("dialog", { name: "修改课程", exact: true });
  await expect(dialog.getByRole("textbox", { name: "课程标题" })).toBeFocused();
  await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(edit).toBeFocused();
  await row.getByRole("button", { name: "撤回课程" }).click();
  await page.getByRole("dialog", { name: "撤回课程", exact: true }).getByRole("button", { name: "取消", exact: true }).click();
  expect(writes).toHaveLength(0);
  await row.getByRole("button", { name: "撤回课程" }).click();
  await page.getByRole("button", { name: "确认撤回", exact: true }).click();
  await expect(page.locator(".workspace-toast")).toContainText("下架并退回待审核");
  expect(writes).toMatchObject([{ path: "/api/teacher/resources/27", method: "DELETE" }]);
});

test("教师互动只显示一个回复面板，未回复待办和 URL 页签可刷新恢复", async ({ page }) => {
  const writes = await setup(page, "teacher"); await page.goto("/teacher");
  await page.getByRole("button", { name: /1 条互动待回复/ }).click();
  await expect(page).toHaveURL(/tab=feedback/);
  await expect(page.getByRole("checkbox", { name: "只看未回复" })).toBeChecked();
  await expect(page.locator(".teacher-inbox textarea")).toHaveCount(1);
  await page.getByRole("button", { name: "请学生补充信息" }).click();
  await page.getByRole("button", { name: "发送回复", exact: true }).click();
  await expect(page.locator(".teacher-inbox")).toContainText("暂无未回复记录");
  expect(writes[0].body.content).toContain("请补充");
  await page.reload(); await expect(page.getByRole("tab", { name: "评价与问答", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "学情与数据", exact: true }).click();
  await expect(page).toHaveURL(/tab=overview/); await page.goBack();
  await expect(page.getByRole("tab", { name: "评价与问答", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("管理员审核保持页内预览，批量发布需确认，不完整课程只能驳回", async ({ page }, testInfo) => {
  const writes = await setup(page, "admin"); await page.goto("/admin?tab=review");
  const queue = page.getByRole("list", { name: "待审核课程" }); await expect(queue.locator("li")).toHaveCount(12);
  expect((await queue.locator("li").first().boundingBox()).height).toBeLessThan(140);
  expect((await queue.getByRole("button").first().boundingBox()).width).toBeGreaterThan(240);
  await expect(queue.getByRole("checkbox", { name: "选择课程 3", exact: true })).toBeDisabled();
  const detail = page.locator(".admin-review-detail");
  await expect(detail.getByRole("button", { name: "通过并发布", exact: true })).toBeDisabled();
  await detail.getByRole("button", { name: "驳回修改", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("需要填写"); expect(writes).toHaveLength(0);
  await detail.getByRole("button", { name: "缺少资料", exact: true }).click();
  await detail.getByRole("button", { name: "驳回修改", exact: true }).click();
  await expect(queue.getByRole("checkbox", { name: "选择课程 3", exact: true })).toHaveCount(0);
  await queue.getByRole("checkbox", { name: "选择课程 4", exact: true }).check();
  await queue.getByRole("checkbox", { name: "选择课程 5", exact: true }).check();
  await page.getByRole("button", { name: "批量通过（2）", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "批量通过课程", exact: true });
  await expect(confirmation).toContainText("课程 4"); await confirmation.getByRole("button", { name: "取消", exact: true }).click();
  expect(writes).toHaveLength(1);
  await page.getByRole("button", { name: "批量通过（2）", exact: true }).click();
  await confirmation.getByRole("button", { name: "确认通过并发布", exact: true }).click();
  await expect(page.locator(".workspace-toast")).toContainText("2 门课程");
  expect(writes[1]).toMatchObject({ path: "/api/admin/resources/review-batch", body: { resourceIds: [4, 5] } });
  await expect(page).toHaveURL(/\/admin\?tab=review$/);
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`admin-review-${width}.png`) });
  }
  await page.getByRole("searchbox", { name: "搜索待审核课程" }).fill("课程 27");
  await expect(queue.locator("li")).toHaveCount(1); await expect(detail).toContainText("课程 27的讲义");
});

test("管理员翻页清空本页选择，快速切换预览不会显示旧课程，失败批次可重试", async ({ page }) => {
  const writes = await setup(page, "admin", { failBatch: true }); await page.goto("/admin");
  const queue = page.getByRole("list", { name: "待审核课程" });
  await queue.getByRole("checkbox", { name: "选择课程 5", exact: true }).check();
  await page.getByRole("button", { name: "下一页", exact: true }).click();
  await expect(page.getByRole("button", { name: "批量通过", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "上一页", exact: true }).click();
  await queue.getByRole("button").filter({ hasText: /^课程 4/ }).click();
  await queue.getByRole("button").filter({ hasText: /^课程 5/ }).click();
  await expect(page.getByRole("region", { name: "课程预览" })).toContainText("课程 5的讲义");
  await page.waitForTimeout(450);
  await expect(page.getByRole("region", { name: "课程预览" })).not.toContainText("课程 4的讲义");
  await queue.getByRole("checkbox", { name: "选择课程 5", exact: true }).check();
  await page.getByRole("button", { name: "批量通过（1）", exact: true }).click();
  await page.getByRole("button", { name: "确认通过并发布", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("状态已变化");
  expect(writes).toHaveLength(1); await expect(queue.getByRole("checkbox", { name: "选择课程 5", exact: true })).toBeChecked();
});

test("管理课程和社区都可分页搜索，删除包含内容摘要并可取消", async ({ page }) => {
  const writes = await setup(page, "admin"); await page.goto("/admin?tab=content");
  await expect(page.locator(".admin-table tbody tr")).toHaveCount(12);
  await page.getByRole("searchbox", { name: "搜索全部课程" }).fill("课程 27");
  await expect(page.locator(".admin-table tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "课程预览 · 课程 27", exact: true });
  await expect(preview).toContainText("课程 27的讲义"); await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: /评论与问答/ }).click();
  await page.reload(); await expect(page.getByRole("tab", { name: /评论与问答/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("region", { name: "课程评价", exact: true }).getByRole("button", { name: "删除评价", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "删除评价", exact: true });
  await expect(dialog).toContainText("待治理的内容"); await dialog.getByRole("button", { name: "取消", exact: true }).click();
  expect(writes).toHaveLength(0);
});
