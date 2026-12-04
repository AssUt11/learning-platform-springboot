import { useState, useEffect } from "react";
import { api, formatLearningDate } from "../utils/viewHelpers";
import { MessageCircle, Users, Search, Send, ArrowRight } from "lucide-react";

export default function MessagesPage({ user, setPage }) {
  const [data, setData] = useState({
    contacts: [],
    messages: [],
    courseReplies: [],
    teachingFeedback: [],
    unreadCount: 0
  });
  const [selectedContactId, setSelectedContactId] = useState(null);
  const [activeView, setActiveView] = useState("chat");
  const [searchText, setSearchText] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const field = (item, key) => item?.[key] ?? item?.[key.toLowerCase()];
  const loadCenter = async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const result = await api("/messages/center");
      const nextData = {
        contacts: result.contacts || [],
        messages: result.messages || [],
        courseReplies: result.courseReplies || [],
        teachingFeedback: result.teachingFeedback || [],
        unreadCount: Number(result.unreadCount || 0)
      };
      setData(nextData);
      window.dispatchEvent(new Event("learning:messages-changed"));
      setSelectedContactId((current) => {
        if (current && nextData.contacts.some((contact) => Number(contact.id) === Number(current)))
          return current;
        const recent = nextData.contacts.find((contact) => field(contact, "lastMessage"));
        return recent?.id || nextData.contacts[0]?.id || null;
      });
    } catch (loadError) {
      if (!silent) setError(loadError?.message || "消息中心加载失败，请稍后重试");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadCenter();
    const timer = window.setInterval(() => loadCenter(true), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const selectContact = async (contact) => {
    setSelectedContactId(contact.id);
    setActiveView("chat");
    try {
      await api("/messages/read", {
        method: "POST",
        body: JSON.stringify({ senderId: contact.id })
      });
      window.dispatchEvent(new Event("learning:messages-changed"));
      setData((current) => ({
        ...current,
        unreadCount: Math.max(0, current.unreadCount - Number(field(contact, "unreadCount") || 0)),
        contacts: current.contacts.map((item) =>
          Number(item.id) === Number(contact.id) ? { ...item, unreadCount: 0 } : item
        ),
        messages: current.messages.map((message) =>
          Number(field(message, "senderId")) === Number(contact.id) &&
          Number(field(message, "recipientId")) === Number(user.id)
            ? { ...message, isRead: 1 }
            : message
        )
      }));
    } catch {
      // 即使已读状态更新失败，也允许继续查看当前对话。
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !selectedContactId || sending) return;
    setSending(true);
    setError("");
    try {
      await api("/messages", {
        method: "POST",
        body: JSON.stringify({ recipientId: selectedContactId, content })
      });
      setDraft("");
      await loadCenter(true);
    } catch (sendError) {
      setError(sendError?.message || "消息发送失败，请稍后重试");
    } finally {
      setSending(false);
    }
  };

  const filteredContacts = data.contacts.filter((contact) => {
    const text = searchText.trim().toLowerCase();
    return !text || `${contact.name || ""} ${contact.role || ""}`.toLowerCase().includes(text);
  });
  const selectedContact = data.contacts.find(
    (contact) => Number(contact.id) === Number(selectedContactId)
  );
  const currentMessages = data.messages.filter((message) => {
    const senderId = Number(field(message, "senderId"));
    const recipientId = Number(field(message, "recipientId"));
    return (
      (senderId === Number(user.id) && recipientId === Number(selectedContactId)) ||
      (senderId === Number(selectedContactId) && recipientId === Number(user.id))
    );
  });
  const courseUpdates = [
    ...data.courseReplies.map((item) => ({ ...item, updateKind: "reply" })),
    ...data.teachingFeedback.map((item) => ({
      ...item,
      updateKind: field(item, "itemType") || "feedback"
    }))
  ].sort((left, right) =>
    String(field(right, "createdAt") || "").localeCompare(String(field(left, "createdAt") || ""))
  );
  const roleName = (role) => (role === "teacher" ? "教师" : role === "student" ? "学生" : "用户");

  return (
    <main className="content message-center-page">
      <section className="message-center-hero">
        <div>
          <span className="studio-kicker">MESSAGES & REPLIES</span>
          <h1>师生互动</h1>
          <p>集中查看课程回复、学生反馈，并与平台中的老师或同学直接交流。</p>
        </div>
        <div className="message-summary">
          <MessageCircle size={23} />
          <span>未读消息</span>
          <strong>{data.unreadCount}</strong>
        </div>
      </section>

      <div className="message-view-tabs">
        <button
          className={activeView === "chat" ? "active" : ""}
          onClick={() => setActiveView("chat")}
        >
          对话消息
        </button>
        <button
          className={activeView === "updates" ? "active" : ""}
          onClick={() => setActiveView("updates")}
        >
          课程回复与反馈 <span>{courseUpdates.length}</span>
        </button>
      </div>
      {error && (
        <div className="inline-error-state" role="alert">
          <span>{error}</span>
          <button onClick={() => loadCenter()}>重新加载</button>
        </div>
      )}

      {activeView === "chat" ? (
        <section className="message-workspace">
          <aside className="contact-panel">
            <header>
              <div>
                <span className="eyebrow">联系人</span>
                <h2>开始对话</h2>
              </div>
              <Users size={20} />
            </header>
            <label className="contact-search">
              <Search size={16} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="搜索老师或同学"
              />
            </label>
            <div className="contact-list">
              {filteredContacts.map((contact) => (
                <button
                  className={Number(contact.id) === Number(selectedContactId) ? "active" : ""}
                  key={contact.id}
                  onClick={() => selectContact(contact)}
                >
                  <span className="contact-avatar">{String(contact.name || "用").slice(0, 1)}</span>
                  <span className="contact-copy">
                    <strong>{contact.name}</strong>
                    <small>{field(contact, "lastMessage") || roleName(contact.role)}</small>
                  </span>
                  {Number(field(contact, "unreadCount") || 0) > 0 && (
                    <b>{field(contact, "unreadCount")}</b>
                  )}
                </button>
              ))}
              {!loading && !filteredContacts.length && (
                <p className="message-empty-copy">暂无可用联系人。</p>
              )}
            </div>
          </aside>

          <section className="conversation-panel">
            {selectedContact ? (
              <>
                <header>
                  <span className="contact-avatar large">
                    {String(selectedContact.name || "用").slice(0, 1)}
                  </span>
                  <div>
                    <h2>{selectedContact.name}</h2>
                    <p>{roleName(selectedContact.role)} · 可以发送课程问题和学习建议</p>
                  </div>
                </header>
                <div className="conversation-stream">
                  {currentMessages.map((message) => {
                    const mine = Number(field(message, "senderId")) === Number(user.id);
                    return (
                      <article className={mine ? "mine" : "theirs"} key={message.id}>
                        <span>{message.content}</span>
                        <small>{formatLearningDate(field(message, "createdAt"))}</small>
                      </article>
                    );
                  })}
                  {!loading && !currentMessages.length && (
                    <div className="conversation-empty">
                      <MessageCircle size={30} />
                      <strong>还没有对话记录</strong>
                      <p>发送第一条消息，开始交流课程或学习问题。</p>
                    </div>
                  )}
                </div>
                <form className="message-composer" onSubmit={sendMessage}>
                  <textarea
                    maxLength={2000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder={`给 ${selectedContact.name} 发送消息…`}
                  />
                  <div>
                    <small>{draft.length}/2000</small>
                    <button disabled={sending || !draft.trim()} type="submit">
                      {sending ? "发送中…" : "发送消息"}
                      <Send size={16} />
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="conversation-empty centered">
                <Users size={34} />
                <strong>选择一个联系人</strong>
                <p>从左侧选择老师或同学后即可开始对话。</p>
              </div>
            )}
          </section>
        </section>
      ) : (
        <section className="course-update-panel">
          <header>
            <div>
              <span className="eyebrow">COURSE ACTIVITY</span>
              <h2>{user.role === "teacher" ? "学生反馈与收到的回复" : "老师给你的课程回复"}</h2>
            </div>
            <MessageCircle size={22} />
          </header>
          <div className="course-update-list">
            {courseUpdates.map((item, index) => {
              const isReply = item.updateKind === "reply";
              const courseTitle = field(item, "courseTitle") || "相关课程";
              const actorName = field(item, "actorName") || (isReply ? "课程教师" : "课程学员");
              const kindLabel = isReply
                ? field(item, "targetType") === "review"
                  ? "回复了你的评价"
                  : "回复了你的问题"
                : item.updateKind === "review"
                  ? "提交了课程评价"
                  : "提出了课程问题";
              return (
                <article key={`${item.updateKind}-${item.id}-${index}`}>
                  <span className="contact-avatar">{String(actorName).slice(0, 1)}</span>
                  <div>
                    <header>
                      <strong>{actorName}</strong>
                      <span>{kindLabel}</span>
                      <small>{formatLearningDate(field(item, "createdAt"))}</small>
                    </header>
                    <h3>{courseTitle}</h3>
                    {field(item, "sourceContent") && (
                      <blockquote>你原来的内容：{field(item, "sourceContent")}</blockquote>
                    )}
                    <p>{item.content}</p>
                  </div>
                  {field(item, "courseId") && (
                    <button
                      onClick={() => setPage("course", { courseId: field(item, "courseId") })}
                    >
                      查看课程
                      <ArrowRight size={14} />
                    </button>
                  )}
                </article>
              );
            })}
            {!loading && !courseUpdates.length && (
              <div className="conversation-empty">
                <MessageCircle size={30} />
                <strong>暂时没有课程回复</strong>
                <p>课程中的提问、评价和教师回复会集中显示在这里。</p>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
