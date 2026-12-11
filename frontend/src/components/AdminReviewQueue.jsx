import { useEffect, useRef, useState } from "react";
import { api } from "../utils/viewHelpers";
import AdminCoursePreview from "./AdminCoursePreview";
import { WorkspacePager } from "./WorkspaceUI";

export default function AdminReviewQueue({ toast, confirm, onChanged }) {
  const [data, setData] = useState({ resources: [], page: 1, total: 0, totalPages: 1 });
  const [query, setQuery] = useState(""), [page, setPage] = useState(1), [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(new Set()), [activeId, setActiveId] = useState(null);
  const [feedbacks, setFeedbacks] = useState({}), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [busy, setBusy] = useState(false), [showPreview, setShowPreview] = useState(true);
  const lock = useRef(false), allCheck = useRef(null);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(""); setSelected(new Set());
    const timer = setTimeout(() => api(`/admin/resources?${new URLSearchParams({ reviewStatus: "pending", query, page: String(page), size: "12" })}`, { signal: controller.signal }).then(result => {
      if (!Array.isArray(result?.resources)) throw new Error("审核队列数据不完整，请刷新重试");
      setData(result); setActiveId(previous => result.resources.some(item => item.id === previous) ? previous : result.resources[0]?.id ?? null);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || "审核队列加载失败"); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }), 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, query, reload]);
  const eligible = data.resources.filter(item => item.contentComplete && !item.ownershipMissing && item.lifecycleStatus !== "archived");
  const active = data.resources.find(item => item.id === activeId);
  useEffect(() => { if (allCheck.current) allCheck.current.indeterminate = selected.size > 0 && selected.size < eligible.length; }, [selected, eligible.length]);
  const mutate = async (path, body) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await api(path, { method: "POST", body: JSON.stringify(body) });
      toast(result.detail || (body.action === "reject" ? "课程已驳回并反馈给教师" : "课程已审核通过并发布"));
      setSelected(new Set()); setReload(value => value + 1); onChanged();
    } catch (err) { setError(err.message || "审核失败，请重试"); }
    finally { lock.current = false; setBusy(false); }
  };
  const review = action => {
    if (!active || busy || loading) return;
    const feedback = String(feedbacks[active.id] || "").trim();
    if (action === "reject" && !feedback) { setError("驳回课程时需要填写明确的修改意见。"); return; }
    mutate(`/admin/resources/${active.id}/review`, { action, feedback });
  };
  const batch = async () => {
    if (!selected.size || busy || loading) return;
    const ids = [...selected];
    if (!await confirm({ title: "批量通过课程", message: `确认通过并发布选中的 ${ids.length} 门课程？\n${data.resources.filter(item => selected.has(item.id)).map(item => `· ${item.title}`).join("\n")}`, confirmLabel: "确认通过并发布" })) return;
    mutate("/admin/resources/review-batch", { resourceIds: ids });
  };
  return <section className="admin-review-workbench" aria-label="课程审核工作区" aria-busy={loading || busy}>
    <div className="workspace-filters"><input type="search" aria-label="搜索待审核课程" placeholder="搜索课程或教师" value={query} disabled={busy} onChange={event => { setQuery(event.target.value); setPage(1); }} /><button type="button" className="primary-btn" disabled={busy || loading || !selected.size} onClick={batch}>批量通过{selected.size ? `（${selected.size}）` : ""}</button></div>
    {error && <p className="inline-error-state" role="alert">{error}<button disabled={busy} onClick={() => setReload(value => value + 1)}>刷新队列</button></p>}
    <div className="admin-review-columns">
      <div className="admin-review-queue"><label className="admin-queue-select-all"><input ref={allCheck} type="checkbox" aria-label="选择本页可发布课程" checked={Boolean(eligible.length) && selected.size === eligible.length} disabled={busy || loading || !eligible.length} onChange={event => setSelected(new Set(event.target.checked ? eligible.map(item => item.id) : []))} />选择本页可发布课程 <span>{data.total} 门待审</span></label>
        {loading ? <p className="workspace-empty" role="status">正在加载审核队列…</p> : data.resources.length ? <ul aria-label="待审核课程">{data.resources.map(item => <li key={item.id} className={activeId === item.id ? "is-active" : ""}><input type="checkbox" aria-label={`选择${item.title}`} checked={selected.has(item.id)} disabled={busy || !eligible.some(course => course.id === item.id)} onChange={event => setSelected(current => { const next = new Set(current); event.target.checked ? next.add(item.id) : next.delete(item.id); return next; })} /><button type="button" aria-pressed={activeId === item.id} disabled={busy} onClick={() => { setActiveId(item.id); setShowPreview(true); }}><strong>{item.title}</strong><small>{item.teacher} · {item.subject} · {item.chapterCount || 0} 章 / {item.totalLessonCount || 0} 节</small><span className={item.contentComplete && !item.ownershipMissing ? "validation-ready" : "validation-issue"}>{item.contentComplete && !item.ownershipMissing ? "可发布" : (item.reasons || [])[0] || "资料待补充"}</span></button></li>)}</ul> : <p className="workspace-empty">{query ? "没有符合条件的待审课程" : "审核队列已清空"}</p>}
      </div>
      <div className="admin-review-detail">{!loading && active ? <>
        <header><div><h3>{active.title}</h3><p>{active.teacher} · {active.subject}</p></div><button type="button" onClick={() => setShowPreview(value => !value)}>{showPreview ? "收起预览" : "预览课程"}</button></header>
        <section className="admin-validation" aria-label="系统完整性检查"><strong>系统检查</strong>{active.contentComplete && !active.ownershipMissing ? <p>课程结构与资料检查通过，发布前请确认内容。</p> : <ul>{(active.reasons?.length ? active.reasons : ["课程资料或归属待补充"]).map(reason => <li key={reason}>{reason}</li>)}</ul>}</section>
        {showPreview && <AdminCoursePreview courseId={active.id} />}
        <section className="admin-review-decision"><label htmlFor="admin-review-feedback">审核意见 <small>驳回时必填</small></label><textarea id="admin-review-feedback" maxLength={500} disabled={busy} value={feedbacks[active.id] || ""} placeholder="填写具体修改意见" onChange={event => setFeedbacks(current => ({ ...current, [active.id]: event.target.value }))} /><div className="admin-feedback-templates">{["请补充缺失的章节或课时资料后重新提交。", "视频无法正常播放，请检查文件并重新上传。", "请规范课程标题，使其与授课内容一致。"].map((text, index) => <button key={text} disabled={busy} onClick={() => setFeedbacks(current => ({ ...current, [active.id]: text }))}>{["缺少资料", "视频无法播放", "标题需规范"][index]}</button>)}</div><div className="admin-decision-actions"><button className="primary-btn" type="button" disabled={busy || !active.contentComplete || active.ownershipMissing || active.lifecycleStatus === "archived"} onClick={() => review("approve")}>通过并发布</button><button type="button" disabled={busy} onClick={() => review("reject")}>驳回修改</button></div></section>
      </> : <p className="workspace-empty">选择一门课程，查看内容和审核意见。</p>}</div>
    </div>
    <WorkspacePager page={data.page} pages={data.totalPages} total={data.total} onChange={setPage} label="审核队列分页" />
  </section>;
}
