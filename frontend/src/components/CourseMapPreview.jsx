import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, GitBranch, PlayCircle } from "lucide-react";
import request from "../utils/request";
import CourseCover from "./CourseCover";
import CourseCardPreview from "./CourseCardPreview";

export default function CourseMapPreview({ course, loading, setPage }) {
  const courseId = course?.id;
  const [map, setMap] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    if (!courseId) return;
    const controller = new AbortController();
    request(`/learning/knowledge-map?courseId=${courseId}`, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setMap(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [courseId, retry]);

  const linkedCourse = map?.courses?.find(item => String(item.courseId) === String(courseId));
  const lessons = linkedCourse?.lessons || [];
  const topics = (map?.topics || []).filter(topic => lessons.some(lesson => lesson.topicIds?.includes(topic.id)));
  const featuredTopics = topics.slice(0, 3);
  const selected = featuredTopics.find(topic => topic.id === selectedId) || featuredTopics[0];
  const related = selected ? lessons.filter(lesson => lesson.topicIds?.includes(selected.id)) : [];
  const linkedLesson = related.find(lesson => !lesson.completed) || related[0];
  const openMap = () => setPage("graph", {
    view: "path",
    ...(courseId ? { courseId } : {}),
    ...(selected ? { topicId: selected.id } : {}),
    ...(linkedLesson ? { lessonId: linkedLesson.lessonId } : {})
  });
  const openCourse = () => setPage("course", { courseId });
  const hasVideo = course?.type === "video" && (course.previewLessonId || course.fileUrl);

  return <section className="home-course-map" aria-labelledby="home-course-map-title" aria-busy={loading || Boolean(course && !map && !failed)}>
    <header className="home-course-map-header">
      <h2 id="home-course-map-title"><GitBranch size={20} aria-hidden="true" />课程知识图谱</h2>
      <button type="button" className="home-map-open" onClick={openMap}>
        打开{course ? "课程图谱" : "我的学习路径"}<ArrowRight size={16} aria-hidden="true" />
      </button>
    </header>
    {course ? <div className="home-map-body">
      <div className="home-map-course">
        <button type="button" className="home-map-media course-cover-artwork" aria-label={`进入课程：${course.title}`} onClick={openCourse}>
          <CourseCover item={course} showBadge={false} />
          {hasVideo && <CourseCardPreview item={course} />}
        </button>
        <div className="home-map-course-text">
          <span>{course.directionName || course.subject || course.categoryName || "课程"}</span>
          <h3>{course.title}</h3>
        </div>
      </div>
      <div className="home-map-links">
        {featuredTopics.length ? <>
          <div className="home-map-topics" role="group" aria-label="课程关联知识点">
            {featuredTopics.map(topic => <button type="button" key={topic.id} onClick={() => setSelectedId(topic.id)} aria-pressed={selected?.id === topic.id}>{topic.title}</button>)}
          </div>
          <button type="button" className="home-map-lesson" onClick={() => setPage("learn", { courseId, lessonId: linkedLesson.lessonId })}>
            {linkedLesson.lessonType === "video" ? <PlayCircle size={18} aria-hidden="true" /> : <BookOpen size={18} aria-hidden="true" />}
            <span><small>关联课时</small><strong>{linkedLesson.title}</strong></span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </> : <div className="home-map-status" role={failed ? "alert" : "status"}>
          <p>{failed ? "暂时无法读取课程关联。" : map ? "这门课程还没有可展示的知识点。" : "正在读取课程关联…"}</p>
          {failed && <button type="button" onClick={() => { setFailed(false); setRetry(count => count + 1); }}>重新读取</button>}
        </div>}
      </div>
    </div> : <p className="home-map-status" role="status">{loading ? "正在加载课程…" : "找到课程后，这里会显示它的知识点和关联课时。"}</p>}
  </section>;
}
