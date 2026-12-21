import { useEffect, useRef, useState } from "react";
import { ArrowRight, RefreshCcw } from "lucide-react";
import request from "../utils/request";
import CompactRecordList from "../components/CompactRecordList";

function formatQuizTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

function DurationTrend({ rows = [] }) {
  const width = 880, height = 205, left = 48, top = 16, bottom = 36;
  const maximum = Math.max(5, Math.ceil(Math.max(...rows.map(row => Number(row.seconds || 0) / 60), 0) / 5) * 5);
  const point = (row, index) => [left + index * (width - left - 18) / Math.max(1, rows.length - 1), top + (height - top - bottom) * (1 - Number(row.seconds || 0) / 60 / maximum)];
  const segments = []; let current = [];
  rows.forEach((row, index) => { if (row.seconds === null) { if (current.length) segments.push(current); current = []; } else current.push(point(row, index).join(",")); });
  if (current.length) segments.push(current);
  return <figure className="report-trend"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="每日有效学习时长折线图，单位分钟">
    {[0, 1, 2, 3].map(i => { const y = top + (height - top - bottom) * i / 3; return <g key={i}><line x1={left} x2={width - 18} y1={y} y2={y} /><text x={left - 10} y={y + 4} textAnchor="end">{Math.round(maximum * (1 - i / 3))}</text></g>; })}
    {segments.map((points, i) => <polyline key={i} points={points.join(" ")} />)}
    {rows.map((row, i) => { const [x, y] = point(row, i), labelled = rows.length <= 7 || i % 5 === 0 || i === rows.length - 1; return <g key={row.date}>{row.seconds !== null && <circle cx={x} cy={y} r="3"><title>{row.date}：{(Number(row.seconds) / 60).toFixed(1)} 分钟，提交测验 {row.quizCount} 次</title></circle>}{labelled && <text x={x} y={height - 10} textAnchor="middle">{row.date.slice(5).replace("-", "/")}</text>}</g>; })}
  </svg><figcaption>单位：分钟；仅计有效学习时长，采集前日期留空。</figcaption><details><summary>查看每日记录</summary><table><thead><tr><th>日期</th><th>有效学习时长</th><th>提交测验</th></tr></thead><tbody>{rows.map(row => <tr key={row.date}><td>{row.date}</td><td>{row.seconds === null ? "尚未启用采集" : `${(Number(row.seconds) / 60).toFixed(1)} 分钟`}</td><td>{row.quizCount} 次</td></tr>)}</tbody></table></details></figure>;
}

