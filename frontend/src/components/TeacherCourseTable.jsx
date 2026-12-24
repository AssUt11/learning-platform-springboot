import { useEffect, useState } from "react";
import { formatCommunityDate } from "../utils/viewHelpers";
import { stageLabel } from "../utils/learningStages";
import { WorkspacePager } from "./WorkspaceUI";

export default function TeacherCourseTable({ resources, loading, status, onStatusChange, busy, onEdit, onStructure, onWithdraw }) {
  const [query, setQuery] = useState(""), [page, setPage] = useState(1);
  const filtered = resources.filter(item => (!status || item.reviewStatus === status) && [item.title, item.subject].some(value => String(value || "").toLowerCase().includes(query.trim().toLowerCase())));
  const pages = Math.max(1, Math.ceil(filtered.length / 10)), current = Math.min(page, pages);
  useEffect(() => setPage(1), [query, status]);
  return <section aria-label="我的课程列表" aria-busy={loading}>
    <div className="workspace-filters"><input aria-label="搜索我的课程" type="search" placeholder="搜索课程名称或方向" value={query} onChange={event => setQuery(event.target.value)} /><select aria-label="筛选课程审核状态" value={status} onChange={event => onStatusChange(event.target.value)}><option value="">全部状态</option><option value="pending">审核中</option><option value="approved">已通过</option><option value="rejected">已驳回</option></select></div>
    <div className="teacher-course-table-wrap"><table className="teacher-course-table"><thead><tr><th>课程</th><th>审核状态</th><th>章节与资料</th><th>学习人数</th><th>最近更新</th><th>操作</th></tr></thead><tbody>
      {!loading && filtered.slice((current - 1) * 10, current * 10).map(item => <tr key={item.id} className="teacher-resource-item">
        <td><strong>{item.title}</strong><small>{item.subject} · {stageLabel(item.learningStage)}</small></td>
        <td><span className={`review-status-chip ${item.reviewStatus || "pending"}`}>{item.reviewStatus === "approved" ? "已通过" : item.reviewStatus === "rejected" ? "已驳回" : "审核中"}</span>{item.reviewFeedback && <small className="course-rejection-summary" title={item.reviewFeedback}>{item.reviewFeedback}</small>}</td>
        <td>{item.chapterCount == null ? "—" : `${item.chapterCount} 章 · ${item.totalLessonCount} 节`}<small>{item.missingMaterialCount == null ? "待检查" : !item.totalLessonCount ? "尚未配置课时" : item.missingMaterialCount > 0 ? `${item.missingMaterialCount} 节待补资料` : "课时资料齐全"}</small></td>
        <td>{item.learnerCount ?? "—"}</td><td>{item.updatedAt ? formatCommunityDate(item.updatedAt) : "—"}</td>
        <td><div className="teacher-table-actions"><button type="button" disabled={busy} onClick={() => onStructure(item)}>管理章节与资料</button><button type="button" disabled={busy} onClick={() => onEdit(item)}>编辑</button><button type="button" disabled={busy} onClick={() => onWithdraw(item)}>撤回课程</button></div></td>
      </tr>)}
    </tbody></table>{loading ? <p className="workspace-empty" role="status">正在加载课程…</p> : !filtered.length && <p className="workspace-empty">{resources.length ? "没有符合条件的课程" : "还没有课程，点击“新建课程”开始。"}</p>}</div>
    {!loading && <WorkspacePager page={current} pages={pages} total={filtered.length} onChange={setPage} label="课程作品分页" />}
  </section>;
}
