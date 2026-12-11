import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookOpen, ClipboardCheck, GitBranch, ListChecks, List, X } from "lucide-react";
import "../course-section-nav.css";

const SECTIONS = [
  { id: "lesson-knowledge-map", label: "知识图谱", icon: GitBranch },
  { id: "lesson-content", label: "课时内容", icon: BookOpen },
  { id: "course-assessment", label: "课程测试", icon: ClipboardCheck },
  { id: "lesson-practice", label: "智能出题", icon: ListChecks }
];

function scrollToSection(target, behavior) {
  const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 88;
  window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset), behavior });
}

export default function CourseSectionNav({ scopeKey, onExpand }) {
  const [active, setActive] = useState(SECTIONS[0].id);
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const toggle = useRef(null);
  const initialTarget = useRef(null);

  useEffect(() => {
    setOpen(false);
    let frame, initialFrame;
    const update = () => {
      frame = undefined;
      const targets = SECTIONS.map(section => ({ ...section, element: document.getElementById(section.id) })).filter(section => section.element);
      if (!targets.length) return;
      const practice = targets.find(section => section.element.classList.contains("practice-launcher") && section.element.querySelector("dialog[open]"));
      if (practice) { setActive(practice.id); return; }
      const offset = (parseFloat(getComputedStyle(targets[0].element).scrollMarginTop) || 88) + (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
      let current = targets[0].id;
      for (const section of targets) if (section.element.getBoundingClientRect().top <= offset + 24) current = section.id;
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = targets.at(-1).id;
      setActive(current);
    };
    const schedule = () => { if (frame === undefined) frame = window.requestAnimationFrame(update); };
    const fragment = window.location.hash.slice(1);
    initialTarget.current = SECTIONS.some(section => section.id === fragment) ? fragment : null;
    const restoreTarget = () => {
      const target = initialTarget.current && document.getElementById(initialTarget.current);
      if (target) scrollToSection(target, "instant");
    };
    const layoutChanged = () => { restoreTarget(); schedule(); };
    const userIntent = () => { initialTarget.current = null; };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", layoutChanged);
    document.addEventListener("pointerdown", userIntent, true);
    document.addEventListener("keydown", userIntent, true);
    document.addEventListener("wheel", userIntent, { passive: true, capture: true });
    const observer = window.ResizeObserver ? new ResizeObserver(layoutChanged) : null;
    for (const section of SECTIONS) {
      const element = document.getElementById(section.id);
      if (element) observer?.observe(element);
    }
    initialFrame = window.requestAnimationFrame(layoutChanged);
    schedule();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", layoutChanged);
      document.removeEventListener("pointerdown", userIntent, true);
      document.removeEventListener("keydown", userIntent, true);
      document.removeEventListener("wheel", userIntent, true);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      if (initialFrame !== undefined) window.cancelAnimationFrame(initialFrame);
      observer?.disconnect();
    };
  }, [scopeKey]);

  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus({ preventScroll: true }); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const jump = (event, id) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    initialTarget.current = null;
    const practiceTrigger = target.classList.contains("practice-launcher") ? target.querySelector("[data-practice-open]") : null;
    if (practiceTrigger) {
      practiceTrigger.click();
      setActive(id);
      setOpen(false);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollToSection(target, reduced ? "instant" : "smooth");
    target.focus({ preventScroll: true });
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${id}`);
    setActive(id === "course-learning-start" ? SECTIONS[0].id : id);
    setOpen(false);
  };

  const toggleMenu = () => {
    if (!open) onExpand?.();
    setOpen(!open);
  };

  return <nav ref={root} className={`learn-section-nav${open ? " is-open" : ""}`} aria-label="学习页快捷导航">
    <button ref={toggle} className="learn-section-toggle" type="button" aria-expanded={open} aria-controls="learn-section-menu" onClick={toggleMenu}>
      {open ? <X size={17} /> : <List size={17} />}页面导航
    </button>
    <div className="learn-section-menu" id="learn-section-menu">
      <span className="learn-section-caption">本页导航</span>
      <div className="learn-section-links">
        {SECTIONS.map(({ id, label, icon: Icon }) => <a key={id} className="learn-section-link" href={`#${id}`} aria-current={active === id ? "location" : undefined} onClick={event => jump(event, id)}><Icon size={18} aria-hidden="true" /><span>{label}</span></a>)}
      </div>
      <a className="learn-section-top" href="#course-learning-start" onClick={event => jump(event, "course-learning-start")}><ArrowUp size={17} aria-hidden="true" /><span>返回顶部</span></a>
    </div>
  </nav>;
}
