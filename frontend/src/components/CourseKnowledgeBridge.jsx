import { useEffect, useState } from "react";
import { ArrowRight, GitBranch } from "lucide-react";
import request from "../utils/request";
import CurriculumPathWorkspace from "./CurriculumPathWorkspace";

export default function CourseKnowledgeBridge({ courseId, lessonId, setPage, refreshKey, expanded = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setError("");
    setData(null);
    request(`/learning/knowledge-map?courseId=${courseId}`).then(result => {
      if (alive) setData(result?.version === 1 ? result : null);
    }).catch(cause => { if (alive) setError(cause.message || "知识关联暂时无法读取"); });
    return () => { alive = false; };
  }, [courseId, refreshKey, retry]);
  const open = topicId => setPage("graph", { view: "path", courseId, ...(lessonId ? { lessonId } : {}), ...(topicId ? { topicId } : {}) });
  if (expanded) return <section className="course-knowledge-embedded" aria-label="本课程知识图谱"><header><div><h2>课程、知识与学习路径</h2><p>知识点直接对应课程课时，学习与自测结果会回到图谱。</p></div><button onClick={() => open()}>在我的路径中查看<ArrowRight size={15} /></button></header>{data ? <CurriculumPathWorkspace data={data} selection={{ courseId, lessonId }} setPage={setPage} compact /> : <p role={error ? "alert" : "status"}>{error || "正在连接本课程知识…"}{error && <button onClick={() => setRetry(value => value + 1)}>重试</button>}</p>}</section>;
  if (!data && !error) return null;
  const course = data?.courses?.find(item => Number(item.courseId) === Number(courseId));
  const lesson = course?.lessons?.find(item => Number(item.lessonId) === Number(lessonId));
  const topics = data?.topics?.filter(topic => (lesson?.topicIds || []).includes(topic.id)) || [];
  return <section className="lesson-knowledge-bridge" id="lesson-knowledge-map" tabIndex={-1} aria-label="本节知识关联"><div><GitBranch size={17} /><strong>本节知识定位</strong><button onClick={() => open()}>在图谱中查看<ArrowRight size={14} /></button></div>{error ? <p role="alert">知识关联暂不可用。<button onClick={() => setRetry(value => value + 1)}>重新读取</button></p> : <div className="lesson-knowledge-topics">{topics.slice(0, 6).map(topic => <button key={topic.id} onClick={() => open(topic.id)}>{topic.title}<small>{topic.progressPercent}%</small></button>)}{topics.length > 6 && <button onClick={() => open()}>全部 {topics.length} 个知识点<ArrowRight size={12} /></button>}{!topics.length && <span>暂无已配置的知识点映射</span>}</div>}</section>;
}
