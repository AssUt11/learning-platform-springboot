import { useEffect, useState } from "react";
import { api, formatCommunityDate } from "../utils/viewHelpers";
import { WorkspacePager } from "./WorkspaceUI";

function ModerationList({ type, confirm, toast, onChanged }) {
  const [data, setData] = useState({ items: [], page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1), [query, setQuery] = useState(""), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const label = type === "review" ? "评价" : "问题";
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const timer = setTimeout(() => api(`/admin/community?${new URLSearchParams({ type, query, page: String(page), size: "10" })}`, { signal: controller.signal }).then(setData).catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }), 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [type, page, query, reload]);
  const remove = async item => {
    if (busy || !await confirm({ title: `删除${label}`, message: `确认删除这条${label}及相关回复？\n《${item.resourceTitle}》\n${item.content}`, confirmLabel: "确认删除", danger: true })) return;
    setBusy(true); setError("");
    try { await api(`/admin/${type === "review" ? "reviews" : "questions"}/${item.id}`, { method: "DELETE" }); toast(`${label}已删除`); setReload(value => value + 1); onChanged(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <section className="admin-moderation-list" aria-label={type === "review" ? "课程评价" : "课程问答"} aria-busy={loading || busy}><h3>{type === "review" ? "课程评价" : "课程问答"}</h3><div className="workspace-filters"><input type="search" aria-label={`搜索${label}`} placeholder="搜索课程、作者或内容" value={query} disabled={busy} onChange={event => { setQuery(event.target.value); setPage(1); }} /></div>{error && <p role="alert" className="inline-error-state">{error}<button onClick={() => setReload(value => value + 1)}>重试</button></p>}{loading ? <p className="workspace-empty">正在加载…</p> : data.items.map(item => <article key={item.id}><div><strong>{item.resourceTitle}</strong><small>{item.authorName} · {type === "review" ? `${item.rating} 星` : formatCommunityDate(item.createdAt)}</small><p>{item.content}</p></div><button type="button" disabled={busy} onClick={() => remove(item)}>删除{label}</button></article>)}{!loading && !data.items.length && <p className="workspace-empty">暂无符合条件的记录</p>}<WorkspacePager page={data.page} pages={data.totalPages} total={data.total} onChange={setPage} label={`${label}分页`} /></section>;
}

export default function AdminCommunityPanel(props) {
  return <div className="admin-moderation-grid"><ModerationList type="review" {...props} /><ModerationList type="question" {...props} /></div>;
}
