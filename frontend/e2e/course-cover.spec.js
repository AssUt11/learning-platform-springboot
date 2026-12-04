import { expect, test } from "@playwright/test";

const courses = [
  { id: 31, title: "Linux 基础：权限、进程与日志排查", subject: "Linux", type: "article", coverUrl: "/uploads/missing-cover.png" },
  { id: 32, title: "考研概率统计：条件概率与随机变量", subject: "考研数学", type: "article" },
  { id: 33, title: "Spark 数据处理：分区、聚合与 Shuffle", subject: "Spark", type: "article", learningStage: "intermediate", stageLabel: "中期课程" },
  { id: 34, title: "C# WinForms 小项目训练", subject: "C#", type: "video", fileUrl: "/uploads/missing-video.mp4" }
];

async function setup(page, list = courses) {
  const state = { list };
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 71, name: "封面验证", role: "student" }));
    localStorage.setItem("learning_token", "cover-check-token");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/preferences") data = { subjects: ["Java"] };
    if (path === "/api/learning/profile") data = { needsPlanning: false, status: "deferred" };
    if (path === "/api/categories") data = [];
    if (path === "/api/courses") data = { list: state.list, total: state.list.length, totalPages: 1 };
    return route.fulfill({ json: { code: 200, data } });
  });
  await page.route("**/uploads/missing-*", (route) => route.fulfill({ status: 404, body: "Not found" }));
  return state;
}

test("课程封面按精确学科匹配，坏图片和坏视频仍保留可用的插画与课程入口", async ({ page }) => {
  await setup(page);
  await page.goto("/home");
  await expect(page.locator(".resource-card [data-course-art=linux] .course-artwork-canvas")).toBeVisible();
  await expect(page.locator(".resource-card [data-course-art=probability]")).toBeVisible();
  await expect(page.locator(".resource-card [data-course-art=spark]")).toBeVisible();
  await expect(page.locator(".resource-card").filter({ hasText: courses[2].title }).locator(".course-level-row > span").first()).toHaveText("中级课程");
  const videoCover = page.getByRole("button", { name: "查看课程：C# WinForms 小项目训练", exact: true });
  await expect(videoCover.locator("[data-course-art=csharp] .course-artwork-canvas")).toBeVisible();
  await expect(videoCover.locator(".course-artwork-photo")).toHaveCount(0);
  if (process.env.COURSE_ARTIFACT_DIR) {
    await page.locator(".studio-course-grid").screenshot({ path: `${process.env.COURSE_ARTIFACT_DIR}/covers-desktop.png` });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator(".studio-course-grid").screenshot({ path: `${process.env.COURSE_ARTIFACT_DIR}/covers-1280.png` });
  }
  await videoCover.click();
  await expect(page).toHaveURL(/\/course\/34$/);
});

test("教师提供的有效封面优先显示，失败资源不会扩展卡片或产生页面横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await setup(page, [{ ...courses[2], coverUrl: "/uploads/cover-check.png" }, courses[0]]);
  await page.route("**/uploads/cover-check.png", (route) => route.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1kAAAAASUVORK5CYII=", "base64")
  }));
  await page.goto("/home");
  const picture = page.locator(".resource-card [data-course-art=spark] .course-artwork-photo");
  await expect(picture).toBeVisible();
  await picture.scrollIntoViewIfNeeded();
  await expect.poll(() => picture.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(page.locator("[data-course-art=linux] .course-artwork-canvas")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.COURSE_ARTIFACT_DIR) {
    await page.locator(".studio-course-grid").screenshot({ path: `${process.env.COURSE_ARTIFACT_DIR}/valid-photo-fixture-1280.png` });
  }
});

test("相同课程替换预览课时后更新视频，首页预览不写学习进度", async ({ page }) => {
  const original = { id: 80, title: "Java录播预览", subject: "Java", type: "video", previewLessonId: 801 };
  const state = await setup(page, [original]);
  const writes = [];
  page.on("request", request => {
    if (request.url().includes("/api/learning/") && request.method() !== "GET") writes.push(request.url());
  });
  await page.route("**/preview-*.mp4", () => {});
  await page.route("**/api/learning/lessons/*/playback?*", route => {
    const lesson = new URL(route.request().url()).pathname.split("/").at(-2);
    return route.fulfill({ json: { code: 200, data: { playable: true, videoUrl: `/preview-${lesson}.mp4` } } });
  });
  await page.goto("/home");
  const graphPreview = page.locator(".home-map-media .course-video-preview video");
  const cardPreview = page.locator(".resource-card .course-video-preview video");
  await expect(graphPreview).toHaveAttribute("src", "/preview-801.mp4");
  await page.locator(".resource-card .course-preview-host").scrollIntoViewIfNeeded();
  await expect(cardPreview).toHaveAttribute("src", "/preview-801.mp4");
  state.list = [{ ...original, previewLessonId: 802, updatedAt: "2026-11-14T08:00:00" }];
  await page.getByRole("button", { name: "搜索课程", exact: true }).click();
  await page.locator(".home-map-media .course-preview-host").scrollIntoViewIfNeeded();
  await expect(graphPreview).toHaveAttribute("src", "/preview-802.mp4");
  await page.locator(".resource-card .course-preview-host").scrollIntoViewIfNeeded();
  await expect(cardPreview).toHaveAttribute("src", "/preview-802.mp4");
  expect(writes).toEqual([]);
});
