import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import "../course-theme-showcase.css";

const FEATURES = [
  {
    id: "graph", label: "知识图谱", title: "把知识关联，变成学习路线",
    description: "从课程进入知识点，沿着前置基础与关联内容，找到学习顺序。",
    stages: ["课程方向", "知识关联", "前置基础", "学习路径"],
    action: "打开智慧图谱"
  },
  {
    id: "agents", label: "学情监测", title: "从学习记录，到一份有依据的报告",
    description: "结合平台学情或教师上传材料，分步骤分析薄弱点、规划学习，生成可下载的图文报告。",
    stages: ["数据整理", "学情诊断", "学习规划", "报告核验"],
    action: "查看学情监测"
  },
  {
    id: "practice", label: "个性化练习", title: "学过什么、问过什么，决定练什么",
    description: "选一节想复习的课，按本节讲义出题；也可以结合近期错题调整练习。",
    stages: ["已学内容", "错题与提问", "按学情出题", "递进反馈"],
    action: "选择课程练习"
  }
];

export default function CourseThemeShowcase({ onOpenGraph, onOpenMonitoring, onOpenCatalog }) {
  const [selected, setSelected] = useState("agents");
  const tabs = useRef(null);
  const feature = FEATURES.find(item => item.id === selected);
  const selectWithKeyboard = (event, index) => {
    const next = event.key === "ArrowRight" ? (index + 1) % FEATURES.length : event.key === "ArrowLeft" ? (index + FEATURES.length - 1) % FEATURES.length : event.key === "Home" ? 0 : event.key === "End" ? FEATURES.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    setSelected(FEATURES[next].id);
    tabs.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };
  const openFeature = () => {
    if (selected === "graph") onOpenGraph();
    else if (selected === "agents") onOpenMonitoring();
    else onOpenCatalog();
  };

  return <section className="course-theme" aria-labelledby="course-theme-title">
    <div className="course-theme-intro">
      <h2 id="course-theme-title">知识图谱 <span>×</span> 多智能体</h2>
      <p>连接课程与学情，<br className="course-theme-linebreak" />找到适合你的下一步。</p>
    </div>
    <div className="course-theme-workflow">
      <div className="course-theme-tabs" role="tablist" aria-label="项目特色" ref={tabs}>
        {FEATURES.map((item, index) => <button key={item.id} id={`theme-tab-${item.id}`} type="button" role="tab" aria-controls="course-theme-panel" aria-selected={selected === item.id} tabIndex={selected === item.id ? 0 : -1} onClick={() => setSelected(item.id)} onKeyDown={event => selectWithKeyboard(event, index)}>{item.label}</button>)}
      </div>
      <div id="course-theme-panel" role="tabpanel" aria-labelledby={`theme-tab-${selected}`} tabIndex={0}>
        <ol className="course-theme-flow" aria-label={`${feature.label}流程示意`}>
          {feature.stages.map((stage, index) => <li key={stage}>
            <span className="course-theme-step">0{index + 1}</span>
            <strong>{stage}</strong>
            {index < feature.stages.length - 1 && <span className="course-theme-connector" aria-hidden="true"><ArrowRight size={14} /></span>}
          </li>)}
        </ol>
        <div className="course-theme-detail">
          <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
          <button className="course-theme-action" type="button" onClick={openFeature}>{feature.action}<ArrowRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  </section>;
}
