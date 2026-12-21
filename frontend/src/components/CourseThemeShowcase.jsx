import { useEffect, useReducer, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import "../course-theme-showcase.css";

const FEATURES = [
  {
    id: "graph", label: "专业知识图谱", image: "/images/platform-graph.png",
    description: "从专业方向出发，找到知识点、先修关系和对应课程。",
    action: "浏览专业知识图谱", button: "浏览图谱"
  },
  {
    id: "planning", label: "学习路径规划师", image: "/images/platform-planner.png",
    description: "选择经典路线，或根据学习目标和已有基础定制学习路径。",
    action: "开始规划学习路径", button: "开始规划"
  },
  {
    id: "report", label: "完整学情报告", image: "/images/platform-report.png",
    description: "对照学习时长、课程进度和测验成绩，找到需要巩固的知识点。",
    action: "查看完整学情报告", button: "查看报告"
  }
];
const ROTATION_MS = 3000;
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const wrap = index => (index + FEATURES.length) % FEATURES.length;

export default function CourseThemeShowcase({ onOpenGraph, onOpenPlanning, onOpenReport }) {
  const actions = { graph: onOpenGraph, planning: onOpenPlanning, report: onOpenReport };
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
          {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
        </button>
      </div>
      <button type="button" className="course-theme-prev" aria-label="上一项功能" onClick={() => setIndex(wrap(index - 1))}>
        <ChevronLeft size={21} />
      </button>
      <button type="button" className="course-theme-next" aria-label="下一项功能" onClick={() => setIndex(wrap(index + 1))}>
        <ChevronRight size={21} />
      </button>
      <div className="course-theme-slides" data-direction={direction} aria-live={rotating ? "off" : "polite"}>
        {FEATURES.map((item, i) => (
          <div
            key={item.id} className={`course-theme-slide theme-${item.id}`} role="tabpanel"
            id={`feature-panel-${item.id}`} aria-labelledby={`feature-tab-${item.id}`}
            aria-hidden={i !== index} data-leaving={i === previous ? "" : undefined}
          >
            <button
              type="button" className="course-theme-link" tabIndex={index === i ? 0 : -1}
              aria-label={item.action} aria-describedby={`feature-description-${item.id}`} onClick={actions[item.id]}
            >
              <span className="course-theme-title">{item.label}</span>
              <span id={`feature-description-${item.id}`} className="course-theme-description">{item.description}</span>
              <span className="course-theme-action">{item.button}<ArrowRight size={16} aria-hidden="true" /></span>
              <img src={item.image} alt={item.label + "页面示例"} draggable="false" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
