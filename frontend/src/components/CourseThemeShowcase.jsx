import { useRef, useState } from "react";
import { ArrowRight, BookOpen, GitBranch, ListChecks } from "lucide-react";
import "../course-theme-showcase.css";

const FEATURES = [
  {
    id: "agents", label: "多智能体", hint: "找出薄弱点", icon: BookOpen,
    title: "从学习记录里找到该补的地方",
    description: "根据学习进度和答题情况，看看哪些知识点还不牢、下一步该复习哪一节。",
    stages: ["数据整理", "学情诊断", "学习规划", "报告核验"],
    action: "查看学习分析"
  },
  {
    id: "practice", label: "智能出题", hint: "练本节内容", icon: ListChecks,
    title: "用刚学过的内容，做一组练习",
    description: "选一节想复习的课，按本节讲义出题；也可以结合近期错题调整练习。",
    stages: ["选定课时", "读取讲义", "生成练习", "作答后看解析"],
    action: "选一门课开始练习"
  },
  {
    id: "graph", label: "知识图谱", hint: "看先学哪一节", icon: GitBranch,
    title: "想学一个知识点，先看看它需要哪些基础",
    description: "从知识点找到相关课时，按先修顺序补基础，不用在课程目录里来回翻找。",
    stages: ["选课程方向", "查看知识关联", "找到先修课时"],
    action: "打开智慧图谱"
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
    <header className="course-theme-intro">
      <h2 id="course-theme-title">知度学习工具</h2>
      <p>不知道先复习什么？先看学习分析，再练一节。</p>
    </header>
    <div className="course-theme-tabs" role="tablist" aria-label="知度课堂特色功能" ref={tabs}>
      {FEATURES.map((item, index) => {
        const Icon = item.icon;
        return <button key={item.id} id={`theme-tab-${item.id}`} type="button" role="tab" aria-controls="course-theme-panel" aria-labelledby={`theme-label-${item.id}`} aria-describedby={`theme-hint-${item.id}`} aria-selected={selected === item.id} tabIndex={selected === item.id ? 0 : -1} onClick={() => setSelected(item.id)} onKeyDown={event => selectWithKeyboard(event, index)}>
          <Icon size={18} aria-hidden="true" />
          <span><strong id={`theme-label-${item.id}`}>{item.label}</strong><small id={`theme-hint-${item.id}`}>{item.hint}</small></span>
        </button>;
      })}
    </div>
    <div id="course-theme-panel" role="tabpanel" aria-labelledby={`theme-tab-${selected}`} tabIndex={0}>
      <div className="course-theme-detail">
        <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
        <button className="course-theme-action" type="button" onClick={openFeature}>{feature.action}<ArrowRight size={16} aria-hidden="true" /></button>
      </div>
      <details className="course-theme-explain" key={selected}>
        <summary>查看工作流程</summary>
        <ol className="course-theme-flow" aria-label={`${feature.label}工作流程`}>
          {feature.stages.map(stage => <li key={stage}>{stage}</li>)}
        </ol>
      </details>
    </div>
  </section>;
}
