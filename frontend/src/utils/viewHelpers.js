import request from "./request";

export const api = request;

export { buildResourceTextContent } from "./format";

export function formatCommunityDate(value) {
  if (!value) return "刚刚";
  return String(value).replace("T", " ").slice(0, 16);
}

export function lessonMinutes(lesson) {
  return Math.max(0, Math.ceil(Number(lesson?.durationSeconds || 0) / 60));
}

export function formatLearningDate(value) {
  if (!value) return "暂无记录";
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    })
      .format(date)
      .replaceAll("/", "-");
  }
  return String(value).replace("T", " ").slice(0, 19);
}

export function formatWarningReason(reason) {
  const map = {
    "No learning records": "暂无学习记录",
    "No learning activity for over 7 days": "超过7天未产生学习记录",
    "Too many weak knowledge nodes": "薄弱知识点较多",
    "Average learning progress is low": "平均学习进度偏低",
    "Needs teacher attention": "需要教师关注"
  };
  return map[reason] || reason || "需要教师关注";
}
