import { QualityRadar, reportQuality } from "./MonitoringLearningQuality";

const minute = seconds => (Number(seconds) / 60).toFixed(1);
const shades = ["#2563eb", "#527ecb", "#7b99c4", "#9caec9", "#c1cbd9"];

export function LearningQuality({ report }) {
  const quality = reportQuality(report);
  return <section className="report-panel report-quality"><header><h2>六维学习表现</h2><span>{quality.dimensions.filter(item => typeof item.value === "number").length} / 6 项</span></header><QualityRadar dimensions={quality.dimensions} compact /></section>;
}

export function AccuracyTrend({ rows = [], field = "accuracy" }) {
  const label = field === "score" ? "测验均分" : "测验正确率", unit = field === "score" ? "分" : "%";
  const left = 48, top = 16, plot = 153;
  const point = (row, index) => [left + index * 494 / Math.max(1, rows.length - 1), top + plot * (1 - row[field] / 100)];
  const segments = []; let current = [];
  rows.forEach((row, index) => { if (row[field] == null) { if (current.length) segments.push(current); current = []; } else current.push({ row, xy: point(row, index) }); });
  if (current.length) segments.push(current);
  return <figure className="report-trend"><svg viewBox="0 0 560 205" role="img" aria-label={`每日${label}折线图，范围0至100${unit}`}>
    {[0, 25, 50, 75, 100].map(value => <g key={value}><line x1={left} x2={542} y1={top + plot * (1 - value / 100)} y2={top + plot * (1 - value / 100)} /><text x={left - 10} y={top + plot * (1 - value / 100) + 4} textAnchor="end">{value}</text></g>)}
    {segments.map((segment, index) => <g key={index}><polyline points={segment.map(item => item.xy.join(",")).join(" ")} />{segment.map(({row,xy}) => <circle key={row.date} cx={xy[0]} cy={xy[1]} r="3"><title>{row.date}：{row[field]}{unit}</title></circle>)}</g>)}
    {rows.filter((_, index) => index % Math.max(1, Math.round((rows.length - 1) / 3)) === 0).map(row => { const index = rows.indexOf(row); return <text key={row.date} x={point(row,index)[0]} y={195} textAnchor={index === 0 ? "start" : index === rows.length - 1 ? "end" : "middle"}>{row.date.slice(5)}</text>; })}
  </svg></figure>;
}

export function WeeklyStudy({ rows = [] }) {
  const weeks = [];
  for (let i = 0; i < rows.length; i += 7) {
    const slice = rows.slice(i, i + 7), recorded = slice.filter(day => day.seconds != null);
    weeks.push({ start: slice[0].date.slice(5), end: slice.at(-1).date.slice(5), seconds: recorded.length ? recorded.reduce((sum,day) => sum + Number(day.seconds), 0) : null, observed: recorded.length, count: slice.length });
  }
  const maximum = Math.max(5, Math.ceil(Math.max(0, ...weeks.map(week => Number(week.seconds || 0) / 60)) / 5) * 5);
  const plot = 142, span = 480 / Math.max(1, weeks.length);
  return <figure className="report-weekly"><svg viewBox="0 0 550 210" role="img" aria-label="每七日学习时长柱状图，单位分钟">
    {[0, .5, 1].map(ratio => <g key={ratio}><line x1="48" x2="535" y1={24 + plot * ratio} y2={24 + plot * ratio} /><text x="38" y={28 + plot * ratio} textAnchor="end">{Number((maximum * (1 - ratio)).toFixed(1))}</text></g>)}
    {weeks.map((week,index) => { const x = 48 + span * index + span / 2, height = (week.seconds || 0) / 60 / maximum * plot; return <g key={week.start}>{week.seconds != null && <rect x={x - Math.min(27,span*.24)} y={24 + plot - height} width={Math.min(54,span*.48)} height={height} rx="2"><title>{week.start} 至 {week.end}：{minute(week.seconds)} 分钟，已采集 {week.observed}/{week.count} 天</title></rect>}<text x={x} y={Math.max(16, 18 + plot - height)} textAnchor="middle">{week.seconds == null ? "—" : minute(week.seconds)}</text><text x={x} y="188" textAnchor="middle"><tspan x={x}>{week.start.replace("-", "/")}</tspan><tspan x={x} dy="17">{week.end.replace("-", "/")}</tspan></text></g>; })}
  </svg></figure>;
}

export function StudyShare({ items = [] }) {
  const valid = items.filter(item => Number(item.seconds) > 0), total = valid.reduce((sum,item) => sum + Number(item.seconds), 0);
  const parts = valid.slice(0, 4);
  if (valid.length > 4) parts.push({ name: "其他方向", seconds: valid.slice(4).reduce((sum,item) => sum + Number(item.seconds), 0) });
  let offset = 0;
  return <figure className="report-study-share"><svg viewBox="0 0 200 200" role="img" aria-label={total ? `学习方向时长占比，${parts.map(item => `${item.name} ${(item.seconds / total * 100).toFixed(1)}%`).join("，")}` : "学习方向时长占比，暂无有效学习时长"}><circle className="report-share-track" cx="100" cy="100" r="76" />{parts.map((item,index) => { const share = item.seconds / total * 100, start = offset; offset += share; return <circle key={item.name} cx="100" cy="100" r="76" pathLength="100" fill="none" stroke={shades[index]} strokeWidth="10" strokeDasharray={`${share} ${100-share}`} strokeDashoffset={-start} transform="rotate(-90 100 100)"><title>{item.name}：{minute(item.seconds)} 分钟</title></circle>; })}<text x="100" y="97" textAnchor="middle">{minute(total)}</text><text x="100" y="121" textAnchor="middle" className="share-unit">分钟</text></svg><div>{parts.map((item,index) => <div key={item.name}><i style={{ background: shades[index] }} /><span className="share-name" title={item.name}>{item.name}</span><strong><span>{minute(item.seconds)} 分钟</span>{(item.seconds / total * 100).toFixed(1)}%</strong></div>)}{!total && <p>暂无数据</p>}</div></figure>;
}
