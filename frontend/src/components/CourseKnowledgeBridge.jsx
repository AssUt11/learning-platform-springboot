import { useEffect, useState } from "react";
import { ArrowRight, GitBranch } from "lucide-react";
import request from "../utils/request";
import CurriculumPathWorkspace from "./CurriculumPathWorkspace";

export default function CourseKnowledgeBridge({ courseId, lessonId, setPage, refreshKey, expanded = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!courseId) return;
    const controller = new AbortController();
    setError("");
    setData(null);
    request(`/learning/knowledge-map?courseId=${courseId}`, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result || {});
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message || "知识关联暂时无法读取"); });
    return () => controller.abort();
  }, [courseId, refreshKey, retry]);
  const open = topicId => setPage("graph", { view: "path", courseId, ...(lessonId ? { lessonId } : {}), ...(topicId ? { topicId } : {}) });
  const course = data?.courses?.find(item => Number(item.courseId) === Number(courseId));
  if (expanded) return <section className="course-knowledge-embedded" aria-label="本课程知识图谱">
    <header>
      <div>
        <h2>本课程知识图谱</h2>
        <p>点选知识点，查看先修关系并进入对应课时。</p>
      </div>
      <div className="course-knowledge-actions">
        {course?.directionName && <button type="button" onClick={() => setPage("graph", { view: "catalog", mode: "knowledge", subject: course.directionName, courseId })}><GitBranch size={15} aria-hidden="true" />Neo4j 知识图谱</button>}
        <button type="button" onClick={() => open()}>在我的路径中查看<ArrowRight size={15} aria-hidden="true" /></button>
      </div>
    </header>
    {data?.version === 1 ? <CurriculumPathWorkspace data={data} selection={{ courseId, lessonId }} setPage={setPage} compact /> : <p role={error ? "alert" : "status"}>
      {error || (data ? "本课程暂无知识图谱数据。" : "正在连接本课程知识…")}
      {error && <button type="button" onClick={() => setRetry(value => value + 1)}>重试</button>}
    </p>}
  </section>;
  const lesson = course?.lessons?.find(item => Number(item.lessonId) === Number(lessonId));
  const topics = data?.topics?.filter(topic => (lesson?.topicIds || []).includes(topic.id)) || [];
  if (!lessonId) return null;
  return <section className="lesson-knowledge-bridge" id="lesson-knowledge-map" tabIndex={-1} aria-label="本节知识关联">
    <div><GitBranch size={18} aria-hidden="true" /><strong>本节知识图谱</strong><button onClick={() => open()}>在图谱中查看<ArrowRight size={14} aria-hidden="true" /></button></div>
    {error ? <p role="alert">知识关联暂不可用。<button onClick={() => setRetry(value => value + 1)}>重新读取</button></p> : <div className="lesson-knowledge-topics">
      {topics.slice(0, 6).map(topic => <button key={topic.id} onClick={() => open(topic.id)}>{topic.title}{topic.progressPercent != null && <small>{topic.progressPercent}%</small>}</button>)}
      {topics.length > 6 && <button onClick={() => open()}>全部 {topics.length} 个知识点<ArrowRight size={12} /></button>}
      {!topics.length && <span role="status">{data ? "本节暂无已关联知识点" : "正在读取本节知识点…"}</span>}
    </div>}
  </section>;
}
