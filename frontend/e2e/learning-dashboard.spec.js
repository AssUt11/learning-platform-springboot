import { test, expect } from "@playwright/test";
import { setupLearningFlow } from "./support/rectification-fixture";
import { dashboardFixture } from "./support/dashboard-fixture";

function data(days=7, empty=false) {
  const end=new Date("2026-12-22T00:00:00Z"), date=offset=>new Date(+end+offset*86400000).toISOString().slice(0,10);
  const report={period:days,startDate:date(1-days),endDate:date(0),updatedAt:"2026-12-22T12:00:00Z",totalSeconds:empty?0:days*(days+1)*60,activeDays:empty?0:days,quizCount:empty?0:2,averageScore:empty?null:80,accuracy:empty?null:75,trend:Array.from({length:days},(_,i)=>({date:date(i-days+1),seconds:empty?0:(i+1)*120,quizCount:i===days-1&&!empty?2:0,score:i===days-1&&!empty?80:null,accuracy:i===days-1&&!empty?75:null})),recentQuiz:empty?null:{score:80}};
  const dashboard=dashboardFixture(report);
  dashboard.current.values.videoMinutes=empty?0:days*(days+1)/2;
  dashboard.current.values.viewedLessons=empty?0:3;
  dashboard.current.trend.forEach((day,i)=>{day.videoMinutes=empty?0:i+1;day.viewedLessons=empty?0:i%3+1;});
  dashboard.previous={startDate:date(1-days*2),endDate:date(-days),observedDays:empty?0:days,values:{...dashboard.current.values,studyMinutes:empty?null:days*(days+1)/2,videoMinutes:empty?null:days,viewedLessons:empty?null:2,averageScore:empty?null:60,accuracy:empty?null:50},trend:dashboard.current.trend.map((day,i)=>({...day,date:date(i-days*2+1),studyMinutes:empty?null:i+1,videoMinutes:empty?null:1,viewedLessons:empty?null:1,averageScore:empty?null:60,accuracy:empty?null:50}))};
  dashboard.metrics=dashboard.metrics.map(metric=>({...metric,value:dashboard.current.values[metric.key],previousValue:dashboard.previous.values[metric.key],comparisonAvailable:!empty&&dashboard.previous.values[metric.key]!=null}));
  return dashboard;
}

test("六项指标切换真实曲线，鼠标与键盘可以查看日值并对比上期", async ({page})=>{
  await setupLearningFlow(page);
  await page.route("**/api/learning/dashboard?**",route=>route.fulfill({json:{code:200,data:data()}}));
  await page.goto("/learning");
  const dashboard=page.getByRole("region",{name:"个人学习数据看板"});
  const metrics=dashboard.getByRole("group",{name:"趋势指标"});
  await expect(metrics.getByRole("button")).toHaveCount(6);
  const video=metrics.getByRole("button",{name:/^视频观看/});await video.click();await expect(video).toHaveAttribute("aria-pressed","true");
  const chart=dashboard.getByRole("img",{name:/视频观看趋势图/});await chart.focus();await chart.press("End");
  await expect(dashboard.getByRole("status")).toContainText("2026-12-22");
  await expect(dashboard.getByRole("status")).toContainText("7.0 分钟");
  await dashboard.getByRole("checkbox",{name:"对比上期"}).check();
  await expect(dashboard.locator(".dashboard-previous-line")).toHaveCount(1);
  await chart.focus();await chart.press("End");await expect(dashboard.getByRole("status")).toContainText("上期 12-15");
  await metrics.getByRole("button",{name:/^提交测验/}).click();
  await expect(dashboard.getByRole("img",{name:/提交测验趋势图/})).toBeVisible();
  expect((await dashboard.locator("svg text[text-anchor=end]").allTextContents()).every(label=>!label.includes("."))).toBe(true);
  await expect(dashboard).not.toContainText("收益");
});

test("周期切换丢弃迟到结果，更新当前周期的卡片和图表",async({page})=>{
  await setupLearningFlow(page);let release;
  const delay=new Promise(resolve=>release=resolve);
  await page.route("**/api/learning/dashboard?**",async route=>{const days=Number(new URL(route.request().url()).searchParams.get("days"));if(days===7)await delay;await route.fulfill({json:{code:200,data:data(days)}});});
  await page.goto("/learning");await page.getByRole("button",{name:"近30天",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"个人学习数据看板"});
  await expect(dashboard.getByRole("img",{name:/学习时长趋势图/})).toHaveAttribute("aria-label",/2026-11-23至2026-12-22/);release();
  await expect(dashboard.getByRole("button",{name:"近30天",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(dashboard.getByRole("img",{name:/学习时长趋势图/})).toHaveAttribute("aria-label",/2026-11-23至2026-12-22/);
});

test("指定周期和指标的链接打开对应曲线",async({page})=>{
  await setupLearningFlow(page);
  await page.route("**/api/learning/dashboard?**",route=>route.fulfill({json:{code:200,data:data(Number(new URL(route.request().url()).searchParams.get("days")))}}));
  await page.goto("/learning?days=30&metric=accuracy");
  const dashboard=page.getByRole("region",{name:"个人学习数据看板"});
  await expect(dashboard.getByRole("button",{name:"近30天",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(dashboard.getByRole("img",{name:/答题正确率趋势图/})).toHaveAttribute("aria-label",/2026-11-23至2026-12-22/);
});

test("看板失败可重试，零与缺失分开显示且其他学习功能可用",async({page})=>{
  await setupLearningFlow(page);let calls=0;
  await page.route("**/api/learning/dashboard?**",route=>++calls===1?route.fulfill({status:503,json:{code:503,message:"学习数据暂时离线"}}):route.fulfill({json:{code:200,data:data(7,true)}}));
  await page.goto("/learning");await expect(page.getByRole("alert")).toContainText("学习数据暂时离线");
  await page.getByRole("button",{name:"重新加载看板"}).click();
  const dashboard=page.getByRole("region",{name:"个人学习数据看板"});
  await expect(dashboard.getByRole("button",{name:/^学习时长/})).toContainText("0.0分钟");
  await dashboard.getByRole("button",{name:/^测验均分/}).click();
  await expect(dashboard).toContainText("暂无测验记录");
  await expect(dashboard.getByRole("checkbox",{name:"对比上期"})).toBeDisabled();
  await expect(dashboard.locator("figcaption")).toHaveCount(0);
  await expect(dashboard).not.toContainText("上期数据不足");
  await page.getByRole("button",{name:"查看完整报告",exact:true}).click();await expect(page).toHaveURL(/\/report$/);
});

test("三个桌面宽度中指标、曲线与继续学习可见且没有横向溢出",async({page},info)=>{
  await setupLearningFlow(page);
  await page.route("**/api/learning/dashboard?**",route=>route.fulfill({json:{code:200,data:data()}}));
  for(const width of [1280,1440,1920]){
    await page.setViewportSize({width,height:1000});await page.goto("/learning");
    const dashboard=page.getByRole("region",{name:"个人学习数据看板"});
    await expect(dashboard.getByRole("img",{name:/学习时长趋势图/})).toBeInViewport();
    await expect(dashboard.getByRole("button",{name:/^答题正确率/})).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.getByRole("region",{name:"我的学习计划",exact:true}).getByRole("button",{name:"继续学习",exact:true})).toBeInViewport();
    await page.screenshot({path:info.outputPath(`learning-dashboard-${width}.png`),fullPage:true});
  }
});
