import { useEffect, useState } from "react";
import { api } from "../utils/viewHelpers";
import { WorkspacePager } from "./WorkspaceUI";

export default function AdminCourseTable({ revision, busy, onPreview, onVisibility, onArchive }) {
  const [query, setQuery] = useState(""), [status, setStatus] = useState(""), [page, setPage] = useState(1), [reload, setReload] = useState(0);
  const [data, setData] = useState({ resources: [], page: 1, totalPages: 1, total: 0 }), [loading, setLoading] = useState(true), [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const timer = setTimeout(() => api(`/admin/resources?${new URLSearchParams({ query, reviewStatus: status, page: String(page), size: "12" })}`, { signal: controller.signal }).then(setData).catch(err => { if (!controller.signal.aborted) setError(err.message || "课程列表加载失败"); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }), 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, status, page, revision, reload]);
  return <section aria-label="课程与视频管理" aria-busy={loading}>
    <div className="workspace-filters"><input type="search" aria-label="搜索全部课程" placeholder="搜索课程或教师" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /><select aria-label="筛选管理课程状态" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">全部审核状态</option><option value="pending">审核中</option><option value="approved">已通过</option><option value="rejected">已驳回</option></select></div>
    {error && <p role="alert" className="inline-error-state">{error}<button onClick={() => setReload(value => value + 1)}>重试</button></p>}
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>课程资源</th><th>教师</th><th>章节与资料</th><th>状态</th><th>操作</th></tr></thead><tbody>{!loading && data.resources.map(item => {
      const archived = item.lifecycleStatus === "archived";
      return <tr key={item.id}><td><strong>{item.title}</strong><small>{item.subject} · {item.type === "video" ? "视频" : "文字"}</small></td><td>{item.ownershipMissing ? "教师待补充" : item.teacher}</td><td>{item.chapterCount || 0} 章 · {item.totalLessonCount || 0} 节<small className={item.contentComplete ? "validation-ready" : "validation-issue"} title={(item.reasons || []).join("；")}>{item.contentComplete ? "资料完整" : (item.reasons || [])[0] || "待补资料"}</small></td><td>{archived ? "已归档" : Number(item.status) === 1 ? "已发布" : item.reviewStatus === "pending" ? "待审核" : item.reviewStatus === "rejected" ? "已驳回" : "已下架"}</td><td><div className="teacher-table-actions"><button type="button" disabled={busy} onClick={() => onPreview(item)}>预览</button><button type="button" disabled={busy || archived || item.reviewStatus !== "approved" || (Number(item.status) !== 1 && (!item.contentComplete || item.ownershipMissing))} onClick={() => onVisibility(item)}>{Number(item.status) === 1 ? "下架" : "恢复上架"}</button><button type="button" disabled={busy || Number(item.status) === 1} onClick={() => onArchive(item)}>{archived ? "取消归档" : "归档"}</button></div></td></tr>;
    })}</tbody></table>{loading ? <p className="workspace-empty" role="status">正在加载课程…</p> : !data.resources.length && !error && <p className="workspace-empty">没有符合条件的课程</p>}</div>
    <WorkspacePager page={data.page} pages={data.totalPages} total={data.total} onChange={setPage} label="管理课程分页" />
  </section>;
}
