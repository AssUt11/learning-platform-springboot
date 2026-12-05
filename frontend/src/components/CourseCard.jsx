import { prefetchPage } from "../utils/pageModules";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, GitBranch, Heart, Users } from "lucide-react";
import request from "../utils/request";
import { handleActionError } from "../utils/auth";
import { courseGroupLabel } from "../utils/courseCategories";
import { buildResourceTextContent } from "../utils/format";
import CourseCardPreview from "./CourseCardPreview";
import CourseCover from "./CourseCover";

export default function CourseCard({ item, onUpdate, onOpenGraph, onOpenCourse, onResume }) {
  const [busyAction, setBusyAction] = useState("");
  const [status, setStatus] = useState("");
  const progress = Math.max(0, Math.min(Number(item.progress || 0), 100));
  const textContent = item.content || buildResourceTextContent(item);
  const resumeRequest = useRef(null);
  const canResume = Boolean(onResume && progress > 0 && progress < 100);
  useEffect(() => () => resumeRequest.current?.abort(), []);

  const openPrimaryAction = async () => {
    if (!canResume) {
      onOpenCourse?.(item);
      return;
    }
    if (resumeRequest.current || busyAction) return;
    const controller = new AbortController();
    resumeRequest.current = controller;
    setBusyAction("resume");
    setStatus("");
    try {
      await onResume(item, { signal: controller.signal });
    } catch {
      if (!controller.signal.aborted) setStatus("暂时无法读取学习进度，请重试或点课程标题查看目录。");
    } finally {
      if (resumeRequest.current === controller) resumeRequest.current = null;
      if (!controller.signal.aborted) setBusyAction("");
    }
  };

  useEffect(() => {
    if (!status) return undefined;
    const timer = setTimeout(() => setStatus(""), 2600);
    return () => clearTimeout(timer);
  }, [status]);

  const toggleFavorite = async () => {
    if (!onUpdate || busyAction) return;
    setBusyAction("favorite");
    setStatus("");
    try {
      const data = await request(`/resources/${item.id}/favorite`, { method: "POST" });
      onUpdate(item.id, { favorited: data.favorited, favoriteCount: data.favoriteCount });
      setStatus(data.favorited ? "已加入收藏" : "已取消收藏");
    } catch (error) {
      handleActionError(error, "收藏操作失败");
    } finally {
      setBusyAction("");
    }
  };

  return (
    <article className="resource-card">
      <button
        className={`course-cover course-cover-button course-cover-artwork${item.type === "video" && (item.fileUrl || item.previewLessonId) ? " has-video" : ""}`}
        onClick={() => onOpenCourse?.(item)}
        aria-label={`查看课程：${item.title}`}
        onMouseEnter={() => prefetchPage("course")}
        onFocus={() => prefetchPage("course")}
      >
        <CourseCover item={item} />
        {item.type === "video" && (item.fileUrl || item.previewLessonId) && <CourseCardPreview item={item} />}
        <span className="course-cover-duration">{item.chapterCount != null ? `${item.chapterCount} 章 · ` : ""}{item.lessonCount != null ? `${item.lessonCount} 课时` : item.minutes != null ? `${item.minutes} 分钟` : "课程内容"}</span>
      </button>
      <div className="course-card-body">
        <div className="course-level-row">
          <span>
            {courseGroupLabel(item)}
          </span>
          <span>
            <Users size={14} /> {item.learnerCount || 0} 人在学
          </span>
        </div>
        <button className="course-title-button" onClick={() => onOpenCourse?.(item)}>
          <h3>{item.title}</h3>
        </button>
        <p>
          {item.teacher || "平台讲师"} · {item.minutes || 45} 分钟
        </p>
        <div className="course-card-progress" aria-label={`学习进度 ${progress}%`}>
          <span className="course-card-progress-track">
            <i style={{ width: `${progress}%` }} />
          </span>
          <b>{progress}%</b>
        </div>
        {status && <p className="resource-action-status" role="status">{status}</p>}
        <div className="resource-actions">
          <button
            className="course-start-button"
            disabled={!!busyAction}
            onClick={openPrimaryAction}
          >
            {busyAction === "resume" ? "正在打开…" : canResume ? "继续学习" : "查看课程"}
            <ArrowRight size={15} />
          </button>
          {onOpenGraph && (
            <button
              className="graph-link-button"
              disabled={!!busyAction}
              onClick={() => onOpenGraph(item)}
              aria-label={`查看知识图谱：${item.title}`}
              title="查看本课程的知识图谱"
            >
              <GitBranch size={16} />
            </button>
          )}
          <button
            className={item.favorited ? "active icon-button" : "icon-button"}
            disabled={!!busyAction}
            onClick={toggleFavorite}
            title={item.favorited ? "取消收藏" : "收藏课程"}
          >
            <Heart size={16} />
          </button>
        </div>
        <details className="resource-text-study">
          <summary>
            <BookOpen size={15} />
            课程介绍
          </summary>
          <div>
            {textContent
              .split(/\n+/)
              .slice(0, 2)
              .map((paragraph, index) => (
                <p key={`${item.id}-text-${index}`}>{paragraph}</p>
              ))}
          </div>
        </details>
      </div>
    </article>
  );
}
