import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { courseGroupLabel } from "../utils/courseCategories";

const PAGE_SIZE = 8;
const indexOf = (courses, id) => courses.findIndex(course => String(course.courseId) === String(id));

export default function CurriculumCourseList({ courses, selectedId, onSelect }) {
  const [pageIndex, setPageIndex] = useState(() => Math.max(0, Math.floor(indexOf(courses, selectedId) / PAGE_SIZE)));
  const lastSelected = useRef(selectedId);
  const pageCount = Math.max(1, Math.ceil(courses.length / PAGE_SIZE));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const plannedCount = courses.filter(course => course.inPlan).length;

  useEffect(() => {
    const index = indexOf(courses, selectedId);
    // A selection made outside this list must still be visible. Refreshing
    // progress preserves the group the learner is currently browsing.
    if (index >= 0 && String(lastSelected.current) !== String(selectedId)) {
      lastSelected.current = selectedId;
      setPageIndex(Math.floor(index / PAGE_SIZE));
    } else setPageIndex(page => Math.min(page, pageCount - 1));
  }, [courses, selectedId, pageCount]);

  return <section className="curriculum-course-section" aria-label="关联课程选择">
    <header className="curriculum-course-heading">
      <h2>关联课程 <span>（{courses.length}）</span></h2>
      <div className="curriculum-course-kinds" aria-label="关联课程类型">
        {plannedCount > 0 && <span><i className="is-planned" />路径课程 {plannedCount}</span>}
        {courses.length > plannedCount && <span><i />知识关联 {courses.length - plannedCount}</span>}
      </div>
      {pageCount > 1 && <div className="curriculum-course-pages" aria-label="关联课程分组">
        <button type="button" aria-label="上一组课程" disabled={currentPage === 0} onClick={() => setPageIndex(currentPage - 1)}><ChevronLeft size={14} /></button>
        <span aria-live="polite">{currentPage + 1}/{pageCount}</span>
        <button type="button" aria-label="下一组课程" disabled={currentPage + 1 === pageCount} onClick={() => setPageIndex(currentPage + 1)}><ChevronRight size={14} /></button>
      </div>}
    </header>
    <div className="curriculum-courses" aria-label="路径关联课程">
      {courses.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(course => {
        const progress = Math.round(Math.max(0, Math.min(100, Number(course.progressPercent) || 0)));
        const kind = course.inPlan ? "路径课程" : "知识关联课程";
        return <button key={course.courseId} type="button"
          className={`curriculum-course${String(course.courseId) === String(selectedId) ? " is-current" : ""}`}
          aria-pressed={String(course.courseId) === String(selectedId)}
          aria-label={`${course.title}，${kind}，学习进度 ${progress}%`}
          title={`${course.title} · ${courseGroupLabel(course)} · ${kind} · ${course.completedLessons}/${course.totalLessons} 课时完成`}
          onClick={() => onSelect(course.courseId)}>
          <i className={`curriculum-course-origin${course.inPlan ? " is-planned" : ""}`} aria-hidden="true" />
          <strong>{course.title}</strong>
          <span className="curriculum-course-meter" role="progressbar" aria-label={`${course.title}学习进度`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></span>
          <b className="curriculum-course-percent" aria-hidden="true">{progress}%</b>
        </button>;
      })}
    </div>
  </section>;
}
