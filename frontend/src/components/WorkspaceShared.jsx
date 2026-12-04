import { PlayCircle, FileText, Heart, BookOpen, Eye, CheckCircle2, Star } from "lucide-react";
import { useState, useEffect } from "react";
import { buildResourceTextContent, api } from "../utils/viewHelpers";
import { handleActionError } from "../utils/auth";
import CourseVideo from "./CourseVideo";

export function ResourceCard({ item, onUpdate }) {
  const Icon = item.type === "video" ? PlayCircle : FileText;
  const [busyAction, setBusyAction] = useState("");
  const [status, setStatus] = useState("");
  const progress = Math.max(0, Math.min(Number(item.progress || 0), 100));
  const textContent = item.content || buildResourceTextContent(item);
  useEffect(() => {
    if (!status) return undefined;
    const timer = setTimeout(() => setStatus(""), 2600);
    return () => clearTimeout(timer);
  }, [status]);
  const saveProgress = async (nextProgress) => {
    if (!onUpdate || busyAction) return;
    setBusyAction(`progress-${nextProgress}`);
    setStatus("");
    try {
      await api("/learning/records", {
        method: "POST",
        body: JSON.stringify({ resourceId: item.id, progress: nextProgress })
      });
      onUpdate(item.id, { progress: Math.max(progress, nextProgress) });
      setStatus(nextProgress >= 100 ? "已标记完成" : "已记录开始学习");
    } catch (error) {
      handleActionError(error, "学习记录保存失败");
    } finally {
      setBusyAction("");
    }
  };
  const toggleFavorite = async () => {
    if (!onUpdate || busyAction) return;
    setBusyAction("favorite");
    setStatus("");
    try {
      const data = await api(`/resources/${item.id}/favorite`, { method: "POST" });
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
      <div className="resource-icon">
        <Icon size={28} />
      </div>
      <div>
        <span>
          {item.subject} / {item.level}
        </span>
        <h3>{item.title}</h3>
        <p>
          {item.teacher || "平台教师"} / {item.minutes || 45} 分钟
        </p>
      </div>
      <div className="resource-meta">
        <span>
          <Heart size={14} /> {item.favoriteCount || 0}
        </span>
      </div>
      {item.fileUrl && item.type === "video" && (
        <CourseVideo className="resource-video" src={item.fileUrl} title={item.title} />
      )}
      {item.fileUrl && item.type !== "video" && (
        <a
          className="resource-link"
          href={encodeURI(item.fileUrl)}
          target="_blank"
          rel="noreferrer"
        >
          打开学习资料
        </a>
      )}
      {!item.fileUrl && <p className="resource-empty">暂无上传文件</p>}
      <details className="resource-text-study">
        <summary>
          <BookOpen size={15} />
          文本学习
          <span>{textContent.length} 字</span>
        </summary>
        <div>
          {textContent.split(/\n+/).map((paragraph, index) => (
            <p key={`${item.id}-text-${index}`}>{paragraph}</p>
          ))}
        </div>
      </details>
      {onUpdate && (
        <>
          <div className="resource-progress-line">
            <span style={{ width: `${progress}%` }} />
            <b>学习进度 {progress}%</b>
          </div>
          {status && <p className="resource-action-status">{status}</p>}
          <div className="resource-actions">
            <button disabled={!!busyAction} onClick={() => saveProgress(20)}>
              {busyAction === "progress-20" ? "记录中..." : progress > 0 ? "继续学习" : "开始学习"}
            </button>
            <button disabled={!!busyAction} onClick={() => saveProgress(100)}>
              {busyAction === "progress-100"
                ? "保存中..."
                : progress >= 100
                  ? "已完成"
                  : "完成学习"}
            </button>
            <button
              disabled={!!busyAction}
              className={item.favorited ? "active" : ""}
              onClick={toggleFavorite}
            >
              <Heart size={15} />
              {busyAction === "favorite" ? "处理中..." : item.favorited ? "已收藏" : "收藏"}
            </button>
          </div>
        </>
      )}
    </article>
  );
}

export function AnalyticsCard({ icon: Icon, label, value, tone }) {
  return (
    <article className={`analytics-card ${tone}`}>
      <Icon size={24} />
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export function ResourceStatsTable({ rows, loading }) {
  if (loading) {
    return <p className="muted">正在加载资源统计...</p>;
  }
  if (!rows.length) {
    return <p className="muted">暂无资源统计数据</p>;
  }
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>资源名称</th>
            <th>方向</th>
            <th>
              <Eye size={15} /> 播放次数
            </th>
            <th>
              <CheckCircle2 size={15} /> 完成率
            </th>
            <th>
              <Star size={15} /> 收藏数
            </th>
            <th>平均进度</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id}>
              <td>{item.title}</td>
              <td>{item.subject}</td>
              <td>{item.playCount || 0}</td>
              <td>{item.completionRate || 0}%</td>
              <td>{item.favoriteCount || 0}</td>
              <td>
                <div className="progress-cell">
                  <span style={{ width: `${Math.min(Number(item.avgProgress || 0), 100)}%` }} />
                  <b>{item.avgProgress || 0}%</b>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
