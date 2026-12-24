import { useEffect, useReducer, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Pause, Play, Route, Sparkles } from "lucide-react";
import ZhixiaoduIcon from "./ZhixiaoduIcon";
import "../course-theme-showcase.css";

function GraphPreviewVisual() {
  return (
    <div className="showcase-visual showcase-visual-graph" aria-hidden="true">
      <svg viewBox="0 0 420 186" focusable="false">
        <defs>
          <linearGradient id="sgCenter" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <g className="sg-edges">
          <line x1="210" y1="93" x2="86" y2="48" />
          <line x1="210" y1="93" x2="334" y2="48" />
          <line x1="210" y1="93" x2="64" y2="122" />
          <line x1="210" y1="93" x2="356" y2="122" />
          <line x1="210" y1="93" x2="146" y2="152" />
          <line x1="210" y1="93" x2="278" y2="152" />
        </g>
        <g className="sg-nodes">
          <rect x="42" y="29" width="88" height="34" rx="17" />
          <text x="86" y="51">Java 进阶</text>
          <rect x="290" y="29" width="88" height="34" rx="17" />
          <text x="334" y="51">Python</text>
          <rect x="18" y="104" width="92" height="34" rx="17" />
          <text x="64" y="126">软件测试</text>
          <rect x="310" y="104" width="92" height="34" rx="17" />
          <text x="356" y="126">C# / .NET</text>
          <rect x="102" y="135" width="88" height="34" rx="17" />
          <text x="146" y="157">数据库</text>
          <rect x="234" y="135" width="88" height="34" rx="17" />
          <text x="278" y="157">前端开发</text>
        </g>
        <circle cx="210" cy="93" r="52" fill="url(#sgCenter)" className="sg-center" />
        <text x="210" y="89" className="sg-center-title">软件工程</text>
        <text x="210" y="109" className="sg-center-sub">6 方向 · 100+ 节点</text>
      </svg>
    </div>
  );
}

function PlannerPreviewVisual() {
  return (
    <div className="showcase-visual showcase-visual-planner" aria-hidden="true">
      <div className="sp-card">
        <span className="sp-icon sp-icon-teal"><BookOpen size={16} /></span>
        <div>
          <strong>经典路线</strong>
          <small>基础 → 进阶 → 综合实践</small>
        </div>
        <span className="sp-pill">即刻采用</span>
      </div>
      <div className="sp-card sp-card-accent">
        <span className="sp-icon sp-icon-blue"><Route size={16} /></span>
        <div>
          <strong>定制学习路径</strong>
          <small>按目标、基础与每日时长生成</small>
        </div>
        <span className="sp-pill sp-pill-accent">AI 推荐</span>
      </div>
    </div>
  );
}

function ReportPreviewVisual() {
  return (
    <div className="showcase-visual showcase-visual-report" aria-hidden="true">
      <div className="sr-card">
        <div className="sr-head">
          <strong>学习活跃趋势</strong>
          <span>示例 · 近 14 天</span>
        </div>
        <svg viewBox="0 0 360 96" focusable="false">
          <defs>
            <linearGradient id="srArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M10 22H350M10 52H350M10 82H350" className="sr-grid" />
          <path d="M10 74L48 62L86 68L124 44L162 49L200 32L238 38L276 22L314 28L350 14V82H10Z" fill="url(#srArea)" />
          <path d="M10 74L48 62L86 68L124 44L162 49L200 32L238 38L276 22L314 28L350 14" className="sr-line" />
          <circle cx="350" cy="14" r="4.5" className="sr-dot" />
        </svg>
        <div className="sr-stats">
          <span><b>88%</b> 正确率</span>
          <span><b>6.4h</b> 本周时长</span>
          <span><b>+18%</b> 较上周</span>
        </div>
      </div>
    </div>
  );
}

function ChatPreviewVisual() {
  return (
    <div className="showcase-visual showcase-visual-chat" aria-hidden="true">
      <span className="showcase-question">用一个例子解释数据库索引</span>
      <span className="showcase-answer">
        <ZhixiaoduIcon size={22} className="zhixiaodu-icon" />
        按学号查成绩时，索引就像书的目录，能帮你快速找到对应记录，不用逐行查找。
      </span>
    </div>
  );
}

