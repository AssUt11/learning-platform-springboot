import { expect, test } from "@playwright/test";

test("重播按前台播放墙钟计时，暂停和隐藏页面不累计，保存附唯一活动标识", async ({ page }) => {
  test.setTimeout(65000);
  const saves = [];
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 51, name: "活动记录测试学生", role: "student" }));
    localStorage.setItem("learning_token", "activity-fixture-token");
    localStorage.setItem("learning_preferences", JSON.stringify(["数据库"]));
  });
  await page.route("**/activity-fixture.mp4", () => {});
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    let data = {};
    if (path === "/api/courses/12") data = {
      id: 12, title: "活动记录课程", subject: "数据库",
      outline: { chapters: [{ id: 1, title: "示例章节", lessons: [
        { id: 34, title: "重播视频", lessonType: "video", durationSeconds: 100 }
      ] }] }
    };
    else if (path === "/api/learning/courses/12/progress") data = {
      totalLessons: 1, completedLessons: 0, progressPercent: 90,
      lessons: [{ lessonId: 34, completed: false, lastPositionSeconds: 90, progressPercent: 90 }]
    };
    else if (path === "/api/learning/lessons/34/playback") data = { lessonId: 34, assetId: 9, playable: true, videoUrl: "/activity-fixture.mp4" };
    else if (path === "/api/learning/lessons/34/progress") {
      saves.push(request.postDataJSON());
      data = { lessonId: 34, completed: false, progressPercent: 90, lastPositionSeconds: 90 };
    }
    else if (path === "/api/practice/courses/12/assessment") data = { unlocked: false, totalLessons: 1, completedLessons: 0, stages: [], quiz: null };
    else if (path.endsWith("/latest")) data = { available: false };
    else if (path === "/api/categories") data = [];
    else if (path === "/api/preferences") data = { subjects: ["数据库"] };
    await route.fulfill({ json: { code: 200, data } });
  });
  await page.goto("/learn/12/34");
  const video = page.locator("video");
  await expect(video).toHaveCount(1);
  await video.evaluate(element => {
    Object.defineProperties(element, {
      readyState: { configurable: true, value: 4 },
      paused: { configurable: true, value: false },
      ended: { configurable: true, value: false },
      seeking: { configurable: true, value: false },
      duration: { configurable: true, value: 100 },
      currentTime: { configurable: true, value: 12 }
    });
    element.dispatchEvent(new Event("timeupdate"));
  });
  await expect.poll(() => saves.some(save => save.activeSeconds >= 14), { timeout: 22000 }).toBe(true);
  const measured = saves.filter(save => save.activeSeconds > 0);
  expect(measured[0].positionSeconds).toBe(12);
  expect(measured[0].activeSeconds).toBeLessThanOrEqual(20);
  expect(measured[0].activityEventId).toMatch(/^[a-f0-9-]{36}$/i);
  await video.evaluate(element => {
    Object.defineProperty(element, "paused", { configurable: true, value: true });
    element.dispatchEvent(new Event("pause"));
  });
  await expect.poll(() => saves.some(save => save.eventType === "pause")).toBe(true);
  await page.waitForTimeout(1200);
  const savedCount = saves.length;
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(17000);
  expect(saves.length).toBe(savedCount);
  expect(new Set(saves.map(save => save.activityEventId)).size).toBe(saves.length);
});
