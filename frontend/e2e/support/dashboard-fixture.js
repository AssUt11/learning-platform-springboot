export function dashboardFixture(report) {
  const definitions = [["studyMinutes","学习时长","分钟"],["videoMinutes","视频观看","分钟"],["viewedLessons","观看课时","节"],["quizCount","提交测验","次"],["averageScore","测验均分","分"],["accuracy","答题正确率","%"]];
  const trend = (report.trend || []).map(day => ({ date:day.date,studyMinutes:day.seconds==null?null:day.seconds/60,videoMinutes:0,viewedLessons:day.seconds>0?1:0,quizCount:day.quizCount||0,averageScore:day.score??null,accuracy:day.accuracy??null }));
  const values = {studyMinutes:(report.totalSeconds||0)/60,videoMinutes:0,viewedLessons:report.totalSeconds>0?1:0,quizCount:report.quizCount||0,averageScore:report.averageScore??null,accuracy:report.accuracy??null};
  const previous = {startDate:"2026-11-21",endDate:"2026-11-27",observedDays:0,values:{},trend:trend.map(day=>({...day,studyMinutes:null,videoMinutes:null,viewedLessons:null,quizCount:null,averageScore:null,accuracy:null}))};
  return {period:report.period,updatedAt:report.updatedAt,current:{startDate:report.startDate,endDate:report.endDate,observedDays:report.period,values,trend},previous,report,metrics:definitions.map(([key,label,unit])=>({key,label,unit,value:values[key],previousValue:null,comparisonAvailable:false}))};
}
