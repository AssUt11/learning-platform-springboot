import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import request from "../utils/request";
import "../learning-dashboard.css";

const definitions = [
  { key: "studyMinutes", label: "学习时长", unit: "分钟" },
  { key: "videoMinutes", label: "视频观看", unit: "分钟" },
  { key: "viewedLessons", label: "观看课时", unit: "节" },
  { key: "quizCount", label: "提交测验", unit: "次" },
  { key: "averageScore", label: "测验均分", unit: "分" },
  { key: "accuracy", label: "答题正确率", unit: "%" }
];
const numeric = value => typeof value === "number" && Number.isFinite(value);
const format = (value, metric) => !numeric(value) ? "—" : value.toLocaleString("zh-CN", { minimumFractionDigits: metric.unit === "分钟" ? 1 : 0, maximumFractionDigits: metric.unit === "分钟" || metric.key === "averageScore" ? 1 : 0 });
export function TrendChart({ current, previous, metric, compare, ariaLabel }) {
  const [hovered, setHovered] = useState(null);
  const rows = current?.trend || [], previousRows = previous?.trend || [];
  const width = 920, height = 220, left = 44, right = 20, top = 20, bottom = 36;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const values = [...rows, ...(compare ? previousRows : [])].map(row => row[metric.key]).filter(numeric);
  const percentage = ["accuracy", "averageScore"].includes(metric.key);
  const largest = Math.max(0, ...values);
  const rawMaximum = largest === 0 ? 4 : largest * 1.12;
  const magnitude = 10 ** Math.floor(Math.log10(rawMaximum / 4));
  const step = [1, 2, 2.5, 5, 10].map(value => value * magnitude).find(value => value >= rawMaximum / 4) || magnitude * 10;
  const countMetric = ["viewedLessons", "quizCount"].includes(metric.key);
  const maximum = percentage ? 100 : (countMetric ? Math.max(1, Math.ceil(step)) : step) * 4;
  const point = (row, index) => [left + index * plotWidth / Math.max(1, rows.length - 1), top + plotHeight * (1 - row[metric.key] / maximum)];
  const segments = series => {
    const result = []; let current = [];
    series.forEach((row, index) => { if (!numeric(row[metric.key])) { if (current.length) result.push(current); current = []; } else current.push(point(row, index)); });
    if (current.length) result.push(current);
    return result;
  };
  const currentSegments = segments(rows), previousSegments = compare ? segments(previousRows) : [];
  const index = hovered == null ? null : Math.min(hovered, rows.length - 1);
  const active = index == null ? null : rows[index], older = index == null ? null : previousRows[index];
  const x = index == null ? null : left + index * plotWidth / Math.max(1, rows.length - 1);
  const dateIndices = [...new Set(Array.from({ length: Math.min(7, rows.length) }, (_, i) => Math.round(i * (rows.length - 1) / Math.max(1, Math.min(7, rows.length) - 1))))];
  useEffect(() => setHovered(null), [metric.key, current?.startDate]);
  return <figure className="learning-dashboard-trend">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" tabIndex={0} preserveAspectRatio="none"
      aria-label={ariaLabel || `${metric.label}趋势图，${current?.startDate || ""}至${current?.endDate || ""}，单位${metric.unit}。可用左右方向键查看每日数据。`}
      onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(); const fraction = ((event.clientX - rect.left) / rect.width * width - left) / plotWidth; setHovered(Math.max(0, Math.min(rows.length - 1, Math.round(fraction * (rows.length - 1))))); }}
      onPointerLeave={() => setHovered(null)} onBlur={() => setHovered(null)}
      onKeyDown={event => { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return; event.preventDefault(); setHovered(event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, (hovered ?? rows.length - 1) + (event.key === "ArrowLeft" ? -1 : 1)))); }}>
      {[0, 1, 2, 3, 4].map(i => { const y = top + plotHeight * i / 4; return <g key={i}><line className="dashboard-grid-line" x1={left} x2={width - right} y1={y} y2={y} /><text x={left - 12} y={y + 4} textAnchor="end">{Number((maximum * (1 - i / 4)).toFixed(2))}</text></g>; })}
      {previousSegments.map((segment,i) => <polyline key={`previous-${i}`} className="dashboard-previous-line" points={segment.map(point => point.join(",")).join(" ")} />)}
      {currentSegments.map((segment,i) => <g key={`current-${i}`}><polyline className="dashboard-current-line" points={segment.map(point => point.join(",")).join(" ")} />{segment.length === 1 && <circle cx={segment[0][0]} cy={segment[0][1]} r="3.5" className="dashboard-current-dot" />}</g>)}
      {dateIndices.map(i => <text key={i} x={left + i * plotWidth / Math.max(1, rows.length - 1)} y={height - 8} textAnchor={i === 0 ? "start" : i === rows.length - 1 ? "end" : "middle"}>{rows[i]?.date.slice(5).replace("-", "/")}</text>)}
      {active && <g><line className="dashboard-crosshair" x1={x} x2={x} y1={top} y2={height-bottom} />{numeric(active[metric.key]) && <circle className="dashboard-hover-dot" cx={x} cy={point(active,index)[1]} r="4.5" />}</g>}
    </svg>
    {active && <div className="dashboard-chart-tooltip" role="status" style={{ left: `${Math.min(74, Math.max(1, x / width * 100 - 8))}%` }}><strong>{active.date}</strong><span><i />{metric.label}<b>{format(active[metric.key],metric)} {numeric(active[metric.key]) ? metric.unit : "暂无记录"}</b></span>{compare && older && <span className="tooltip-previous"><i />上期 {older.date.slice(5)}<b>{format(older[metric.key],metric)} {numeric(older[metric.key]) ? metric.unit : "暂无记录"}</b></span>}</div>}
    {!values.length && <p className="dashboard-chart-empty">{percentage ? "暂无测验记录" : "暂无学习记录"}</p>}
  </figure>;
}

