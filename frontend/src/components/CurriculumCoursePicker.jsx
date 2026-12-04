import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Search, X } from "lucide-react";

const categoryOf = course => course.categoryName || "其他课程";
const courseContext = course => [...new Set([course.categoryName, course.directionName].filter(Boolean))].join(" · ");

export default function CurriculumCoursePicker({ courses, preferred, preferredLabel, current, onSelect }) {
  const dialog = useRef(null);
  const results = useRef(null);
  const id = useId();
  const [showCatalog, setShowCatalog] = useState(false);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");

  const browsingCatalog = showCatalog || !preferred.length;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map();
  for (const course of courses) {
    const name = categoryOf(course);
    groups.set(name, (groups.get(name) || 0) + 1);
  }
  const showCategories = browsingCatalog && !category && !terms.length && courses.some(course => course.categoryName);
  const matching = (browsingCatalog ? courses : preferred).filter(course => {
    const text = `${course.title} ${courseContext(course)}`.toLowerCase();
    return (!category || categoryOf(course) === category) && terms.every(term => text.includes(term));
  });

  useEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [browsingCatalog, category, query]);

  const open = () => {
    setShowCatalog(false);
    setCategory("");
    setQuery("");
    results.current.scrollTop = 0;
    dialog.current.showModal();
  };
  const close = () => dialog.current.close();
  const changeScope = all => {
    setShowCatalog(all);
    setCategory("");
  };
  const choose = course => {
    close();
    if (String(course.courseId) !== String(current?.courseId)) onSelect(course.courseId);
  };

  return <div className="curriculum-course-picker">
    <button
      type="button"
      className="curriculum-picker-trigger"
      aria-haspopup="dialog"
      aria-controls={`${id}-dialog`}
      disabled={!courses.length}
      onClick={open}
    >
      <span>
        {current && <small>当前课程</small>}
        <strong>{current?.title || (courses.length ? "选择课程" : "暂无可选课程")}</strong>
      </span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    <dialog
      ref={dialog}
      id={`${id}-dialog`}
      className="curriculum-picker-dialog"
      aria-labelledby={`${id}-title`}
      onClick={event => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        close();
      }}
    >
      <div className="curriculum-picker-heading">
        <h2 id={`${id}-title`}>选择课程</h2>
        <button type="button" aria-label="关闭课程选择" onClick={close}><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="curriculum-picker-controls">
        {preferred.length > 0 && preferred.length < courses.length && <div className="curriculum-picker-scopes" role="group" aria-label="课程范围">
          <button type="button" aria-pressed={!browsingCatalog} onClick={() => changeScope(false)}>{preferredLabel}</button>
          <button type="button" aria-pressed={browsingCatalog} onClick={() => changeScope(true)}>全部课程</button>
        </div>}
        <label className="curriculum-picker-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label="搜索课程或方向" placeholder="搜索课程或方向" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {category && <button type="button" className="curriculum-picker-category-back" onClick={() => { setCategory(""); setQuery(""); }}>
          <ArrowLeft size={14} aria-hidden="true" />全部分类<span>{category}</span>
        </button>}
      </div>
      <div className="curriculum-picker-results" ref={results}>
        {showCategories ? (
          <ul aria-label="课程分类">
            {[...groups].map(([name, count]) => <li key={name}>
              <button type="button" className="curriculum-picker-option" onClick={() => setCategory(name)}>
                <strong>{name}</strong>
                <small>{count} 门</small>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </li>)}
          </ul>
        ) : matching.length ? (
          <ul aria-label="可选课程">
            {matching.map(course => {
              const selected = String(course.courseId) === String(current?.courseId);
              const context = courseContext(course);
              return <li key={course.courseId}>
                <button type="button" className="curriculum-picker-option" aria-current={selected || undefined} onClick={() => choose(course)}>
                  <span><strong>{course.title}</strong>{context && <small>{context}</small>}</span>
                  {selected && <Check size={16} aria-hidden="true" />}
                </button>
              </li>;
            })}
          </ul>
        ) : (
          <div className="curriculum-picker-empty">
            <p role="status">没有符合条件的课程</p>
            {!browsingCatalog && preferred.length < courses.length && <button type="button" onClick={() => changeScope(true)}>搜索全部课程</button>}
          </div>
        )}
      </div>
    </dialog>
  </div>;
}