const FEATURES = [
  {
    id: "graph", label: "专业知识图谱", eyebrow: "知识体系",
    Visual: GraphPreviewVisual,
    description: "从专业方向出发，一目了然理清知识点、先修关系与对应课程。",
    action: "浏览专业知识图谱", button: "浏览图谱"
  },
  {
    id: "planning", label: "学习路径规划师", eyebrow: "智能规划",
    Visual: PlannerPreviewVisual,
    description: "采用成熟经典路线，或结合目标与基础量身定制专属学习路径。",
    action: "开始规划学习路径", button: "开始规划"
  },
  {
    id: "report", label: "完整学情报告", eyebrow: "数据洞察",
    Visual: ReportPreviewVisual,
    description: "对照学习时长、课程进度和测验表现，精准定位待巩固知识点。",
    action: "查看完整学情报告", button: "查看报告"
  },
  {
    id: "chat", label: "知小度", eyebrow: "AI 学习助手",
    Visual: ChatPreviewVisual,
    description: "遇到难懂的知识点？让知小度举个例子，再接着追问。",
    action: "与知小度开始对话", button: "开始对话"
  }
];
const ROTATION_MS = 4500;
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const wrap = index => (index + FEATURES.length) % FEATURES.length;

export default function CourseThemeShowcase({ onOpenGraph, onOpenPlanning, onOpenReport, onOpenChat }) {
  const actions = { graph: onOpenGraph, planning: onOpenPlanning, report: onOpenReport, chat: onOpenChat };
  const [{ index, previous }, setIndex] = useReducer(
    (state, next) => next === state.index ? state : { index: next, previous: state.index },
    { index: 0, previous: null }
  );
  const direction = previous === null ? undefined : index === wrap(previous + 1) ? "forward" : "backward";
  const [paused, setPaused] = useState(() => window.matchMedia(MOTION_QUERY).matches);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const tabs = useRef(null);
  const rotating = !paused && !hovered && !keyboardFocus;

  useEffect(() => {
    const preference = window.matchMedia(MOTION_QUERY);
    const onChange = event => setPaused(event.matches);
    preference.addEventListener("change", onChange);
    return () => preference.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!rotating) return;
    let timer;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => setIndex(wrap(index + 1)), ROTATION_MS);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [rotating, index]);

  const navigateTabs = event => {
    const positions = { ArrowRight: wrap(index + 1), ArrowLeft: wrap(index - 1), Home: 0, End: FEATURES.length - 1 };
    const next = positions[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setIndex(next);
    tabs.current.children[next].focus();
  };

  return (
    <section
      className="course-theme" aria-label="平台功能轮播" aria-roledescription="轮播"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={event => setKeyboardFocus(event.target.matches(":focus-visible"))}
      onBlur={() => setKeyboardFocus(false)}
      onKeyDown={() => setKeyboardFocus(true)}
    >
      <div className="course-theme-controls">
        <div role="tablist" aria-label="平台功能" ref={tabs} onKeyDown={navigateTabs}>
          {FEATURES.map((item, i) => (
            <button
              key={item.id} type="button" role="tab" id={`feature-tab-${item.id}`}
              aria-controls={`feature-panel-${item.id}`} aria-selected={index === i}
              aria-label={item.label} title={item.label} tabIndex={index === i ? 0 : -1}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <button
          type="button" className="course-theme-play" aria-label={paused ? "播放轮播" : "暂停轮播"}
          onClick={() => { setPaused(!paused); setKeyboardFocus(false); }}
        >
          {paused ? <Play size={12} fill="currentColor" /> : <Pause size={12} fill="currentColor" />}
        </button>
      </div>
      <button type="button" className="course-theme-prev" aria-label="上一项功能" onClick={() => setIndex(wrap(index - 1))}>
        <ChevronLeft size={18} />
      </button>
      <button type="button" className="course-theme-next" aria-label="下一项功能" onClick={() => setIndex(wrap(index + 1))}>
        <ChevronRight size={18} />
      </button>
      <div className="course-theme-slides" data-direction={direction} aria-live={rotating ? "off" : "polite"}>
        {FEATURES.map((item, i) => {
          const Preview = item.Visual;
          return (
            <div
              key={item.id} className={`course-theme-slide theme-${item.id}`} role="tabpanel"
              id={`feature-panel-${item.id}`} aria-labelledby={`feature-tab-${item.id}`}
              aria-hidden={i !== index} data-leaving={i === previous ? "" : undefined}
            >
              <button
                type="button" className="course-theme-link" tabIndex={index === i ? 0 : -1}
                aria-label={item.action} aria-describedby={`feature-description-${item.id}`} onClick={actions[item.id]}
              >
                <div className="course-theme-copy">
                  <span className="course-theme-eyebrow"><Sparkles size={12} aria-hidden="true" />{item.eyebrow}</span>
                  <span className="course-theme-title">{item.label}</span>
                  <span id={`feature-description-${item.id}`} className="course-theme-description">{item.description}</span>
                  <span className="course-theme-action">{item.button}<ArrowRight size={15} aria-hidden="true" /></span>
                </div>
                <Preview />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
