import { useState, useEffect } from "react";
import { api, formatCommunityDate } from "../utils/viewHelpers";
import {
  Users,
  GraduationCap,
  Clock3,
  Video,
  MessageCircle,
  FileText,
  Eye,
  CheckCircle2,
  CircleX,
  Star,
  Trash2,
  Wrench,
  ShieldCheck,
  AlertTriangle
} from "lucide-react";

export default function AdminDashboard({ setPage }) {
  const [data, setData] = useState({
    summary: {},
    pendingResources: [],
    resources: [],
    reviews: [],
    questions: [],
    health: {},
    auditLogs: []
  });
  const [activeTab, setActiveTab] = useState(() => {
    const storedTab = sessionStorage.getItem("learning_admin_active_tab");
    return ["review", "content", "community", "maintenance"].includes(storedTab)
      ? storedTab
      : "review";
  });
  const [feedbacks, setFeedbacks] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    sessionStorage.setItem("learning_admin_active_tab", activeTab);
  }, [activeTab]);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api("/admin/dashboard");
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
      setError(loadError?.message || "管理数据加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const runAction = async (key, requestAction, successMessage) => {
    if (busyAction) return;
    setBusyAction(key);
    setNotice("");
    setError("");
    try {
      const result = await requestAction();
      setNotice(result?.detail || successMessage);
      await loadDashboard();
    } catch (actionError) {
      setError(actionError?.message || "操作失败，请稍后重试");
    } finally {
      setBusyAction("");
    }
  };

  const reviewResource = (resource, action) => {
    const feedback = String(feedbacks[resource.id] || "").trim();
    if (action === "reject" && !feedback) {
      setError("驳回课程时需要填写明确的修改意见。");
      return;
    }
    runAction(
      `review-${resource.id}`,
      () =>
        api(`/admin/resources/${resource.id}/review`, {
          method: "POST",
          body: JSON.stringify({ action, feedback })
        }),
      action === "approve" ? "课程已审核通过并发布" : "课程已驳回并反馈给教师"
    );
  };

  const tabs = [
    { id: "review", label: "内容审核", count: data.pendingResources.length },
    { id: "content", label: "课程与视频", count: data.resources.length },
    { id: "community", label: "评论与问答", count: data.reviews.length + data.questions.length },
    { id: "maintenance", label: "站点维护", count: data.health.publicCourseIssueCount || 0 }
  ];

  return (
    <main className="content admin-dashboard">
      <section className="admin-hero">
        <div>
          <span className="studio-kicker">ADMIN OPERATIONS</span>
          <h1>内容治理与站点运行中心</h1>
          <p>审核教师作品、管理课程与社区内容，并通过安全检查快速发现和修复常见数据问题。</p>
        </div>
        <div className="admin-live-status">
          <span>
            <i />
            系统运行中
          </span>
          <strong>{data.summary.pendingCount || 0}</strong>
          <small>项内容等待处理</small>
        </div>
      </section>

      {notice && (
        <p className="inline-success-state" role="status">
          {notice}
        </p>
      )}
      {error && (
        <div className="inline-error-state" role="alert">
          <span>{error}</span>
          <button onClick={loadDashboard}>重新加载</button>
        </div>
      )}

      <section className="admin-summary-grid">
        <article>
          <Users size={20} />
          <span>学生账户</span>
          <strong>{data.summary.studentCount || 0}</strong>
        </article>
        <article>
          <GraduationCap size={20} />
          <span>教师账户</span>
          <strong>{data.summary.teacherCount || 0}</strong>
        </article>
        <article>
          <Clock3 size={20} />
          <span>待审核作品</span>
          <strong>{data.summary.pendingCount || 0}</strong>
        </article>
        <article>
          <Video size={20} />
          <span>已发布课程</span>
          <strong>{data.summary.publishedCount || 0}</strong>
        </article>
        <article>
          <MessageCircle size={20} />
          <span>社区内容</span>
          <strong>
            {Number(data.summary.reviewCount || 0) + Number(data.summary.questionCount || 0)}
          </strong>
        </article>
      </section>

      <nav className="admin-tabs">
        {tabs.map((tab) => (
          <button
            className={activeTab === tab.id ? "active" : ""}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            <span>{tab.count}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="admin-loading">正在同步管理数据...</div>
      ) : (
        <section className="admin-workspace">
          {activeTab === "review" && (
            <div>
              <div className="admin-section-head">
                <div>
                  <span className="studio-kicker">REVIEW QUEUE</span>
                  <h2>教师课程投稿审核</h2>
                </div>
                <p>只有审核通过的课程才会进入学生端。</p>
              </div>
              <div className="admin-review-list">
                {data.pendingResources.map((item) => (
                  <article key={item.id}>
                    <div className="admin-resource-icon">
                      {item.type === "video" ? <Video size={23} /> : <FileText size={23} />}
                    </div>
                    <div className="admin-resource-copy">
                      <span>
                        {item.subject} · {item.type === "video" ? "视频课程" : "文字资料"}
                      </span>
                      <h3>{item.title}</h3>
                      <p>
                        提交教师：{item.teacher} · {item.chapterCount || 0} 章 ·{" "}
                        {item.publishedLessonCount || 0}/{item.totalLessonCount || 0} 节 ·{" "}
                        {item.playableVideoCount || 0} 个视频
                      </p>
                      {!item.contentComplete && (
                        <small className="admin-content-warning">
                          {(item.reasons || []).join("；")}
                        </small>
                      )}
                    </div>
                    <textarea
                      value={feedbacks[item.id] || ""}
                      onChange={(event) =>
                        setFeedbacks((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      maxLength={500}
                      placeholder="填写审核意见；驳回时必填"
                    />
                    <div className="admin-review-actions">
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={() => setPage("course", { courseId: item.id })}
                      >
                        <Eye size={15} />
                        预览
                      </button>
                      <button
                        className="approve"
                        disabled={!!busyAction || !item.contentComplete || item.ownershipMissing}
                        onClick={() => reviewResource(item, "approve")}
                      >
                        <CheckCircle2 size={15} />
                        通过并发布
                      </button>
                      <button
                        className="reject"
                        disabled={!!busyAction}
                        onClick={() => reviewResource(item, "reject")}
                      >
                        <CircleX size={15} />
                        驳回修改
                      </button>
                    </div>
                  </article>
                ))}
                {!data.pendingResources.length && (
                  <div className="admin-empty">
                    <CheckCircle2 size={30} />
                    <strong>审核队列已清空</strong>
                    <p>当前没有等待管理员处理的课程作品。</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "content" && (
            <div>
              <div className="admin-section-head">
                <div>
                  <span className="studio-kicker">CONTENT LIBRARY</span>
                  <h2>课程与视频管理</h2>
                </div>
                <p>控制已审核内容是否向学生开放。</p>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>课程资源</th>
                      <th>教师</th>
                      <th>结构</th>
                      <th>视频</th>
                      <th>完整性</th>
                      <th>可见性</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.resources.map((item) => {
                      const archived = item.lifecycleStatus === "archived";
                      return (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.title}</strong>
                            <small>
                              {item.subject} · {item.type === "video" ? "视频" : "文字"}
                            </small>
                          </td>
                          <td>{item.ownershipMissing ? "教师待补充" : item.teacher}</td>
                          <td>
                            {item.chapterCount || 0} 章
                            <small>
                              {item.publishedLessonCount || 0}/{item.totalLessonCount || 0} 节
                            </small>
                          </td>
                          <td>{item.playableVideoCount || 0} 个</td>
                          <td>
                            <span
                              className={`review-status-chip ${item.contentComplete ? "approved" : "rejected"}`}
                            >
                              {item.contentComplete ? "完整" : "不完整"}
                            </span>
                            {!item.contentComplete && (
                              <small title={(item.reasons || []).join("；")}>
                                {(item.reasons || ["内容待补充"])[0]}
                              </small>
                            )}
                          </td>
                          <td>
                            {archived ? "已归档" : Number(item.status) === 1 ? "已上架" : "已下架"}
                            {archived && (
                              <small title={item.archiveReason || "历史课程归档"}>保留数据</small>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              disabled={!!busyAction}
                              onClick={() => setPage("course", { courseId: item.id })}
                            >
                              预览
                            </button>
                            <button
                              disabled={
                                !!busyAction ||
                                archived ||
                                item.reviewStatus !== "approved" ||
                                (Number(item.status) !== 1 &&
                                  (!item.contentComplete || item.ownershipMissing))
                              }
                              onClick={() =>
                                runAction(
                                  `visibility-${item.id}`,
                                  () =>
                                    api(`/admin/resources/${item.id}/visibility`, {
                                      method: "POST",
                                      body: JSON.stringify({ visible: Number(item.status) !== 1 })
                                    }),
                                  Number(item.status) === 1 ? "课程已下架" : "课程已恢复上架"
                                )
                              }
                            >
                              {Number(item.status) === 1 ? "下架" : "恢复"}
                            </button>
                            <button
                              disabled={!!busyAction || Number(item.status) === 1}
                              onClick={() =>
                                runAction(
                                  `archive-${item.id}`,
                                  () =>
                                    api(`/admin/resources/${item.id}/archive`, {
                                      method: "POST",
                                      body: JSON.stringify({
                                        archived: !archived,
                                        reason: archived ? "" : "管理员在课程内容治理中归档"
                                      })
                                    }),
                                  archived
                                    ? "课程已取消归档，保持下架状态"
                                    : "课程已归档并保留历史数据"
                                )
                              }
                            >
                              {archived ? "取消归档" : "归档"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "community" && (
            <div>
              <div className="admin-section-head">
                <div>
                  <span className="studio-kicker">COMMUNITY MODERATION</span>
                  <h2>评价、反馈与问答管理</h2>
                </div>
                <p>清理违规内容，同时保留正常学习反馈。</p>
              </div>
              <div className="admin-community-grid">
                <section>
                  <header>
                    <Star size={18} />
                    <strong>课程评价</strong>
                    <span>{data.reviews.length}</span>
                  </header>
                  {data.reviews.map((item) => (
                    <article key={item.id}>
                      <div>
                        <strong>{item.resourceTitle}</strong>
                        <small>
                          {item.authorName} · {item.rating} 星
                        </small>
                        <p>{item.content}</p>
                      </div>
                      <button
                        title="删除评价"
                        disabled={!!busyAction}
                        onClick={() =>
                          runAction(
                            `review-delete-${item.id}`,
                            () => api(`/admin/reviews/${item.id}`, { method: "DELETE" }),
                            "评价已删除"
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </article>
                  ))}
                </section>
                <section>
                  <header>
                    <MessageCircle size={18} />
                    <strong>课程问答</strong>
                    <span>{data.questions.length}</span>
                  </header>
                  {data.questions.map((item) => (
                    <article key={item.id}>
                      <div>
                        <strong>{item.resourceTitle}</strong>
                        <small>
                          {item.authorName} · {formatCommunityDate(item.createdAt)}
                        </small>
                        <p>{item.content}</p>
                      </div>
                      <button
                        title="删除问题"
                        disabled={!!busyAction}
                        onClick={() =>
                          runAction(
                            `question-delete-${item.id}`,
                            () => api(`/admin/questions/${item.id}`, { method: "DELETE" }),
                            "问题已删除"
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </article>
                  ))}
                </section>
              </div>
            </div>
          )}

          {activeTab === "maintenance" && (
            <div>
              <div className="admin-section-head">
                <div>
                  <span className="studio-kicker">SITE HEALTH</span>
                  <h2>站点检查与快速修复</h2>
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
              {!!data.health.incompleteCourses?.length && (
                <div className="admin-audit">
                  <h3>课程内容完整性问题</h3>
                  {data.health.incompleteCourses.map((item) => (
                    <div key={`health-${item.courseId}`}>
                      <span>课程 #{item.courseId}</span>
                      <strong>{item.title}</strong>
                      <small>{(item.reasons || []).join("；")}</small>
                    </div>
                  ))}
                </div>
              )}
              <div className="admin-audit">
                <h3>最近管理操作</h3>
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
    </main>
  );
}
