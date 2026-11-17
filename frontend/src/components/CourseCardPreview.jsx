import { useEffect, useRef, useState } from "react";
import { getLessonPlayback } from "../api/learning";
import { CourseVideoPreview } from "./CourseVideo";

export default function CourseCardPreview({ item }) {
  const host = useRef(null);
  const [visible, setVisible] = useState(false);
  const assetKey = `${item.id}:${item.previewLessonId || ""}:${item.fileUrl || ""}:${item.updatedAt || ""}`;
  const [media, setMedia] = useState({ key: assetKey, source: item.fileUrl || "" });
  const source = media.key === assetKey ? media.source : item.fileUrl || "";
  useEffect(() => {
    if (!host.current) return;
    if (!window.IntersectionObserver) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => setVisible(entries[0].isIntersecting), { rootMargin: "80px" });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || source || !item.previewLessonId) return;
    const abort = new AbortController();
    getLessonPlayback(item.id, item.previewLessonId, { signal: abort.signal }).then(data => {
      if (!abort.signal.aborted && data?.playable && data.videoUrl) setMedia({ key: assetKey, source: data.videoUrl });
    }).catch(() => {});
    return () => abort.abort();
  }, [visible, item.id, item.previewLessonId, source, assetKey]);
  return <span ref={host} className="course-preview-host">
    {source && <CourseVideoPreview src={source} title={item.title} active={visible} />}
    {item.previewVideoTemporary && <span className="course-preview-note">临时演示录播</span>}
  </span>;
}
