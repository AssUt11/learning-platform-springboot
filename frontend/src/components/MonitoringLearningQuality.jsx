import { ChevronDown } from "lucide-react";

const axes = [
  ["assessmentScore", "测验得分", "分"], ["questionAccuracy", "答题正确率", "%"],
  ["topicAttainment", "知识点达标率", "%"], ["answerCompletion", "作答完整度", "%"],
  ["scoreStability", "测验稳定度", "分"], ["learningActivity", "学习活跃率", "%"]
];
const numeric = value => typeof value === "number" && Number.isFinite(value);
const number = value => numeric(value) ? new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(value) : "—";

export function reportQuality(report) {
  const saved = report.learningQuality;
  const dimensions = axes.map(([key, label, unit]) => {
    const item = saved?.dimensions?.find(item => item.key === key);
    const legacyScore = key === "assessmentScore" && numeric(report.metrics?.averageScore) ? report.metrics.averageScore : null;
    return { key, label, unit, ...item, value: numeric(item?.value) ? item.value : !saved ? legacyScore : null,
      evidence: item?.evidence || "历史报告未保存完整明细，新建分析后生成，不以课程进度或部分错题估算。" };
  });
  return { ...saved, legacy: saved?.legacy ?? !saved, dimensions };
}

export function AnalysisText({ text }) {
  return String(text || "").split(/\n+/).map(paragraph => paragraph.trim()).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>);
}

export function QualityRadar({ dimensions, compact = false }) {
  const centerX = 220, centerY = 166, radius = 102;
  const point = (index, scale = 1) => {
    const angle = -Math.PI / 2 + index * Math.PI / 3;
    return [centerX + Math.cos(angle) * radius * scale, centerY + Math.sin(angle) * radius * scale];
  };
  const available = dimensions.filter(item => numeric(item.value));
  const complete = available.length === 6;
  const coordinate = index => point(index, Math.max(0, Math.min(100, dimensions[index].value)) / 100);
  return <figure className={`monitoring-quality-radar${compact ? " is-compact" : ""}`}>
    <svg viewBox="0 0 440 340" role="img" aria-label={`六维学习表现雷达图，${dimensions.map(item => `${item.label}：${numeric(item.value) ? number(item.value) + item.unit : "数据不足"}`).join("；")}`}>
      {[.2, .4, .6, .8, 1].map(scale => <g key={scale}><polygon points={dimensions.map((_, index) => point(index, scale).join(",")).join(" ")} className="quality-radar-grid" /><text x={centerX + 5} y={centerY - radius * scale + 4} className="quality-radar-tick">{Math.round(scale * 100)}</text></g>)}
      {dimensions.map((_, index) => { const [x, y] = point(index); return <line key={index} x1={centerX} y1={centerY} x2={x} y2={y} className="quality-radar-axis" />; })}
      {complete && <polygon data-quality-shape="complete" points={dimensions.map((_, index) => coordinate(index).join(",")).join(" ")} className="quality-radar-area" />}
      {!complete && dimensions.map((item, index) => {
        const next = (index + 1) % 6;
        if (!numeric(item.value) || !numeric(dimensions[next].value)) return null;
        const [x1, y1] = coordinate(index), [x2, y2] = coordinate(next);
        return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} className="quality-radar-value" />;
      })}
      {dimensions.map((item, index) => {
        const [labelX, labelY] = point(index, 1.35), [x, y] = numeric(item.value) ? coordinate(index) : [0, 0];
        const anchor = index === 0 || index === 3 ? "middle" : index < 3 ? "start" : "end";
        return <g key={item.key}>{numeric(item.value) && <circle cx={x} cy={y} r="3.5" className="quality-radar-dot"><title>{item.label}：{number(item.value)}{item.unit}{compact ? "" : `。${item.evidence}`}</title></circle>}<text x={labelX} y={labelY - 5} textAnchor={anchor} className="quality-radar-label">{item.label}</text><text x={labelX} y={labelY + 14} textAnchor={anchor} className={numeric(item.value) ? "quality-radar-score" : "quality-radar-missing"}>{numeric(item.value) ? `${number(item.value)}${item.unit}` : compact ? "—" : "数据不足"}</text></g>;
      })}
    </svg>
    {!compact && <figcaption>各轴范围 0–100，已获得 {available.length}/6 项指标。缺少依据的维度留空，不计算综合总分。</figcaption>}
  </figure>;
}

export default function MonitoringLearningQuality({ report }) {
  const quality = reportQuality(report), metrics = report.metrics || {};
  const questionCount = quality.questionCount, correctCount = quality.correctCount;
  const items = [
    { label: "测验平均分", value: number(metrics.averageScore), detail: numeric(metrics.assessmentCount) ? `${number(metrics.assessmentCount)} 次测验` : "次数未保存" },
    { label: "逐题作答表现", value: numeric(questionCount) && questionCount > 0 && numeric(correctCount) ? `${number(correctCount)}/${number(questionCount)}` : "—", detail: "答对题数 / 有效题数" },
    { label: "达到 80 分的测验", value: numeric(quality.passedAssessmentCount) && numeric(quality.assessmentCount) && quality.assessmentCount > 0 ? `${number(quality.passedAssessmentCount)}/${number(quality.assessmentCount)}` : "—", detail: "仅统计已提交的有效成绩" }
  ];
  return <section className="monitoring-quality-section" aria-label="学习质量与答题表现">
    <header><h3>学习表现六维分析</h3><span>依据本次学习与作答记录</span></header>
    <div className="monitoring-quality-layout">
      <QualityRadar dimensions={quality.dimensions} />
      <div className="monitoring-quality-diagnosis"><dl className="monitoring-quality-facts">{items.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd><span>{item.detail}</span></div>)}</dl><section aria-label="学习诊断"><h3>学习诊断</h3>{report.diagnosis ? <AnalysisText text={report.diagnosis} /> : <p className="monitoring-empty-inline">暂无可核对的诊断内容。</p>}</section></div>
    </div>
    {quality.legacy && <p className="monitoring-quality-legacy">历史报告未保留全部逐题明细，缺失维度显示“数据不足”。新建分析后可按真实记录计算。</p>}
    <details className="monitoring-quality-evidence"><summary>查看六维计算依据<ChevronDown size={14} aria-hidden="true" /></summary><table><thead><tr><th>指标</th><th>结果</th><th>记录与计算口径</th></tr></thead><tbody>{quality.dimensions.map(item => <tr key={item.key}><th scope="row">{item.label}</th><td>{numeric(item.value) ? `${number(item.value)}${item.unit}` : "数据不足"}</td><td>{item.evidence}{item.formula && <span>{item.formula}</span>}</td></tr>)}</tbody></table></details>
  </section>;
}
