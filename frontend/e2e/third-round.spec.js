import { test, expect } from "@playwright/test";
import { setupLearningFlow } from "./support/rectification-fixture";

test("经典路线完整预览与返回均不保存，采用失败后保留详情", async ({ page }) => {
  await setupLearningFlow(page);
  let writes = 0;
  const courses = Array.from({length:8}, (_,i) => ({id:i+1,title:`Java 路线课程 ${i+1}`,learningStage:i<3?"foundation":i<6?"intermediate":"advanced"}));
  await page.route("**/api/learning/planning/classic", route => route.fulfill({json:{code:200,data:[{id:"java-backend",title:"Java 后端开发",subject:"Java",available:true,stepCount:8,description:"语言基础到服务端项目",courses}]}}));
  await page.route("**/api/learning/planning/classic/java-backend", route => {
    writes++;
    return route.fulfill({status:503,json:{code:503,message:"保存暂时失败，请重试"}});
  });
  await page.goto("/planning?mode=classic");
  await page.getByRole("button", {name:"查看路径详情"}).click();
  const detail=page.getByRole("region",{name:"经典路径详情"});
  await expect(detail.getByRole("listitem")).toHaveCount(8);
  await expect(detail).toContainText("Java 路线课程 8");
  expect(writes).toBe(0);
  await page.getByRole("button",{name:"返回经典路线"}).click();
  expect(writes).toBe(0);
  await page.getByRole("button",{name:"查看路径详情"}).click();
  await page.getByRole("button",{name:"采用此路径"}).click();
  await expect(page.getByRole("alert")).toContainText("保存暂时失败");
  await expect(detail).toBeVisible();
  await expect(page.getByRole("button",{name:"采用此路径"})).toBeEnabled();
  expect(writes).toBe(1);
});

test("首页顺序明确，推荐与分类来自课程数据，知小度保持可达", async ({page}) => {
  await setupLearningFlow(page);
  await page.goto("/home");
  await expect(page.getByRole("region",{name:"推荐课程",exact:true}).getByRole("heading")).toHaveCount(5);
  const regions = [".course-home-about", ".course-home-heading", ".learning-strip", ".home-recommendations", ".course-catalog"];
  const tops = await Promise.all(regions.map(selector => page.locator(selector).evaluate(node => node.getBoundingClientRect().top)));
  expect(tops).toEqual([...tops].sort((a,b)=>a-b));
  await page.getByRole("button",{name:"兴趣推荐",exact:true}).click();
  await expect(page.getByRole("button",{name:"兴趣推荐",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"知小度",exact:true}).click();
  await expect(page).toHaveURL(/\/chat$/);
});

test("报告展示四类真实数据图表，下载失败后可重试且保留周期", async ({page}) => {
  const state=await setupLearningFlow(page); state.completed=true; state.submitted=true;
  let downloads=0;
  await page.route("**/api/learning/report/download?days=30", route => {
    downloads++;
    return downloads===1 ? route.fulfill({status:503,json:{code:503,message:"报告导出暂时失败"}}) : route.fulfill({contentType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",body:Buffer.from("download response")});
  });
  await page.goto("/report");
  await page.getByRole("button",{name:"近 30 天"}).click();
  await expect(page.getByRole("img",{name:/六维学习表现雷达图/})).toBeVisible();
  await page.getByRole("button",{name:"答题正确率",exact:true}).click();
  await expect(page.getByRole("img",{name:/每日答题正确率/})).toBeVisible();
  await expect(page.getByRole("img",{name:/每七日学习时长/})).toBeVisible();
  await expect(page.getByRole("img",{name:/学习方向时长占比/})).toBeVisible();
  await expect(page.locator(".report-metrics")).toContainText("测验平均分50");
  await page.getByRole("button",{name:"下载报告",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("报告导出暂时失败");
  const downloaded=page.waitForEvent("download");
  await page.getByRole("button",{name:"下载报告",exact:true}).click();
  expect((await downloaded).suggestedFilename()).toMatch(/学情报告.*\.docx$/);
  expect(downloads).toBe(2);
  await expect(page.getByRole("button",{name:"近 30 天"})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"AI 深度分析"}).click();
  await expect(page).toHaveURL(/\/agents$/);
});
