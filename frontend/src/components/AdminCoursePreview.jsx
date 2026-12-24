import { useEffect, useState } from "react";
import { api } from "../utils/viewHelpers";
import CourseVideo from "./CourseVideo";

export default function AdminCoursePreview({ courseId }) {
  const [detail, setDetail] = useState(null), [error, setError] = useState(""), [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setDetail(null); setError("");
    api(`/courses/${courseId}`, { signal: controller.signal }).then(setDetail).catch(err => { if (!controller.signal.aborted) setError(err.message || "预览加载失败"); });
    return () => controller.abort();
  }, [courseId, reload]);
  return <section className="admin-course-preview" aria-label="课程预览" aria-busy={!detail && !error}>
    {error ? <p role="alert" className="inline-error-state">{error}<button onClick={() => setReload(value => value + 1)}>重试预览</button></p> : !detail ? <p role="status">正在读取课程与课时…</p> : <>
      <h3>{detail.title}</h3>{detail.description && <p>{detail.description}</p>}
      {(detail.outline?.chapters || []).map(chapter => <details key={chapter.id} open><summary>{chapter.title} · {(chapter.lessons || []).length} 节</summary>{(chapter.lessons || []).map(lesson => <details key={lesson.id} className="admin-preview-lesson"><summary>{lesson.title}<small>{lesson.lessonType === "video" ? "视频" : "资料"} · {lesson.status === "published" ? "已发布" : "待发布"}</small></summary><div>{lesson.contentText && <p className="admin-preview-text">{lesson.contentText}</p>}{lesson.playbackUrl && <CourseVideo src={lesson.playbackUrl} title={lesson.title} />}{(lesson.assets || []).map(asset => <div key={asset.id} className="admin-preview-asset"><strong>{asset.fileName || asset.assetType}</strong><small>{asset.transcodingStatus === "ready" ? "资料就绪" : "资料尚未就绪"}</small>{asset.contentText && asset.contentText !== lesson.contentText && <p className="admin-preview-text">{asset.contentText}</p>}{asset.playbackUrl && asset.playbackUrl !== lesson.playbackUrl && <CourseVideo src={asset.playbackUrl} title={asset.fileName || lesson.title} />}</div>)}</div></details>)}</details>)}
      {!detail.outline?.chapters?.length && <p className="muted">尚未配置章节。</p>}
    </>}
  </section>;
}
