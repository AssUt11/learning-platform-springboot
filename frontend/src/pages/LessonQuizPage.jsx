import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getCourseDetail } from "../api/course";
import PracticePanel from "../components/PracticePanel";
import "../course-assessment.css";

export default function LessonQuizPage({ courseId, lessonId, setPage }) {
  const [course, setCourse] = useState(null), [error, setError] = useState(""), [tab, setTab] = useState("lesson"), [reload, setReload] = useState(0);
  useEffect(() => { let active = true; setError(""); setCourse(null); getCourseDetail(courseId).then(data => { if (active) setCourse(data); }).catch(cause => { if (active) setError(cause.message); }); return () => { active = false; }; }, [courseId, reload]);
  const lesson = course?.outline?.chapters?.flatMap(chapter => chapter.lessons || []).find(item => Number(item.id) === Number(lessonId));
  const back = () => setPage("learn", { courseId, lessonId });
  return <main className="content lesson-quiz-page"><header className="student-page-heading"><div><button className="quiz-return" onClick={back}><ArrowLeft size={16} />返回原课时</button><h1>章节测验</h1><p>{course?.title}{lesson ? ` · ${lesson.title}` : ""}</p></div><button onClick={() => setPage("report")}>查看学情分析<ArrowRight size={16} /></button></header>
    {error ? <div className="inline-error-state" role="alert">{error}<button onClick={() => setReload(v => v + 1)}>重新加载</button></div> : !course ? <p role="status">正在读取测验对应的课程与章节…</p> : !lesson ? <div role="alert">该课时不存在或暂不可用。<button onClick={() => setPage("course", { courseId })}>返回课程</button></div> : <><div className="quiz-mode-tabs" role="group" aria-label="测验范围"><button aria-pressed={tab === "lesson"} onClick={() => setTab("lesson")}>本节测验</button><button aria-pressed={tab === "course"} onClick={() => setTab("course")}>课程测试 · 基础到进阶</button></div><PracticePanel key={`${courseId}-${lessonId}-${tab}`} courseId={courseId} lessonId={lessonId} courseAssessment={tab === "course"} setPage={setPage} returnToLesson={back} /><footer className="quiz-page-footer"><button onClick={back}><ArrowLeft size={16} />返回原课时继续学习</button><button onClick={() => setPage("learning")}>查看更新后的学习路径<ArrowRight size={16} /></button></footer></>}
  </main>;
}
