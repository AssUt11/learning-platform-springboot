import { useState } from "react";
import { formatCommunityDate } from "../utils/viewHelpers";

export default function TeacherFeedbackInbox({ reviews, questions, loading, drafts, setDrafts, replyingKey, onReply, pendingOnly, setPendingOnly }) {
  const [selectedKey, setSelectedKey] = useState(null);
  const all = [...reviews.map(item => ({ ...item, type: "review", key: `review-${item.id}` })), ...questions.map(item => ({ ...item, type: "question", key: `question-${item.id}` }))].sort((a, b) => Number(Boolean(a.replyCount)) - Number(Boolean(b.replyCount)) || String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)));
  const items = all.filter(item => !pendingOnly || !item.replyCount);
  const active = items.find(item => item.key === selectedKey) || items[0];
  return <section className="teacher-inbox" aria-label="评价与问答处理" aria-busy={loading}>
    <div className="teacher-inbox-list"><div className="teacher-inbox-filter"><label><input type="checkbox" checked={pendingOnly} onChange={event => setPendingOnly(event.target.checked)} />只看未回复</label><span>{items.length} 条</span></div>
      {loading ? <p className="workspace-empty">正在加载互动记录…</p> : items.length ? <ul>{items.map(item => <li key={item.key}><button type="button" aria-pressed={active?.key === item.key} onClick={() => setSelectedKey(item.key)}><span>{item.type === "review" ? "评价" : "提问"}<b className={!item.replyCount ? "is-unanswered" : ""}>{item.replyCount ? "已回复" : "未回复"}</b></span><strong>{item.resourceTitle}</strong><p>{item.content}</p><small>{item.authorName} · {formatCommunityDate(item.updatedAt || item.createdAt)}</small></button></li>)}</ul> : <p className="workspace-empty">{pendingOnly ? "暂无未回复记录" : "暂无评价与问答"}</p>}
    </div>
    <div className="teacher-inbox-detail">{active ? <><small>{active.type === "review" ? `学生评价 · ${active.rating ?? "—"} 星` : "学生提问"}</small><h3>{active.resourceTitle}</h3><p className="teacher-inbox-content">{active.content}</p><p className="muted">{active.authorName} · {formatCommunityDate(active.updatedAt || active.createdAt)} · 教师已回复 {active.replyCount || 0} 次</p><label htmlFor="teacher-feedback-reply">回复内容</label><textarea id="teacher-feedback-reply" maxLength={1000} value={drafts[active.key] || ""} onChange={event => setDrafts(current => ({ ...current, [active.key]: event.target.value }))} placeholder="写下给学生的回复…" /><div className="teacher-reply-templates">{["请补充你操作到哪一步，以及遇到的具体提示。", "建议先回看对应章节，再完成一次测验，有问题继续留言。"].map(text => <button key={text} type="button" onClick={() => setDrafts(current => ({ ...current, [active.key]: text }))}>{text.startsWith("请") ? "请学生补充信息" : "建议复习与自测"}</button>)}</div><button type="button" className="primary-btn" disabled={Boolean(replyingKey) || !String(drafts[active.key] || "").trim()} onClick={() => onReply(active.type, active)}>{replyingKey === active.key ? "发送中…" : "发送回复"}</button></> : <p className="workspace-empty">选择一条评价或提问进行回复。</p>}</div>
  </section>;
}
