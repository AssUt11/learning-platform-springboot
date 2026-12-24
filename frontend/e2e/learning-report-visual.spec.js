import { test,expect } from "@playwright/test";
import { setupLearningFlow } from "./support/rectification-fixture";

test("学生报告以大趋势图配六维表现，数据文字与真实指标一致",async({page},info)=>{
  const state=await setupLearningFlow(page);state.completed=true;state.submitted=true;
  await page.goto("/report");
  const report=page.locator(".student-report-visual");
  await expect(report.locator(".report-panel")).toHaveCount(4);
  for(const name of [/六维学习表现雷达图/,/每日有效学习时长/,/每七日学习时长/,/学习方向时长占比/])await expect(report.getByRole("img",{name})).toBeVisible();
  await expect(report.locator(".dashboard-current-line")).toHaveCSS("stroke", "rgb(37, 99, 235)");
  await expect(report.locator(".report-metrics")).toContainText("活跃 1 天");
  await expect(report.locator(".report-metrics")).toContainText("有效测验 1 次");
  await expect(report.locator(".report-metrics")).toContainText("答对 1 / 2 题");
  await expect(report.locator(".report-metrics")).toContainText("累计完成 1 / 1 课时");
  await expect(report.locator(".report-data-facts")).toContainText("记录日均 1.4 分钟");
  await expect(report.locator(".report-data-facts")).toContainText("单日最高 10.0 分钟");
  await report.getByRole("button",{name:"测验均分",exact:true}).click();
  await expect(report.getByRole("img",{name:/每日测验均分/})).toBeVisible();
  await report.getByRole("button",{name:"答题正确率",exact:true}).click();
  await expect(report.getByRole("img",{name:/每日答题正确率/})).toBeVisible();
  await expect(report.locator(".report-data-facts")).toContainText("答对 1 / 2 题");
  await report.getByRole("button",{name:"学习时长",exact:true}).click();
  await expect(report).not.toContainText("异常处理与资源释放");
  for(const text of ["学习诊断","薄弱知识点","下一次学习建议","未学","复习","建议","数据来源"]){await expect(report).not.toContainText(text);}
  await expect(report.locator("figcaption,details,.report-course-progress,.report-suggestions")).toHaveCount(0);
  await expect(report.locator(".report-metrics")).toContainText("测验平均分50分");
  for(const width of [1280,1440,1920]){
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const trend=await report.locator(".report-main-trend").boundingBox(),radar=await report.locator(".report-quality").boundingBox();
    expect(trend.width).toBeGreaterThan(radar.width*1.6);
    expect(Math.abs(trend.height-radar.height)).toBeLessThan(1);
    await page.screenshot({path:info.outputPath(`visual-report-${width}.png`),fullPage:true});
  }
});

test("零分与暂无成绩分开表示，周期和下载功能保持可用",async({page})=>{
  const state=await setupLearningFlow(page);state.submitted=true;state.answers=[1,0];
  await page.goto("/report?days=30");
  await expect(page.locator(".report-metrics")).toContainText("测验平均分0分");
  await expect(page.getByRole("button",{name:"近 30 天"})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("button",{name:"下载报告",exact:true})).toBeEnabled();
  state.submitted=false;
  await page.getByRole("button",{name:"重新分析"}).click();
  await expect(page.locator(".report-metrics")).toContainText("测验平均分—分");
  await expect(page.locator(".report-panel")).toHaveCount(4);
  await expect(page.locator(".report-metrics")).toContainText("有效测验 0 次");
});

test("AI 深度分析在滚动、更新和加载失败时持续可用",async({page})=>{
  const state=await setupLearningFlow(page);state.completed=true;state.submitted=true;
  await page.setViewportSize({width:1440,height:700});
  await page.goto("/report?days=30");
  const action=page.getByRole("button",{name:"AI 深度分析",exact:true});
  await expect(action).toHaveCount(1);
  await expect(action).toHaveCSS("background-color","rgb(37, 99, 235)");
  await expect(page.locator(".report-panel")).toHaveCount(4);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await expect.poll(async()=>{
    const button=await action.boundingBox(),nav=await page.locator(".topbar").boundingBox();
    return button.y>=nav.y+nav.height && button.y+button.height<=700;
  }).toBe(true);
  const button=await action.boundingBox();
  expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest("button")?.textContent.includes("AI 深度分析"),{x:button.x+button.width/2,y:button.y+button.height/2})).toBe(true);
  let pending;
  await page.route("**/api/learning/report?days=30",route=>{pending=route;});
  await page.getByRole("button",{name:"重新分析",exact:true}).click();
  await expect(page.getByRole("button",{name:"正在分析…",exact:true})).toBeDisabled();
  await expect(action).toBeEnabled();
  await expect.poll(()=>Boolean(pending)).toBe(true);
  await pending.fulfill({status:503,json:{code:503,message:"记录暂时不可用"}});
  await expect(page.getByRole("alert")).toContainText("记录暂时不可用");
  await expect(action).toBeEnabled();
  await action.click();
  await expect(page).toHaveURL(/\/agents/);
});
