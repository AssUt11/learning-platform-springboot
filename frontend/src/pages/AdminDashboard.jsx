import { useState, useEffect, useRef } from "react";
import { api, formatCommunityDate } from "../utils/viewHelpers";
import {
  Users,
  GraduationCap,
  Clock3,
  Video,
  MessageCircle,
  Eye,
  Wrench,
  ShieldCheck,
  AlertTriangle
} from "lucide-react";

import AdminCommunityPanel from "../components/AdminCommunityPanel";
import AdminReviewQueue from "../components/AdminReviewQueue";
import AdminCourseTable from "../components/AdminCourseTable";
import AdminCoursePreview from "../components/AdminCoursePreview";
import { SegmentedTabs, WorkspaceDialog, useWorkspaceFeedback, useWorkspaceTab } from "../components/WorkspaceUI";
import "../teaching-workspace.css";

export default function AdminDashboard() {
  const [data, setData] = useState({
    summary: {},
    pendingResources: [],
    resources: [],
    reviews: [],
    questions: [],
    health: {},
    auditLogs: []
  });
  const [activeTab, setActiveTab] = useWorkspaceTab(["review", "content", "community", "maintenance"], "review", "learning_admin_active_tab");
  const { toast, confirm, feedback } = useWorkspaceFeedback();
  const [previewCourse, setPreviewCourse] = useState(null), [revision, setRevision] = useState(0);
  const requestVersion = useRef(0);
  const [validation, setValidation] = useState(null), [validationError, setValidationError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  const loadDashboard = async (quiet = false) => {
    const version = ++requestVersion.current;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await api("/admin/dashboard?overviewOnly=true");
      if (version !== requestVersion.current) return;
      setData({
        summary: result.summary || {},
        pendingResources: result.pendingResources || [],
        resources: result.resources || [],
        reviews: result.reviews || [],
        questions: result.questions || [],
        health: result.health || {},
        auditLogs: result.auditLogs || []
      });
    } catch (loadError) {
      if (version === requestVersion.current) setError(loadError?.message || "管理数据加载失败");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    return () => { requestVersion.current++; };
  }, []);
  useEffect(() => {
    if (activeTab !== "maintenance") return;
    const controller = new AbortController(); setValidationError("");
    api("/admin/content-validation", { signal: controller.signal }).then(setValidation).catch(err => { if (!controller.signal.aborted) setValidationError(err.message); });
    return () => controller.abort();
  }, [activeTab, revision]);

  const runAction = async (key, requestAction, successMessage, confirmation) => {
    if (busyAction) return;
    if (confirmation && !await confirm(confirmation)) return;
    setBusyAction(key);
    setError("");
    try {
      const result = await requestAction();
      toast(result?.detail || successMessage);
      setRevision(value => value + 1);
      await loadDashboard(true);
    } catch (actionError) {
      setError(actionError?.message || "操作失败，请稍后重试");
    } finally {
      setBusyAction("");
    }
  };

  const tabs = [
    { id: "review", label: "内容审核", count: loading ? null : data.summary.pendingCount ?? data.pendingResources.length },
    { id: "content", label: "课程与视频", count: loading ? null : data.summary.resourceCount ?? data.resources.length },
    { id: "community", label: "评论与问答", count: loading ? null : Number(data.summary.reviewCount || 0) + Number(data.summary.questionCount || 0) },
    { id: "maintenance", label: "站点维护", count: data.health.publicCourseIssueCount || 0 }
  ];

  return (
    <main className="content admin-dashboard">
      <section className="admin-hero">
        <div>
          <h1>管理控制台</h1>
        </div>
        <div className="admin-live-status">
          <strong>{loading ? "—" : data.summary.pendingCount ?? 0}</strong>
          <small>项内容等待处理</small>
        </div>
      </section>

      {error && (
        <div className="inline-error-state" role="alert">
          <span>{error}</span>
          <button onClick={() => loadDashboard()}>重新加载</button>
        </div>
      )}

      <section className="admin-summary-grid" aria-busy={loading}>
        <article>
          <Users size={20} />
          <span>学生账户</span>
          <strong>{loading ? "—" : data.summary.studentCount ?? 0}</strong>
        </article>
        <article>
          <GraduationCap size={20} />
          <span>教师账户</span>
          <strong>{loading ? "—" : data.summary.teacherCount ?? 0}</strong>
        </article>
        <article>
          <Clock3 size={20} />
          <span>待审核作品</span>
          <strong>{loading ? "—" : data.summary.pendingCount ?? 0}</strong>
        </article>
        <article>
          <Video size={20} />
          <span>已发布课程</span>
          <strong>{loading ? "—" : data.summary.publishedCount ?? 0}</strong>
        </article>
        <article>
          <MessageCircle size={20} />
          <span>社区内容</span>
          <strong>
            {loading ? "—" : Number(data.summary.reviewCount || 0) + Number(data.summary.questionCount || 0)}
          </strong>
        </article>
      </section>

      <SegmentedTabs prefix="admin" label="管理工作区" tabs={tabs} value={activeTab} onChange={setActiveTab} />
      {loading ? (
        <div className="admin-loading">正在同步管理数据...</div>
      ) : (
        <section className="admin-workspace">
          {activeTab === "review" && <div id="admin-panel-review" role="tabpanel" aria-labelledby="admin-tab-review"><div className="admin-section-head"><h2>课程审核</h2></div><AdminReviewQueue toast={toast} confirm={confirm} onChanged={() => loadDashboard(true)} /></div>}
          {activeTab === "content" && <div id="admin-panel-content" role="tabpanel" aria-labelledby="admin-tab-content"><div className="admin-section-head"><h2>课程与视频管理</h2></div><AdminCourseTable revision={revision} busy={Boolean(busyAction)} onPreview={setPreviewCourse} onVisibility={item => runAction(`visibility-${item.id}`, () => api(`/admin/resources/${item.id}/visibility`, { method: "POST", body: JSON.stringify({ visible: Number(item.status) !== 1 }) }), Number(item.status) === 1 ? "课程已下架" : "课程已恢复上架", { title: Number(item.status) === 1 ? "下架课程" : "恢复上架", message: `确认${Number(item.status) === 1 ? "下架" : "上架"}《${item.title}》？`, confirmLabel: "确认操作" })} onArchive={item => { const archived = item.lifecycleStatus === "archived"; runAction(`archive-${item.id}`, () => api(`/admin/resources/${item.id}/archive`, { method: "POST", body: JSON.stringify({ archived: !archived, reason: archived ? "" : "管理员在课程内容治理中归档" }) }), archived ? "课程已取消归档，保持下架状态" : "课程已归档并保留历史数据", { title: archived ? "取消课程归档" : "归档课程", message: `确认${archived ? "取消归档" : "归档"}《${item.title}》？\n历史学习数据会保留。`, confirmLabel: "确认操作" }); }} /></div>}

          {activeTab === "community" && <div id="admin-panel-community" role="tabpanel" aria-labelledby="admin-tab-community"><div className="admin-section-head"><h2>评价与问答管理</h2></div><AdminCommunityPanel confirm={confirm} toast={toast} onChanged={() => loadDashboard(true)} /></div>}

          {activeTab === "maintenance" && (
            <div id="admin-panel-maintenance" role="tabpanel" aria-labelledby="admin-tab-maintenance">
              <div className="admin-section-head">
                <div>
                  <h2>站点检查</h2>
                </div>
                <button
                  className="admin-repair-button"
                  disabled={!!busyAction}
                  onClick={() =>
                    runAction(
                      "repair",
                      () => api("/admin/repair", { method: "POST" }),
                      "站点数据检查与修复已完成"
                    )
                  }
                >
                  <Wrench size={16} />
                  {busyAction === "repair" ? "修复中..." : "运行安全修复"}
                </button>
              </div>
              <div className="admin-health-grid">
                <article>
                  <ShieldCheck size={22} />
                  <span>数据库连接</span>
                  <strong>{data.health.database ? "正常" : "异常"}</strong>
                </article>
                <article>
                  <AlertTriangle size={22} />
                  <span>公开课程问题</span>
                  <strong>{data.health.publicCourseIssueCount || 0}</strong>
                </article>
                <article>
                  <Wrench size={22} />
                  <span>待治理课程</span>
                  <strong>{data.health.incompleteCourseCount || 0}</strong>
                </article>
                <article>
                  <Clock3 size={22} />
                  <span>待审核内容</span>
                  <strong>{data.health.pendingReview || 0}</strong>
                </article>
                <article>
                  <Eye size={22} />
                  <span>归档课程</span>
                  <strong>{data.health.archivedResources || 0}</strong>
                </article>
              </div>
              {validationError && <p role="alert" className="inline-error-state">课程检查加载失败：{validationError}</p>}
              {!!(validation?.governanceIssues || data.health.incompleteCourses)?.length && (
                <div className="admin-audit">
                  <h3>课程内容完整性问题</h3>
                  {(validation?.governanceIssues || data.health.incompleteCourses).map((item) => (
                    <div key={`health-${item.courseId}`}>
                      <span>课程 #{item.courseId}</span>
                      <strong>{item.title}</strong>
                      <small>{(item.reasons || []).join("；")}</small>
                    </div>
                  ))}
                </div>
              )}
              <div className="admin-audit">
                <h3>最近管理操作 <small>最多 30 条</small></h3>
                {data.auditLogs.map((item) => (
                  <div key={item.id}>
                    <span>{item.actionType}</span>
                    <strong>
                      {item.detail || `${item.targetType} #${item.targetId || "system"}`}
                    </strong>
                    <small>
                      {item.adminName} · {formatCommunityDate(item.createdAt)}
                    </small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      {previewCourse && <WorkspaceDialog title={`课程预览 · ${previewCourse.title}`} wide onClose={() => setPreviewCourse(null)}><AdminCoursePreview courseId={previewCourse.id} /></WorkspaceDialog>}
      {feedback}
    </main>
  );
}
