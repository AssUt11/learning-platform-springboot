import { useState, useRef, useEffect } from "react";
import { subjects } from "../utils/catalogData";
import {
  api,
  buildResourceTextContent,
  formatWarningReason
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
  Eye
} from "lucide-react";
import { AnalyticsCard, ResourceStatsTable } from "../components/WorkspaceShared";
import TeacherCourseEditor from "../components/TeacherCourseEditor";
import TeacherCourseTable from "../components/TeacherCourseTable";
import TeacherFeedbackInbox from "../components/TeacherFeedbackInbox";
import { SegmentedTabs, WorkspaceDialog, useWorkspaceFeedback, useWorkspaceTab } from "../components/WorkspaceUI";
import "../teaching-workspace.css";

export default function TeacherDashboard({
  resources,
  setResources,
  setResourceMeta,
  categoryTree = []
}) {
  const [workspaceTab, setWorkspaceTab] = useWorkspaceTab(["courses", "overview", "feedback"], "courses");
  const [courseStatus, setCourseStatus] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [structureCourse, setStructureCourse] = useState(null);
  const { toast, confirm, feedback } = useWorkspaceFeedback();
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
  const [showEditor, setShowEditor] = useState(false);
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
    setResourcesLoading(true);
    try {
    const data = await api("/teacher/resources");
    setResources(data.resources || []);
    setResourceMeta?.({
      page: data.page || 1,
      size: data.size || 12,
      total: data.total || 0,
      totalPages: data.totalPages || 1
    });
    } finally { setResourcesLoading(false); }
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
      setShowEditor(false);
      toast(successMessage);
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
    setShowEditor(true);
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
      titleInputRef.current?.focus({ preventScroll: true });
    });
  };

  const deleteResource = async (item) => {
    const id = item.id;
    if (!id || saving || deletingId !== null) return;
    if (!await confirm({ title: "撤回课程", message: `确认撤回《${item.title}》？\n课程将下架并退回待审核，章节、资料和学习记录会保留。`, confirmLabel: "确认撤回", danger: true })) return;
    setDeletingId(id);
    setResourceNotice("");
    setResourceError("");
    try {
      await api(`/teacher/resources/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      toast("课程已下架并退回待审核");
      try {
        await refreshResources();
      } catch (refreshError) {
        setResourceError(
          `课程已撤回，但列表刷新失败：${refreshError?.message || "请手动刷新"}`
        );
        handleActionError(refreshError, "课程列表刷新失败");
      }
      await loadAnalytics();
    } catch (error) {
      setResourceError(error?.message || "课程撤回失败，请稍后重试");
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
      toast("回复已发送，学生可在课程页面查看。");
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
        <h1>教学工作台</h1>
      </div>
      <section className="teacher-todos" aria-label="教学待办" aria-busy={analyticsLoading || resourcesLoading}>
        <strong>待处理</strong>
        <button type="button" onClick={() => { setCourseStatus("rejected"); setWorkspaceTab("courses"); }}><b>{resourcesLoading ? "—" : resources.filter(item => item.reviewStatus === "rejected").length}</b> 门课程需修改</button>
        <button type="button" onClick={() => { setPendingOnly(true); setWorkspaceTab("feedback"); }}><b>{analyticsLoading ? "—" : analytics.summary.unansweredFeedbackCount ?? [...analytics.reviews, ...analytics.questions].filter(item => !item.replyCount).length}</b> 条互动待回复</button>
        <button type="button" onClick={() => { setWorkspaceTab("overview"); requestAnimationFrame(() => document.getElementById("teacher-student-warnings")?.focus()); }}><b>{analyticsLoading ? "—" : analytics.warningStudents.filter(item => item.riskLevel === "high").length}</b> 名高风险学生</button>
      </section>
      <SegmentedTabs prefix="teacher" label="教学工作区" value={workspaceTab} onChange={setWorkspaceTab} tabs={[{ id: "courses", label: "课程管理" }, { id: "overview", label: "学情与数据" }, { id: "feedback", label: "评价与问答" }]} />
      <div
        id="teacher-panel-overview"
        className="teacher-workspace-panel"
        role="tabpanel"
        aria-labelledby="teacher-tab-overview"
        hidden={workspaceTab !== "overview"}
      >
        <section>
          <div className="page-title compact">
            <h2>学情概览</h2>
          </div>
          {analyticsError && (
            <div className="inline-error-state" role="alert">
              <span>{analyticsError}</span>
              <button type="button" onClick={loadAnalytics} disabled={analyticsLoading}>
                {analyticsLoading ? "重试中..." : "重新加载"}
              </button>
            </div>
          )}
          <section className="teacher-overview" aria-busy={analyticsLoading}>
            <div className="analytics-grid">
              <AnalyticsCard
                icon={Users}
                label="学生总人数"
                value={analyticsLoading ? "—" : analytics.summary.studentCount ?? 0}
                tone="blue"
              />
              <AnalyticsCard
                icon={TrendingUp}
                label="近7天活跃"
                value={analyticsLoading ? "—" : analytics.summary.activeStudents ?? 0}
                tone="green"
              />
              <AnalyticsCard
                icon={CheckCircle2}
                label="课程完成率"
                value={analyticsLoading ? "—" : `${analytics.summary.courseCompletionRate ?? 0}%`}
                tone="teal"
              />
              <AnalyticsCard
                icon={BookOpen}
                label="资源总数"
                value={analyticsLoading ? "—" : analytics.summary.resourceCount ?? resources.length}
                tone="orange"
              />
              <AnalyticsCard
                icon={Clock3}
                label="待审核作品"
                value={analyticsLoading ? "—" : analytics.summary.pendingCount ?? 0}
                tone="orange"
              />
            </div>
          </section>

          <section className="teacher-insights">
            <div className="analytics-panel">
              <div className="panel-head">
                <div>
                  <h3>需要关注的学生</h3>
                </div>
                <AlertTriangle size={22} />
              </div>
              <div id="teacher-student-warnings" tabIndex={-1} className="warning-list">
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
              <h3>课程学习数据</h3>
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
        <section>
          <div className="page-title compact"><h2>我的课程</h2><button className="primary-btn" onClick={() => { resetForm(); setShowEditor(true); requestAnimationFrame(() => titleInputRef.current?.focus()); }}>新建课程</button></div>
          {!showEditor && resourceError && <p className="inline-error-state" role="alert">{resourceError}</p>}
          <TeacherCourseTable resources={resources} loading={resourcesLoading} status={courseStatus} onStatusChange={setCourseStatus} busy={saving || deletingId !== null} onEdit={startEdit} onStructure={item => setStructureCourse({ id: item.id, title: item.title })} onWithdraw={deleteResource} />
        </section>
        {showEditor && <WorkspaceDialog title={editingId ? "修改课程" : "新建课程"} drawer busy={saving} onClose={() => { setShowEditor(false); resetForm(); }}><section className="teacher-layout">
          <section id="teacher-course-editor" className="teacher-course-editor">
<p className="muted">新建或修改课程后需审核发布。</p>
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
                aria-label="课程标题"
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
                aria-label="课程资料类型"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="video">视频</option>
                <option value="material">学习资料</option>
              </select>
              <select
                aria-label="课程难度"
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
                <button type="button" disabled={saving || deletingId !== null} onClick={() => { resetForm(); setShowEditor(false); }}>
                  取消编辑
                </button>
              )}
            </form>
          </section>
        </section></WorkspaceDialog>}
      </div>
      <div
        id="teacher-panel-feedback"
        className="teacher-workspace-panel"
        role="tabpanel"
        aria-labelledby="teacher-tab-feedback"
        hidden={workspaceTab !== "feedback"}
      >
        <div className="page-title compact"><h2>评价与问答</h2></div>
        {analyticsError && <p role="alert" className="inline-error-state">{analyticsError}<button onClick={loadAnalytics}>重新加载</button></p>}
        <TeacherFeedbackInbox reviews={analytics.reviews} questions={analytics.questions} loading={analyticsLoading} drafts={replyDrafts} setDrafts={setReplyDrafts} replyingKey={replyingKey} onReply={submitTeacherReply} pendingOnly={pendingOnly} setPendingOnly={setPendingOnly} />
      </div>
      {structureCourse && <WorkspaceDialog title={`章节与资料 · ${structureCourse.title}`} wide onClose={() => setStructureCourse(null)}><TeacherCourseEditor key={structureCourse.id} course={structureCourse} onClose={() => setStructureCourse(null)} onChanged={() => { refreshResources().catch(err => setResourceError(err.message)); loadAnalytics(); }} /></WorkspaceDialog>}
      {feedback}
    </main>
  );
}
