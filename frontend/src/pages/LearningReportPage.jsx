import { useEffect, useRef, useState } from "react";
import { ArrowRight, Download, RefreshCcw } from "lucide-react";
import request from "../utils/request";
import { LearningQuality, WeeklyStudy, StudyShare } from "../components/LearningReportCharts";
import { TrendChart } from "../components/LearningDataOverview";
import "../third-round.css";
import "../learning-report-visual.css";

const trendMetrics = [
  { key: "studyMinutes", label: "学习时长", unit: "分钟" },
  { key: "averageScore", label: "测验均分", unit: "分" },
  { key: "accuracy", label: "答题正确率", unit: "%" }
];
const number = value => typeof value === "number" && Number.isFinite(value);
const decimal = value => value.toLocaleString("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function TrendFacts({ report, metric }) {
  const rows = report.trend || [];
  if (metric.key === "studyMinutes") {
    const recorded = rows.filter(row => number(row.seconds));
    const peak = recorded.reduce((best, row) => !best || row.seconds > best.seconds ? row : best, null);
    return <p className="report-data-facts"><span>记录日均 <b>{recorded.length ? decimal(report.totalSeconds / 60 / recorded.length) : "—"}</b> 分钟</span>{peak?.seconds > 0 && <span>单日最高 <b>{decimal(peak.seconds / 60)}</b> 分钟<time>{peak.date.slice(5).replace("-", "/")}</time></span>}</p>;
  }
  if (metric.key === "averageScore") {
    const scores = rows.filter(row => number(row.score));
    const peak = scores.reduce((best, row) => !best || row.score > best.score ? row : best, null);
    return <p className="report-data-facts"><span>有效测验 <b>{report.validQuizCount}</b> 次</span>{peak && <span>最高日均分 <b>{peak.score}</b> 分<time>{peak.date.slice(5).replace("-", "/")}</time></span>}</p>;
  }
  return <p className="report-data-facts"><span>答对 <b>{report.correctAnswers}</b> / {report.answeredQuestions} 题</span><span>有作答记录 <b>{rows.filter(row => Number(row.answeredQuestions) > 0).length}</b> 天</span></p>;
}

export default function LearningReportPage({ setPage }) {
  const [days, setDays] = useState(() => new URLSearchParams(window.location.search).get("days") === "30" ? 30 : 7);
  const [version, setVersion] = useState(0), [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [metricKey, setMetricKey] = useState("studyMinutes");
  const serial = useRef(0);
  const reportRef = useRef(null);
  const [downloading, setDownloading] = useState(false), [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    const navigation = document.querySelector(".topbar");
    if (!navigation) return;
    const updateOffset = () => reportRef.current?.style.setProperty("--report-nav-offset", `${navigation.getBoundingClientRect().height}px`);
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(navigation);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const id = ++serial.current; setLoading(true); setError("");
    request(`/learning/report?days=${days}`).then(result => { if (id === serial.current) setData(result); }).catch(cause => { if (id === serial.current) setError(cause.message); }).finally(() => { if (id === serial.current) setLoading(false); });
    return () => { serial.current++; };
  }, [days, version]);
  const shown = data?.period === days ? data : null;
  const download = async () => {
    if (!shown || downloading) return;
    setDownloading(true); setDownloadError("");
    try {
      const blob = await request(`/learning/report/download?days=${days}`, { responseType: "blob", timeout: 60000 });
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = `知度课堂-学情报告-${shown.endDate}.docx`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setDownloadError(cause.message || "报告下载失败，请重试。"); }
    finally { setDownloading(false); }
  };
  const rows = shown?.trend || [];
  const metric = trendMetrics.find(item => item.key === metricKey);
  const chartData = shown && { startDate: shown.startDate, endDate: shown.endDate, trend: rows.map(row => ({ ...row, studyMinutes: number(row.seconds) ? row.seconds / 60 : null, averageScore: row.score })) };
  return <main className="content student-report-page student-report-visual" ref={reportRef}>
    <header className="student-page-heading report-page-toolbar">
      <h1>完整学情报告</h1>
      <div className="report-header-actions">
        <button data-action="secondary" disabled={loading} onClick={() => setVersion(v => v + 1)}><RefreshCcw size={15} />{loading ? "正在分析…" : shown ? "重新分析" : "生成报告"}</button>
        <button className="report-download" data-action="secondary" disabled={!shown || loading || downloading} onClick={download}><Download size={15} />{downloading ? "正在下载…" : "下载报告"}</button>
        <button className="report-ai-action" data-action="primary" onClick={() => setPage("agents")}>AI 深度分析<ArrowRight size={15} /></button>
      </div>
    </header>
    {error && <div role="alert" className="inline-error-state">{error}<button onClick={() => setVersion(v => v + 1)}>重新加载</button></div>}
    {downloadError && <p role="alert" className="inline-error-state">{downloadError}</p>}
    <div className="report-workspace" aria-busy={loading}>
      <section className="report-overview" aria-label="学习数据概览">
        <header><h2>数据概览</h2><div className="report-period-row"><div role="group" aria-label="分析周期">{[7, 30].map(value => <button key={value} aria-pressed={days === value} onClick={() => setDays(value)}>近 {value} 天</button>)}</div>{shown && <span>{shown.startDate} — {shown.endDate}</span>}</div></header>
        <dl className="report-metrics">
          <div><dt>学习时长</dt><dd>{shown ? decimal(shown.totalSeconds / 60) : "—"}<small>分钟</small></dd><dd className="report-metric-detail">活跃 <b>{shown?.activeDays ?? "—"}</b> 天</dd></div>
          <div><dt>测验平均分</dt><dd>{shown?.averageScore ?? "—"}<small>分</small></dd><dd className="report-metric-detail">有效测验 <b>{shown?.validQuizCount ?? "—"}</b> 次</dd></div>
          <div><dt>答题正确率</dt><dd>{shown?.accuracy ?? "—"}<small>%</small></dd><dd className="report-metric-detail">答对 <b>{shown?.correctAnswers ?? "—"}</b> / {shown?.answeredQuestions ?? "—"} 题</dd></div>
          <div><dt>课时完成率</dt><dd>{shown?.completionRate ?? "—"}<small>%</small></dd><dd className="report-metric-detail">累计完成 <b>{shown?.completedLessons ?? "—"}</b> / {shown?.totalLessons ?? "—"} 课时</dd></div>
        </dl>
      </section>
      {shown ? <>
        <div className="report-primary-row">
          <section className="report-panel report-main-trend" aria-label="学习趋势">
            <header><h2>学习趋势</h2><div className="report-trend-tabs" role="group" aria-label="报告趋势指标">{trendMetrics.map(item => <button key={item.key} aria-pressed={item.key === metricKey} onClick={() => setMetricKey(item.key)}>{item.label}</button>)}</div></header>
            <TrendFacts report={shown} metric={metric} />
            <TrendChart current={chartData} metric={metric} ariaLabel={`每日${metric.key === "studyMinutes" ? "有效学习时长" : metric.label}折线图，单位${metric.unit}`} />
          </section>
          <LearningQuality report={shown} />
        </div>
        <div className="report-secondary-row">
          <section className="report-panel report-weekly-panel"><header><h2>学习周期对比</h2><span>分钟</span></header><WeeklyStudy rows={rows} /></section>
          <section className="report-panel report-share-panel"><header><h2>学习方向占比</h2></header><StudyShare items={shown.timeBySubject || []} /></section>
        </div>
      </> : !error && <p role="status">正在载入数据…</p>}
    </div>
  </main>;
}