export default function LearningReportPage({ setPage }) {
  const [days, setDays] = useState(7), [version, setVersion] = useState(0), [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const serial = useRef(0);
  useEffect(() => {
    const id = ++serial.current; setLoading(true); setError("");
    request(`/learning/report?days=${days}`).then(result => { if (id === serial.current) setData(result); }).catch(cause => { if (id === serial.current) setError(cause.message); }).finally(() => { if (id === serial.current) setLoading(false); });
    return () => { serial.current++; };
  }, [days, version]);
  const shown = data?.period === days ? data : null;
  return <main className="content student-report-page">
    <header className="student-page-heading"><div><h1>完整学情报告</h1></div><div className="report-header-actions"><button onClick={() => setPage("agents")}>打开学情监测<ArrowRight size={15} /></button><button disabled={loading} onClick={() => setVersion(v => v + 1)}><RefreshCcw size={15} />{loading ? "正在分析…" : "重新分析"}</button></div></header>
    <div className="report-period-row"><div role="group" aria-label="分析周期">{[7, 30].map(value => <button key={value} aria-pressed={days === value} onClick={() => setDays(value)}>近 {value} 天</button>)}</div><span>{shown ? `${shown.startDate} 至 ${shown.endDate} · 更新于 ${new Date(shown.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}` : "正在读取所选周期…"}</span></div>
    {error && <div role="alert" className="inline-error-state">学情记录读取失败：{error}<button onClick={() => setVersion(v => v + 1)}>重新加载</button></div>}
    <div aria-busy={loading}>
      <dl className="report-metrics"><div><dt>有效学习时长</dt><dd>{shown ? (shown.totalSeconds / 60).toFixed(1) : "—"}<small>分钟</small></dd></div><div><dt>活跃学习</dt><dd>{shown?.activeDays ?? "—"}<small>/ {days} 天</small></dd><span>有效时长或提交测验</span></div><div><dt>课时完成率</dt><dd>{shown?.completionRate ?? "—"}<small>%</small></dd><span>累计完成 {shown?.completedLessons ?? "—"} / {shown?.totalLessons ?? "—"} 课时</span></div><div><dt>测验正确率</dt><dd>{shown?.accuracy ?? "—"}<small>{shown?.accuracy == null ? "待测验" : "%"}</small></dd><span>答对 {shown?.correctAnswers ?? "—"} / {shown?.answeredQuestions ?? "—"} 题 · {shown?.quizCount ?? "—"} 次测验</span></div></dl>
      {shown?.recentQuiz && <section className="report-panel report-latest-quiz"><header><h2>最近测验结果</h2><span>{formatQuizTime(shown.recentQuiz.submittedAt)}</span></header><div><strong>{shown.recentQuiz.lessonTitle || shown.recentQuiz.courseTitle || "已提交测验"}</strong><span>{shown.recentQuiz.scope === "reinforcement" ? "强化练习" : shown.recentQuiz.scope === "course" ? "课程测试" : "本节测验"} · 答对 {shown.recentQuiz.correct} / {shown.recentQuiz.answered} 题 · {shown.recentQuiz.score} 分</span>{shown.recentQuiz.lessonId && <button onClick={() => setPage("quiz", { courseId: shown.recentQuiz.courseId, lessonId: shown.recentQuiz.lessonId })}>查看本节测验<ArrowRight size={14} /></button>}</div></section>}
      <section className="report-panel"><header><h2>学习时长趋势</h2><span>近 {days} 天</span></header>{shown ? <DurationTrend rows={shown.trend || []} /> : <p role="status">{error ? "请重试后查看趋势。" : "正在汇总每日记录…"}</p>}</section>
      <div className="report-detail-grid"><section className="report-panel"><header><h2>课程完成进度</h2><span>累计</span></header>{shown?.courses?.length ? <CompactRecordList items={shown.courses} label="课程进度" resetKey={days}>{course => <div className="report-course-progress" key={course.courseId}><div className="report-course-progress-line"><button title={course.title} onClick={() => setPage("course", { courseId: course.courseId })}><span>{course.title}</span><ArrowRight size={14} /></button><span className="report-course-progress-value">{course.completedLessons}/{course.totalLessons} 课时 · {course.completionRate}%</span></div><progress max="100" value={course.completionRate} aria-label={`${course.title}完成率`} /></div>}</CompactRecordList> : <p>暂无课程进度。</p>}</section>
      <section className="report-panel"><header><h2>薄弱知识点</h2><span>最近两次相关测验</span></header>{shown?.weakTopics?.length ? <CompactRecordList items={shown.weakTopics} label="薄弱知识点" resetKey={days}>{topic => <div className="report-topic" key={topic.lessonId}><strong title={topic.lessonTitle}>{topic.lessonTitle}</strong><span>答对 {topic.correct} / {topic.answered} 题 · {topic.accuracy}%</span><button onClick={() => setPage("learn", { courseId: topic.courseId, lessonId: topic.lessonId })}>回看课时<ArrowRight size={14} /></button></div>}</CompactRecordList> : <p>{shown?.answeredQuestions ? shown.mappedTopicCount === 0 ? "本期题目暂无可验证的章节映射，请结合测验解析复习。" : "当前可分析章节中，未发现正确率低于 80% 的知识点。" : "继续完成一次测验后生成分析。"}</p>}</section></div>
      <section className="report-panel report-suggestions"><header><h2>下一次学习建议</h2></header>{shown?.suggestions?.map((item, index) => <article key={index}><div><h3>{item.title}</h3><p>{item.evidence}</p><span>{item.action}</span></div><div>{item.lessonId && <button onClick={() => setPage("quiz", { courseId: item.courseId, lessonId: item.lessonId })}>重做本节测验<ArrowRight size={14} /></button>}<button onClick={() => item.lessonId ? setPage("learn", { courseId: item.courseId, lessonId: item.lessonId }) : setPage("learning")}>{item.lessonId ? "回看对应课时" : "打开我的学习"}<ArrowRight size={14} /></button></div></article>)}</section>
      {shown && <p className="report-data-note">数据：学习活动、课时完成及测验答题记录。完成率为累计值，时长和测验按所选周期统计。{shown.invalidAttempts > 0 && `有 ${shown.invalidAttempts} 次历史测验缺少完整逐题记录，未用于正确率和薄弱点判断。`}</p>}
    </div>
  </main>;
}
