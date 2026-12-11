import { expect, test } from "@playwright/test";

async function setup(page) {
  const state = { writes: [], generations: 0, release: null };
  await page.addInitScript(() => {
    localStorage.setItem("learning_user", JSON.stringify({ id: 51, name: "导航验证学生", role: "student" }));
    localStorage.setItem("learning_token", "section-nav-fixture");
  });
  await page.route("**/api/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) return route.continue();
    if (!["GET", "HEAD"].includes(req.method())) state.writes.push(path);
    let data = {};
    if (path === "/api/courses/12") data = {
      id: 12, title: "Java 学习导航", subject: "Java",
      outline: { chapters: [{ id: 1, title: "面向对象", lessons: [
        { id: 34, title: "类、对象与接口", lessonType: "article", contentText: "## 学习讲义\n\n" + "类封装状态与行为，接口描述调用者可以依赖的契约。结合完成策略的案例，先区分职责，再检查各自实现。\n\n".repeat(24) },
        { id: 35, title: "继承与多态", lessonType: "article", contentText: "多态使调用者依赖统一契约，在不同实现间切换。".repeat(20) }
      ] }] }
    };
    else if (path === "/api/learning/courses/12/progress") data = { totalLessons: 2, completedLessons: 2, progressPercent: 100, lessons: [{ lessonId: 34, completed: true, progressPercent: 100 }, { lessonId: 35, completed: true, progressPercent: 100 }] };
    else if (path === "/api/practice/courses/12/assessment") data = { unlocked: true, totalLessons: 2, completedLessons: 2, nextDifficulty: "基础", stages: [{ difficulty: "基础", unlocked: true, passed: false }], quiz: null, generating: false };
    else if (path === "/api/practice/courses/12/lessons/34/generate") {
      state.generations++;
      await new Promise(resolve => { state.release = resolve; });
      data = { available: true, quizId: "navigation-quiz", difficulty: "基础", submitted: false, questions: [{ stem: "接口描述什么？", options: ["调用契约", "配色", "字号", "窗口"], sourceLessonTitle: "类、对象与接口" }] };
    } else if (path === "/api/ai/models") data = { enabled: true, defaultId: "llamafactory", models: [{ id: "llamafactory", label: "测试模型", available: true, status: "ready", canStart: false }] };
    else if (path.endsWith("/latest")) data = { available: false, generating: false };
    else if (path === "/api/categories") data = [];
    else if (path === "/api/preferences") data = { subjects: ["Java"] };
    await route.fulfill({ json: { code: 200, data } });
  });
  return state;
}

const nav = page => page.getByRole("navigation", { name: "学习页快捷导航" });
const tutorLauncher = page => page.getByRole("button", { name: "AI 伴学", exact: true });
const tutorDialog = page => page.getByRole("dialog", { name: "AI 伴学", exact: true });

