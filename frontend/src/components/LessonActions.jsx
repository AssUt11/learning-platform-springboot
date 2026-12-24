import { useEffect, useRef, useState } from "react";
import { ClipboardCheck, MessageCircle, X } from "lucide-react";
import request from "../utils/request";

export default function LessonActions({ course, lesson, setPage }) {
  const dialog = useRef(null), trigger = useRef(null);
  const [draft, setDraft] = useState(""), [sending, setSending] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  useEffect(() => { dialog.current?.close(); setDraft(""); setError(""); setNotice(""); }, [course.id, lesson.id]);
  const submit = async event => {
    event.preventDefault(); if (!draft.trim() || sending) return;
    setSending(true); setError("");
    try {
      await request(`/courses/${course.id}/questions`, { method: "POST", body: JSON.stringify({ content: draft.trim(), lessonId: lesson.id }) });
      setDraft(""); dialog.current.close(); setNotice("问题已提交给本课程授课老师，可在课程问答中查看回复。");
    } catch (cause) { setError(cause.message || "提问提交失败，请重试。"); } finally { setSending(false); }
  };
  return <div className="lesson-action-area"><div className="lesson-action-bar" aria-label="本节学习操作"><div><strong>{course.teacher || course.teacherName || "课程授课老师"}</strong><span>{lesson.chapterTitle} · {lesson.title}</span></div><div><button ref={trigger} onClick={() => dialog.current.showModal()}><MessageCircle size={17} />向老师提问</button><button className="primary-btn" onClick={() => setPage("quiz", { courseId: course.id, lessonId: lesson.id })}><ClipboardCheck size={17} />本节知识点测验</button></div></div>{notice && <p role="status" className="lesson-action-notice">{notice}<button onClick={() => setPage("course", { courseId: course.id })}>查看课程问答</button></p>}
    <dialog ref={dialog} className="lesson-question-dialog" aria-labelledby="lesson-question-title" onClose={() => trigger.current?.focus({ preventScroll: true })} onCancel={event => { if (sending) event.preventDefault(); }}>
      <form onSubmit={submit}><header><h2 id="lesson-question-title">向老师提问</h2><button type="button" aria-label="关闭提问" disabled={sending} onClick={() => dialog.current.close()}><X size={19} /></button></header><dl><div><dt>课程</dt><dd>{course.title}</dd></div><div><dt>章节</dt><dd>{lesson.chapterTitle}</dd></div><div><dt>课时</dt><dd>{lesson.title}</dd></div><div><dt>授课老师</dt><dd>{course.teacher || course.teacherName || "本课程授课老师"}</dd></div></dl><label htmlFor="lesson-question-content">你的问题</label><textarea id="lesson-question-content" value={draft} onChange={event => setDraft(event.target.value)} maxLength={500} required placeholder="描述你遇到的问题，课程和章节会自动附上。" autoFocus disabled={sending} />{error && <p role="alert">{error}</p>}<footer><span>{draft.length}/500</span><button className="primary-btn" type="submit" disabled={sending || !draft.trim()}>{sending ? "提交中…" : "提交给老师"}</button></footer></form>
    </dialog>
  </div>;
}
