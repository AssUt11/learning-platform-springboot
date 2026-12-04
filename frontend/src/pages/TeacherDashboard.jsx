import { useState, useRef, useEffect } from "react";
import { subjects } from "../utils/catalogData";
import {
  api,
  buildResourceTextContent,
  formatWarningReason,
  formatCommunityDate
} from "../utils/viewHelpers";
import { handleActionError } from "../utils/auth";
import { inferLearningStage, LEARNING_STAGES } from "../utils/learningStages";
import {
  Plus,
  Users,
  TrendingUp,
  CheckCircle2,
  BookOpen,
  Clock3,
  AlertTriangle,
  BarChart3,
  Eye,
  Star,
  Send,
  MessageCircle
} from "lucide-react";
import { AnalyticsCard, ResourceStatsTable, ResourceCard } from "../components/WorkspaceShared";
import TeacherCourseEditor from "../components/TeacherCourseEditor";

export default function TeacherDashboard({
  resources,
  setResources,
  setResourceMeta,
  categoryTree = []
}) {
  const [workspaceTab, setWorkspaceTab] = useState("overview");
  const [submissionPage, setSubmissionPage] = useState(1);
  useEffect(
    () => setSubmissionPage((page) => Math.min(page, Math.max(1, Math.ceil(resources.length / 6)))),
    [resources.length]
  );
  const [structureCourse, setStructureCourse] = useState(null);
  const editorRef = useRef(null);
  const titleInputRef = useRef(null);
  const [form, setForm] = useState({
    title: "",
    subject: "Java",
    type: "video",
    level: "入门",
    learningStage: "foundation",
    description: "",
    content: ""
  });
  const courseSubjects = [
    ...new Set(
      [
        ...subjects,
        ...categoryTree.flatMap((category) =>
          (category.children || []).map((direction) => direction.label)
        ),
        ...resources.map((item) => item.subject),
        form.subject
      ].filter(Boolean)
    )
  ];
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [resourceNotice, setResourceNotice] = useState("");
  const [resourceError, setResourceError] = useState("");
  const [analytics, setAnalytics] = useState(() => ({
    summary: {},
    resourceStats: [],
    popularResources: [],
    warningStudents: [],
    weakNodes: [],
    reviews: [],
    questions: []
  }));
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyingKey, setReplyingKey] = useState("");

  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    setAnalyticsError("");
    try {
      const data = await api("/teacher/analytics");
      setAnalytics({
        summary: data.summary || {},
        resourceStats: data.resourceStats || [],
        popularResources: data.popularResources || [],
        warningStudents: data.warningStudents || [],
        weakNodes: data.weakNodes || [],
        reviews: data.reviews || [],
        questions: data.questions || []
      });
    } catch (error) {
      setAnalyticsError(error?.message || "教学分析数据加载失败，请稍后重试");
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
    refreshResources().catch((error) => setResourceError(error?.message || "投稿列表加载失败"));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setResourceNotice("");
    setResourceError("");
    setForm({
      title: "",
      subject: "Java",
      type: "video",
      level: "入门",
      learningStage: "foundation",
      description: "",
      content: ""
    });
    setFileInputKey((current) => current + 1);
  };

  const refreshResources = async () => {
    const data = await api("/teacher/resources");
    setResources(data.resources || []);
    setResourceMeta?.({
      page: data.page || 1,
      size: data.size || 12,
      total: data.total || 0,
      totalPages: data.totalPages || 1
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving || deletingId !== null) return;
    setSaving(true);
    setResourceNotice("");
    setResourceError("");
    try {
      if (editingId) {
        await api(`/teacher/resources/${editingId}`, { method: "PUT", body: JSON.stringify(form) });
      } else {
        const formData = new FormData();
        Object.entries(form).forEach(([key, value]) => {
          if (value !== undefined && value !== null) formData.append(key, value);
        });
        const created = await api("/teacher/resources", { method: "POST", body: formData });
        if (created.courseId) setStructureCourse({ id: created.courseId, title: form.title });
      }
      const successMessage = editingId
        ? "修改已提交，等待管理员重新审核"
        : "课程作品已提交，管理员审核通过后将向学生发布";
      resetForm();
      setResourceNotice(successMessage);
      try {
        await refreshResources();
      } catch (refreshError) {
        setResourceError(
          `${successMessage}，但课程列表刷新失败：${refreshError?.message || "请手动刷新"}`
        );
        handleActionError(refreshError, "课程列表刷新失败");
      }
      await loadAnalytics();
    } catch (error) {
      setResourceError(error?.message || "资源保存失败，请稍后重试");
      handleActionError(error, "资源保存失败");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item) => {
    if (!item?.id || saving || deletingId !== null) return;
    setResourceNotice(`正在编辑：${item.title}`);
    setResourceError("");
    setEditingId(item.id);
    setForm({
      title: item.title || "",
      subject: item.subject || "Java",
      type: item.type || "material",
      level: item.level || "入门",
      learningStage: item.learningStage || inferLearningStage(item.title, item.level),
      description: item.description || "",
      content: item.content || buildResourceTextContent(item)
    });
    window.requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      titleInputRef.current?.focus({ preventScroll: true });
    });
  };

  const deleteResource = async (id) => {
    if (!id || saving || deletingId !== null) return;
    setDeletingId(id);
    setResourceNotice("");
    setResourceError("");
    try {
      await api(`/teacher/resources/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      setResourceNotice("课程资源已删除");
      try {
        await refreshResources();
      } catch (refreshError) {
        setResourceError(
          `资源已删除，但课程列表刷新失败：${refreshError?.message || "请手动刷新"}`
        );
        handleActionError(refreshError, "课程列表刷新失败");
      }
      await loadAnalytics();
    } catch (error) {
      setResourceError(error?.message || "资源删除失败，请稍后重试");
      handleActionError(error, "资源删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  const submitTeacherReply = async (type, item) => {
    const key = `${type}-${item.id}`;
    const content = String(replyDrafts[key] || "").trim();
    if (!content || replyingKey) return;
    setReplyingKey(key);
    setAnalyticsError("");
    try {
      await api(`/teacher/feedback/${type}/${item.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ content })
      });
      setReplyDrafts((current) => ({ ...current, [key]: "" }));
      setResourceNotice("回复已发送，学生可在课程页面查看。");
      await loadAnalytics();
    } catch (error) {
      setAnalyticsError(error?.message || "回复发送失败，请稍后重试");
    } finally {
      setReplyingKey("");
    }
  };

  return (
    <main className="content teacher-page">
      <div className="page-title compact">
        <span className="eyebrow">TEACHER STUDIO</span>
        <h1>教学工作台</h1>
        <p>
          教师可上传视频和文字课程；所有新作品与修改都会进入管理员审核，审核通过后才向学生开放。
        </p>
      </div>
      <nav className="teacher-workspace-tabs" role="tablist" aria-label="教学工作区">
        {[
          { id: "overview", label: "学情与数据" },
          { id: "courses", label: "课程管理" },
          { id: "feedback", label: "评价与问答" }
        ].map((tab, index, list) => (
          <button
            key={tab.id}
            id={`teacher-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={workspaceTab === tab.id}
            aria-controls={`teacher-panel-${tab.id}`}
            tabIndex={workspaceTab === tab.id ? 0 : -1}
            onClick={() => setWorkspaceTab(tab.id)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % list.length
                  : event.key === "ArrowLeft"
                    ? (index + list.length - 1) % list.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? list.length - 1
                        : -1;
              if (next >= 0) {
                event.preventDefault();
                setWorkspaceTab(list[next].id);
                document.getElementById(`teacher-tab-${list[next].id}`)?.focus();
              }
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      <div
        id="teacher-panel-overview"
        className="teacher-workspace-panel"
        role="tabpanel"
        aria-labelledby="teacher-tab-overview"
        hidden={workspaceTab !== "overview"}
      >
        <section>
          <div className="page-title compact">
            <span className="eyebrow">班级学习看板</span>
            <h2>教师页面数据概览</h2>
          </div>
          {analyticsError && (
            <div className="inline-error-state" role="alert">
              <span>{analyticsError}</span>
              <button type="button" onClick={loadAnalytics} disabled={analyticsLoading}>
                {analyticsLoading ? "重试中..." : "重新加载"}
              </button>
            </div>
          )}
          <section className="teacher-overview">
            <div className="analytics-grid">
              <AnalyticsCard
                icon={Users}
                label="学生总人数"
                value={analytics.summary.studentCount || 0}
                tone="blue"
              />
              <AnalyticsCard
                icon={TrendingUp}
                label="近7天活跃"
                value={analytics.summary.activeStudents || 0}
                tone="green"
              />
              <AnalyticsCard
                icon={CheckCircle2}
                label="课程完成率"
                value={`${analytics.summary.courseCompletionRate || 0}%`}
                tone="teal"
              />
              <AnalyticsCard
                icon={BookOpen}
                label="资源总数"
                value={analytics.summary.resourceCount || resources.length}
                tone="orange"
              />
              <AnalyticsCard
                icon={Clock3}
                label="待审核作品"
                value={analytics.summary.pendingCount || 0}
                tone="orange"
              />
            </div>
          </section>

          <section className="teacher-insights">
            <div className="analytics-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">学生预警列表</span>
                  <h3>需要关注的学生</h3>
                </div>
                <AlertTriangle size={22} />
              </div>
              <div className="warning-list">
                {analyticsLoading && <p className="muted">正在加载预警数据...</p>}
                {!analyticsLoading && !analytics.warningStudents.length && (
                  <p className="muted">暂无需要预警的学生</p>
                )}
                {analytics.warningStudents.map((student) => (
                  <div className="warning-item" key={student.id}>
                    <div>
                      <strong>{student.name}</strong>
                      <span>{formatWarningReason(student.reason)}</span>
                    </div>
                    <div className="warning-metrics">
                      <span>{student.avgProgress || 0}% 进度</span>
                      <span>{student.inactiveDays || 0} 天未活跃</span>
                      <b className={student.riskLevel === "high" ? "risk-high" : "risk-medium"}>
                        {student.riskLevel === "high" ? "高风险" : "中风险"}
                      </b>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="analytics-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">热门与薄弱</span>
                  <h3>教学关注点</h3>
                </div>
                <BarChart3 size={22} />
              </div>
              <div className="rank-block">
                <h4>热门课程</h4>
                {analytics.popularResources.slice(0, 4).map((item, index) => (
                  <div className="rank-row" key={item.id}>
                    <span>{index + 1}</span>
                    <strong>{item.title}</strong>
                    <em>{item.playCount || 0} 次学习</em>
                  </div>
                ))}
                {!analytics.popularResources.length && <p className="muted">暂无学习数据</p>}
              </div>
              <div className="rank-block">
                <h4>薄弱知识点</h4>
                {analytics.weakNodes.slice(0, 4).map((item, index) => (
                  <div className="rank-row" key={`${item.subject}-${item.node}-${index}`}>
                    <span>{index + 1}</span>
                    <strong>{item.node}</strong>
                    <em>{item.avgProgress || 0}% 平均进度</em>
                  </div>
                ))}
                {!analytics.weakNodes.length && <p className="muted">暂无薄弱知识点数据</p>}
              </div>
            </div>
          </section>
        </section>
        <section className="analytics-panel resource-analysis">
          <div className="panel-head">
            <div>
              <span className="eyebrow">课程资源数据分析</span>
              <h3>每个资源的播放次数、完成率、收藏数、平均学习进度</h3>
            </div>
            <Eye size={22} />
          </div>
          <ResourceStatsTable rows={analytics.resourceStats} loading={analyticsLoading} />
        </section>
      </div>
      <div
        id="teacher-panel-courses"
        className="teacher-workspace-panel"
        role="tabpanel"
        aria-labelledby="teacher-tab-courses"
        hidden={workspaceTab !== "courses"}
      >
        <section className="teacher-layout">
          <section id="teacher-course-editor" className="teacher-course-editor" ref={editorRef}>
            <div className="page-title compact">
              <span className="eyebrow">资源管理</span>
              <h2>{editingId ? "修改课程作品" : "提交视频或文字课程"}</h2>
            </div>
            {resourceNotice && (
              <p className="inline-success-state" role="status">
                {resourceNotice}
              </p>
            )}
            {resourceError && (
              <p className="inline-error-state" role="alert">
                {resourceError}
              </p>
            )}
            <form className="teacher-form" onSubmit={submit} aria-busy={saving}>
              <input
                ref={titleInputRef}
                placeholder="课程或资源标题"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
              <select
                aria-label="课程方向"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              >
                {courseSubjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="video">视频</option>
                <option value="material">学习资料</option>
              </select>
              <select
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
              >
                <option>入门</option>
                <option>进阶</option>
                <option>项目实战</option>
              </select>
              <label className="teacher-stage-select">
                学习阶段
                <select
                  aria-label="课程学习阶段"
                  value={form.learningStage}
                  onChange={(e) => setForm({ ...form, learningStage: e.target.value })}
                >
                  {LEARNING_STAGES.map((stage) => (
                    <option key={stage.code} value={stage.code}>
                      {stage.label}
                    </option>
                  ))}
                </select>
              </label>
              <textarea
                placeholder="内容简介"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <textarea
                className="content-textarea"
                placeholder="文本学习内容，不填则系统自动生成不少于 500 字的学习正文"
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
              {!editingId && (
                <input
                  key={fileInputKey}
                  type="file"
                  accept="video/*,.pdf,.doc,.docx,.ppt,.pptx,.txt"
                  onChange={(e) => setForm({ ...form, file: e.target.files?.[0] })}
                />
              )}
              <button
                className="primary-btn"
                type="submit"
                disabled={saving || deletingId !== null}
              >
                <Plus size={18} />{" "}
                {saving ? "提交中..." : editingId ? "提交重新审核" : "提交管理员审核"}
              </button>
              {editingId && (
                <button type="button" disabled={saving || deletingId !== null} onClick={resetForm}>
                  取消编辑
                </button>
              )}
            </form>
          </section>
        </section>
        {structureCourse && (
          <TeacherCourseEditor
            key={structureCourse.id}
            course={structureCourse}
            onClose={() => setStructureCourse(null)}
            onChanged={() => {
              refreshResources().catch((err) => setResourceError(err.message));
              loadAnalytics();
            }}
          />
        )}
        <section>
          <div className="page-title compact">
            <span className="eyebrow">SUBMISSIONS</span>
            <h2>我的课程作品与审核状态</h2>
          </div>
          <div className="teacher-course-list">
            {resources.slice((submissionPage - 1) * 6, submissionPage * 6).map((item) => (
              <div
                className={`teacher-resource-item${editingId === item.id ? " is-editing" : ""}`}
                key={item.id}
              >
                <div className={`review-status-chip ${item.reviewStatus || "pending"}`}>
                  {item.reviewStatus === "approved"
                    ? "已通过"
                    : item.reviewStatus === "rejected"
                      ? "已驳回"
                      : "审核中"}
                </div>
                <ResourceCard item={item} />
                {item.reviewFeedback && (
                  <p className="teacher-review-feedback">
                    <MessageCircle size={14} />
                    <span>
                      <strong>管理员反馈</strong>
                      {item.reviewFeedback}
                    </span>
                  </p>
                )}
                <div className="teacher-resource-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setStructureCourse({ id: item.id, title: item.title });
                      window.requestAnimationFrame(() =>
                        document
                          .querySelector(".course-structure-editor")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" })
                      );
                    }}
                  >
                    管理章节与资料
                  </button>
                  <button
                    type="button"
                    aria-controls="teacher-course-editor"
                    aria-pressed={editingId === item.id}
                    disabled={saving || deletingId !== null}
                    onClick={() => startEdit(item)}
                  >
                    编辑
                  </button>
                  <button
                    disabled={saving || deletingId !== null}
                    onClick={() => deleteResource(item.id)}
                  >
                    {deletingId === item.id ? "删除中..." : "删除"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
        {resources.length > 6 && (
          <div className="pager-row" aria-label="课程作品分页">
            <button
              type="button"
              disabled={submissionPage <= 1}
              onClick={() => setSubmissionPage((page) => page - 1)}
            >
              上一页
            </button>
            <span>
              {submissionPage} / {Math.ceil(resources.length / 6)} · 共 {resources.length} 门课程
            </span>
            <button
              type="button"
              disabled={submissionPage >= Math.ceil(resources.length / 6)}
              onClick={() => setSubmissionPage((page) => page + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </div>
      <div
        id="teacher-panel-feedback"
        className="teacher-workspace-panel"
        role="tabpanel"
        aria-labelledby="teacher-tab-feedback"
        hidden={workspaceTab !== "feedback"}
      >
        <section className="teacher-feedback-section">
          <div className="page-title compact">
            <span className="eyebrow">STUDENT VOICE</span>
            <h2>学生评价与课程反馈</h2>
            <p>集中查看学生对你所发布课程的评价和问题，及时优化章节内容。</p>
          </div>
          <div className="teacher-feedback-grid">
            <section className="analytics-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">课程评价</span>
                  <h3>最新学生评价</h3>
                </div>
                <Star size={21} />
              </div>
              <div className="teacher-feedback-list">
                {analytics.reviews.map((item) => {
                  const replyKey = `review-${item.id}`;
                  return (
                    <article key={item.id}>
                      <header>
                        <strong>{item.resourceTitle}</strong>
                        <span>
                          {Array.from({ length: 5 }, (_, index) => (
                            <Star
                              key={index}
                              size={12}
                              className={index < item.rating ? "filled" : ""}
                            />
                          ))}
                        </span>
                      </header>
                      <p>{item.content}</p>
                      <small>
                        {item.authorName} · {formatCommunityDate(item.updatedAt)} · 已回复{" "}
                        {item.replyCount || 0} 次
                      </small>
                      <div className="teacher-reply-form">
                        <textarea
                          maxLength={1000}
                          value={replyDrafts[replyKey] || ""}
                          onChange={(event) =>
                            setReplyDrafts((current) => ({
                              ...current,
                              [replyKey]: event.target.value
                            }))
                          }
                          placeholder="回复这条课程评价…"
                        />
                        <button
                          type="button"
                          disabled={
                            !String(replyDrafts[replyKey] || "").trim() || Boolean(replyingKey)
                          }
                          onClick={() => submitTeacherReply("review", item)}
                        >
                          {replyingKey === replyKey ? "发送中…" : "回复"}
                          <Send size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
                {!analytics.reviews.length && <p className="muted">暂时没有学生评价。</p>}
              </div>
            </section>
            <section className="analytics-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">课程问答</span>
                  <h3>学生最近提出的问题</h3>
                </div>
                <MessageCircle size={21} />
              </div>
              <div className="teacher-feedback-list">
                {analytics.questions.map((item) => {
                  const replyKey = `question-${item.id}`;
                  return (
                    <article key={item.id}>
                      <header>
                        <strong>{item.resourceTitle}</strong>
                        <span>{item.answerCount || 0} 条讨论</span>
                      </header>
                      <p>{item.content}</p>
                      <small>
                        {item.authorName} · {formatCommunityDate(item.createdAt)} · 教师回复{" "}
                        {item.replyCount || 0} 次
                      </small>
                      <div className="teacher-reply-form">
                        <textarea
                          maxLength={1000}
                          value={replyDrafts[replyKey] || ""}
                          onChange={(event) =>
                            setReplyDrafts((current) => ({
                              ...current,
                              [replyKey]: event.target.value
                            }))
                          }
                          placeholder="回复学生问题…"
                        />
                        <button
                          type="button"
                          disabled={
                            !String(replyDrafts[replyKey] || "").trim() || Boolean(replyingKey)
                          }
                          onClick={() => submitTeacherReply("question", item)}
                        >
                          {replyingKey === replyKey ? "发送中…" : "回复"}
                          <Send size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
                {!analytics.questions.length && <p className="muted">暂时没有课程问题。</p>}
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