export default function LearningDataOverview({ userId }) {
  const [days, setDays] = useState(() => new URLSearchParams(window.location.search).get("days") === "30" ? 30 : 7);
  const [metricKey, setMetricKey] = useState(() => definitions.find(item => item.key === new URLSearchParams(window.location.search).get("metric"))?.key || "studyMinutes");
  const [compare, setCompare] = useState(false), [version, setVersion] = useState(0);
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const epoch = useRef(0);
  useEffect(() => {
    const id = ++epoch.current, controller = new AbortController();
    setLoading(true); setError("");
    request(`/learning/dashboard?days=${days}`, { signal: controller.signal, timeout: 20000 }).then(result => {
      if (id !== epoch.current) return;
      if (!Array.isArray(result?.metrics) || !result.current?.trend) throw new Error("学习看板暂时无法读取，请重试。");
      setData({ ...result, owner: userId });
    }).catch(cause => { if (id === epoch.current) setError(cause.message || "学习数据暂时无法读取。"); })
      .finally(() => { if (id === epoch.current) setLoading(false); });
    return () => { epoch.current++; controller.abort(); };
  }, [userId, days, version]);
  const shown = data?.owner === userId && data.period === days ? data : null;
  const metrics = shown?.metrics || definitions.map(item => ({ ...item, value: null }));
  const selected = metrics.find(item => item.key === metricKey) || metrics[0];
  const hasPrevious = shown?.previous.trend.some(row => numeric(row[metricKey])) || false;
  const total = shown?.current.values.studyMinutes || 0, video = shown?.current.values.videoMinutes || 0;
  return <section className="learning-data-overview learning-overview" aria-label="个人学习数据看板" aria-busy={loading}>
    <header className="learning-dashboard-heading"><div><h2>数据概览</h2></div><div><div role="group" aria-label="学习数据周期">{[7,30].map(value => <button type="button" key={value} aria-pressed={days===value} onClick={() => setDays(value)}>近{value}天</button>)}</div><button type="button" className="dashboard-refresh" disabled={loading} onClick={() => setVersion(value => value+1)}><RefreshCw size={14} className={loading ? "is-refreshing" : undefined} />{loading ? "更新中" : "刷新数据"}</button></div></header>
    {error && <div className="inline-error-state" role="alert">{error}<button type="button" onClick={() => setVersion(value => value+1)}>重新加载看板</button></div>}
    <div className="learning-metric-tabs" role="group" aria-label="趋势指标">{metrics.map(metric => <button key={metric.key} type="button" data-button-style="tile" aria-pressed={metric.key===metricKey} className={metric.key===metricKey ? "is-selected" : ""} onClick={() => setMetricKey(metric.key)}><span>{metric.label}</span><strong>{format(metric.value,metric)}<small>{metric.unit}</small></strong></button>)}</div>
    <div className="learning-dashboard-chart-layout"><div className="learning-dashboard-chart-main"><div className="learning-dashboard-chart-heading"><h3>{selected.label}趋势</h3><label><input type="checkbox" checked={compare && hasPrevious} disabled={!hasPrevious} title={hasPrevious ? "对比上期" : "暂无上期数据"} onChange={event=>setCompare(event.target.checked)} />对比上期</label>{compare && hasPrevious && <span className="dashboard-comparison-legend"><i />{shown.previous.startDate.slice(5)} — {shown.previous.endDate.slice(5)}</span>}</div><TrendChart current={shown?.current} previous={shown?.previous} metric={selected} compare={compare && hasPrevious} /></div>
      <aside className="learning-dashboard-insight" aria-label="本期学习概况"><span>活跃天数</span><strong>{shown?.report.activeDays ?? "—"}<small>/ {days} 天</small></strong><div className="learning-time-split"><div className="learning-time-split-track" aria-label={`视频观看占比${total ? Math.round(video / total * 100) : 0}%`}><i style={{width:`${total ? Math.min(100,video/total*100) : 0}%`}} /></div><p><i />视频<b>{format(shown?.current.values.videoMinutes,definitions[0])} 分钟</b></p><p className="split-reading"><i />其他<b>{shown ? Math.max(0,total-video).toFixed(1) : "—"} 分钟</b></p></div>{shown?.report.recentQuiz && <button type="button" className="dashboard-recent-score" onClick={()=>setMetricKey("averageScore")}>最近测验 <b>{shown.report.recentQuiz.score} 分</b></button>}</aside>
    </div>
  </section>;
}