test("右侧按钮跳到对应功能并高亮，保留课程且不触发出题或学习写入", async ({ page }) => {
  const state = await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/learn/12/34");
  await expect(nav(page)).toBeVisible();
  await expect(tutorLauncher(page)).toHaveAttribute("aria-expanded", "false");
  await expect(tutorDialog(page)).toBeHidden();
  await expect(page.locator(".learn-stage .ai-tutor-panel")).toHaveCount(0);
  for (const [label, id] of [["课程测试", "course-assessment"], ["智能出题", "lesson-practice"], ["课时内容", "lesson-content"]]) {
    const link = nav(page).getByRole("link", { name: label, exact: true });
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await link.click();
    if (id === "course-assessment" || id === "lesson-practice") {
      const dialog = page.getByRole("dialog", { name: id === "course-assessment" ? "AI 课程测试" : "智能出题", exact: true });
      await expect(dialog).toBeVisible();
      await expect(page.locator(`.learn-section-link[href="#${id}"]`)).toHaveAttribute("aria-current", "location");
      await expect(page).toHaveURL(new RegExp(`/learn/12/34#${id}$`));
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(link).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
      continue;
    }
    await expect(page.locator(`#${id}`)).toBeFocused();
    await expect(link).toHaveAttribute("aria-current", "location");
    await expect.poll(() => page.locator(`#${id}`).evaluate(element => {
      const box = element.getBoundingClientRect(), header = document.querySelector(".topbar").getBoundingClientRect();
      return box.top >= header.bottom && box.top < innerHeight - 80;
    })).toBe(true);
    await expect(page).toHaveURL(new RegExp(`/learn/12/34#${id}$`));
  }
  const rail = await nav(page).boundingBox(), content = await page.locator(".learn-stage").boundingBox();
  expect(rail.x).toBeGreaterThanOrEqual(content.x + content.width + 8);
  const scrollBefore = await page.evaluate(() => {
    window.scrollTo({ top: 520, behavior: "instant" });
    return window.scrollY;
  });
  const tutor = tutorDialog(page);
  await tutorLauncher(page).click();
  await expect(tutor).toBeFocused();
  const outline = page.getByRole("button", { name: /课程目录/ });
  await expect(outline).toBeVisible();
  await expect(outline).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#learn-outline-contents")).toBeHidden();
  await expect.poll(async () => {
    const courseBody = await page.locator(".learn-stage").boundingBox();
    const tutorBox = await tutor.boundingBox();
    return courseBody && tutorBox ? courseBody.x + courseBody.width <= tutorBox.x : false;
  }).toBe(true);
  await expect(page).toHaveURL(/\/learn\/12\/34#lesson-content$/);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  const composer = tutor.getByRole("textbox", { name: "针对当前课时提问" });
  await tutor.getByRole("button", { name: "解释本节核心概念" }).click();
  await expect(composer).toHaveValue(/核心概念/);
  await composer.fill("待发送的问题");
  await page.keyboard.press("Escape");
  await expect(tutor).toBeHidden();
  await expect(tutorLauncher(page)).toBeFocused();
  await tutorLauncher(page).click();
  await expect(composer).toHaveValue("待发送的问题");
  await tutor.getByRole("button", { name: "收起 AI 伴学" }).click();
  await nav(page).getByRole("link", { name: "返回顶部", exact: true }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  expect(state.writes).toEqual([]);
});

test("窄屏菜单可展开、键盘关闭、点击后收起，三个宽度无内容遮挡或横向溢出", async ({ page }, testInfo) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/learn/12/34");
  const toggle = nav(page).getByRole("button", { name: "页面导航", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(nav(page).getByRole("link", { name: "智能出题", exact: true })).toBeHidden();
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    if (width < 1181) await toggle.click();
    await nav(page).getByRole("link", { name: "智能出题", exact: true }).click();
    await expect(page.locator("#lesson-practice")).toBeFocused();
    if (width < 1181) await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(nav(page)).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`section-nav-${width}.png`) });
    await tutorLauncher(page).click();
    await expect.poll(() => tutorDialog(page).evaluate(panel => {
      const bounds = panel.getBoundingClientRect();
      const composer = panel.querySelector("textarea").getBoundingClientRect();
      const controls = document.querySelector(".learn-side-tools").getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight &&
        composer.bottom < bounds.bottom && (bounds.right <= controls.left || bounds.bottom <= controls.top);
    })).toBe(true);
    if (width < 1181) {
      await toggle.click();
      await expect(tutorDialog(page)).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await toggle.click();
    } else {
      await tutorDialog(page).getByRole("button", { name: "收起 AI 伴学" }).click();
    }
  }
});

test("旧 AI 伴学锚点打开弹层，收起后可刷新课程", async ({ page }) => {
  await setup(page);
  await page.goto("/learn/12/34#lesson-ai-tutor");
  await expect(tutorDialog(page)).toBeVisible();
  await tutorDialog(page).getByRole("button", { name: "收起 AI 伴学" }).click();
  await expect(tutorLauncher(page)).toBeFocused();
  await expect(page).toHaveURL(/\/learn\/12\/34$/);
  await page.reload();
  await expect(tutorLauncher(page)).toHaveAttribute("aria-expanded", "false");
});

test("跳转期间课时出题继续生成，减少动态效果和带锚点刷新均可用", async ({ page }) => {
  const state = await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/learn/12/34#lesson-practice");
  const practice = page.getByRole("region", { name: "AI 课后练习", exact: true });
  await expect(practice).toBeInViewport();
  await practice.getByRole("button", { name: "生成课时练习", exact: true }).click();
  await expect(practice).toHaveAttribute("aria-busy", "true");
  await page.getByRole("button", { name: "关闭智能出题", exact: true }).click();
  await nav(page).getByRole("link", { name: "课时内容", exact: true }).click();
  await nav(page).getByRole("link", { name: "智能出题", exact: true }).click();
  await expect(practice).toHaveAttribute("aria-busy", "true");
  state.release();
  await expect(practice.locator("fieldset")).toHaveCount(1);
  expect(state.generations).toBe(1);
  await page.reload();
  await expect(practice).toBeInViewport();
  await expect(page.getByRole("dialog", { name: "智能出题", exact: true })).toBeVisible();
});
