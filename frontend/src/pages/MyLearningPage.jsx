import { useState, useEffect } from "react";
import { api, formatLearningDate } from "../utils/viewHelpers";
import { getResumeLearning, getCourseLearningProgress } from "../api/learning";
import {
  BookOpen,
  CheckCircle2,
  TrendingUp,
  Heart,
  BarChart3,
  PlayCircle,
  FileText,
  Route,
  Sparkles,
  Star
} from "lucide-react";
import LearningPlanSummary from "../components/LearningPlanSummary";
import CompactRecordList from "../components/CompactRecordList";
import { AnalyticsCard } from "../components/WorkspaceShared";

export default function MyLearningPage({ user, setPage, setSelectedSubject }) {
  const [learning, setLearning] = useState({
    summary: {},
    subjectProgress: [],
    resourceRecords: [],
    nodeRecords: [],
    favorites: [],
    recentRecords: [],
    resume: null,
    resumeCourse: null
  });
  const [loading, setLoading] = useState(true);
  const [learningError, setLearningError] = useState("");
  const [completingResourceId, setCompletingResourceId] = useState(null);

  const loadLearning = async () => {
    setLoading(true);
    setLearningError("");
    try {
      const [data, resume] = await Promise.all([api("/learning/summary"), getResumeLearning()]);
      let resumeCourse = null;
      if (resume?.available) {
        try {
          resumeCourse = await getCourseLearningProgress(resume.courseId);
        } catch {
          resumeCourse = null;
        }
      }
      setLearning({
        summary: data.summary || {},
        subjectProgress: data.subjectProgress || [],
        resourceRecords: data.resourceRecords || [],
        nodeRecords: data.nodeRecords || [],
        favorites: data.favorites || [],
        recentRecords: data.recentRecords || [],
        resume: resume?.available ? resume : null,
        resumeCourse
      });
    } catch (error) {
      setLearningError(error?.message || "学习数据加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLearning();
  }, []);

  const completeResource = async (resourceId) => {
    if (!resourceId || completingResourceId) return;
    setCompletingResourceId(resourceId);
    setLearningError("");
    try {
      await api("/learning/records", {
        method: "POST",
        body: JSON.stringify({ resourceId, progress: 100 })
      });
      await loadLearning();
    } catch (error) {
      setLearningError(error?.message || "学习进度更新失败，请稍后重试");
    } finally {
      setCompletingResourceId(null);
    }
  };

  const openGraph = (subject) => {
    setSelectedSubject(subject || "Java");
    setPage("graph", { view: "catalog" });
  };

  const summary = learning.summary || {};
  const legacyAvgProgress = Number(summary.avgResourceProgress || summary.avgresourceprogress || 0);
  const resumeCourseProgress = Number(learning.resumeCourse?.progressPercent || 0);
  const avgProgress = legacyAvgProgress || resumeCourseProgress;
  const completedCount = Math.max(
    Number(summary.completedResourceCount || summary.completedresourcecount || 0),
    learning.resumeCourse?.progressPercent === 100 ? 1 : 0
  );
  const learnedResourceCount = Math.max(
    Number(summary.learnedResourceCount || summary.learnedresourcecount || 0),
    learning.resume ? 1 : 0
  );
  const learnedNodeCount = Number(summary.learnedNodeCount || summary.learnednodecount || 0);
  const favoriteCount = Number(summary.favoriteCount || summary.favoritecount || 0);
  const showEmptyStates = !loading && !learningError;

  return (
    <main className="content my-learning-page">
      <div className="home-head">
        <div>
          <h1>我的学习</h1>
        </div>
        <button
          className="primary-btn"
          onClick={() => setPage("report")}
        >
          <BarChart3 size={18} />查看学情分析
        </button>
      </div>

      {user?.role === "student" && (
        <LearningPlanSummary user={user} setPage={setPage} />
      )}

      {learningError && (
        <div className="inline-error-state" role="alert">
          <span>{learningError}</span>
          <button type="button" onClick={loadLearning} disabled={loading}>
            {loading ? "重试中..." : "重新加载"}
          </button>
        </div>
      )}

      <section className="learning-overview">
        <AnalyticsCard icon={BookOpen} label="已学资源" value={learnedResourceCount} tone="blue" />
        <AnalyticsCard icon={CheckCircle2} label="已完成资源" value={completedCount} tone="green" />
        <AnalyticsCard icon={TrendingUp} label="平均进度" value={`${avgProgress}%`} tone="teal" />
        <AnalyticsCard icon={Heart} label="收藏资源" value={favoriteCount} tone="orange" />
      </section>

      <section className="learning-layout">
        <div className="learning-main">
          <section className="analytics-panel">
            <div className="panel-head">
              <div>
                <h3>按学习方向统计</h3>
              </div>
              <BarChart3 size={22} />
            </div>
            <div className="subject-progress-list">
              {loading && <p className="muted">正在加载学习进度...</p>}
              {showEmptyStates && !learning.subjectProgress.length && (
                <EmptyLearningState setPage={setPage} />
              )}
              <CompactRecordList items={learning.subjectProgress} label="学习方向" resetKey={user?.id}>
              {(item) => {
                const subject = item.subject || "未分类";
                const progress = Number(item.avgProgress || item.avgprogress || 0);
                return (
                  <button
                    className="subject-progress-row"
                    key={subject}
                    onClick={() => openGraph(subject)}
                  >
                    <div>
                      <strong>{subject}</strong>
                      <span>
                        {item.recordCount || item.recordcount || 0} 条记录 / 完成{" "}
                        {item.completedCount || item.completedcount || 0}
                      </span>
                    </div>
                    <ProgressBar value={progress} />
                  </button>
                );
              }}</CompactRecordList>
            </div>
          </section>

          <section className="analytics-panel">
            <div className="panel-head">
              <div>
                <h3>最近学习过的资源</h3>
              </div>
              <PlayCircle size={22} />
            </div>
            <div className="learning-resource-list">
              {learning.resume && !learning.resourceRecords.length && (
                <article
                  className="learning-resource-row"
                  key={`lesson-progress-${learning.resume.courseId}`}
                >
                  <div className="learning-resource-icon">
                    <PlayCircle size={22} />
                  </div>
                  <div>
                    <strong>{learning.resume.courseTitle}</strong>
                    <small>
                      {learning.resume.lessonTitle} /{" "}
                      {formatLearningDate(learning.resume.lastStudiedAt)}
                    </small>
                  </div>
                  <ProgressBar value={resumeCourseProgress} />
                  <button
                    onClick={() =>
                      setPage("learn", {
                        courseId: learning.resume.courseId,
                        lessonId: learning.resume.lessonId
                      })
                    }
                  >
                    继续学习
                  </button>
                </article>
              )}
              <CompactRecordList items={learning.resourceRecords} label="已学课程" resetKey={user?.id}>
              {(item) => {
                const resourceId = item.resourceId || item.resourceid;
                const progress = Number(item.progress || 0);
                return (
                  <article className="learning-resource-row" key={item.id}>
                    <div className="learning-resource-icon">
                      {item.type === "video" ? <PlayCircle size={22} /> : <FileText size={22} />}
                    </div>
                    <div className="learning-resource-copy">
                      <span>
                        {item.subject} / {item.level}
                      </span>
                      <strong title={item.title}>{item.title}</strong>
                      <small>
                        {item.teacher || "平台教师"} /{" "}
                        {formatLearningDate(item.lastLearnedAt || item.lastlearnedat)}
                      </small>
                    </div>
                    <ProgressBar value={progress} />
                    {item.recordSource === "lessons" ? <button onClick={() => setPage("course", { courseId: resourceId })}>继续学习</button> : <button disabled={Boolean(completingResourceId)} onClick={() => completeResource(resourceId)}>{completingResourceId === resourceId ? "更新中..." : "标记完成"}</button>}
                  </article>
                );
              }}</CompactRecordList>
              {showEmptyStates && !learning.resourceRecords.length && !learning.resume && (
                <p className="muted">暂无已学资源。</p>
              )}
            </div>
          </section>
        </div>

        <aside className="learning-side">
          <section className="analytics-panel learning-activity-card">
            <div className="panel-head">
              <div>
                <h3>最近动态</h3>
              </div>
              <Route size={22} />
            </div>
            <div className="activity-list">
              <CompactRecordList items={learning.recentRecords} label="最近动态" limit={3} resetKey={user?.id}>
              {(item) => (
                <div className="activity-item" key={item.id}>
                  <i
                    className={
                      item.recordType === "resource" ? "activity-resource" : "activity-node"
                    }
                  />
                  <div>
                    <strong title={item.title}>{item.title}</strong>
                    <div className="activity-item-meta"><span>{item.subject} · {item.progress || 0}%</span><time dateTime={item.createdAt || item.createdat} title={formatLearningDate(item.createdAt || item.createdat)}>{formatLearningDate(item.createdAt || item.createdat).slice(5, 16)}</time></div>
                  </div>
                </div>
              )}</CompactRecordList>
              {showEmptyStates && !learning.recentRecords.length && (
                <p className="muted">暂无学习动态。</p>
              )}
            </div>
          </section>

          <section className="analytics-panel">
            <div className="panel-head">
              <div>
                <h3>最近点亮的知识点</h3>
              </div>
              <Sparkles size={22} />
            </div>
            <CompactRecordList items={learning.nodeRecords} label="知识点" className="node-chip-list" resetKey={user?.id}>
              {(item) => (
                <button key={item.id} onClick={() => openGraph(item.subject)}>
                  <strong title={item.knowledgeNode || item.knowledgenode}>{item.knowledgeNode || item.knowledgenode}</strong>
                  <span>
                    {item.subject} / {item.progress || 0}%
                  </span>
                </button>
              )}</CompactRecordList>
              {showEmptyStates && !learning.nodeRecords.length && (
                <p className="muted">还没有知识点学习记录。</p>
              )}
          </section>

          <section className="analytics-panel">
            <div className="panel-head">
              <div>
                <h3>已收藏资源</h3>
              </div>
              <Star size={22} />
            </div>
            <CompactRecordList items={learning.favorites} label="收藏资源" className="favorite-mini-list" resetKey={user?.id}>
              {(item) => (
                <button
                  type="button"
                  className="favorite-mini-row"
                  key={item.id}
                  onClick={() => setPage("course", { courseId: item.id })}
                  aria-label={`查看收藏课程：${item.title}`}
                >
                  <Heart size={16} />
                  <div>
                    <strong title={item.title}>{item.title}</strong>
                    <span>
                      {item.subject} / {item.type === "video" ? "视频" : "资料"}
                    </span>
                  </div>
                </button>
              )}</CompactRecordList>
              {showEmptyStates && !learning.favorites.length && (
                <p className="muted">还没有收藏资源。</p>
              )}
          </section>
        </aside>
      </section>
    </main>
  );
}

export function EmptyLearningState({ setPage }) {
  return (
    <div className="empty-state-react">
      暂无学习记录。
      <button onClick={() => setPage("home")}>去首页</button>
    </div>
  );
}

export function ProgressBar({ value }) {
  const safeValue = Math.max(0, Math.min(Number(value || 0), 100));
  return (
    <div className="learning-progress compact-learning-progress" role="progressbar" aria-label="学习进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safeValue}>
      <span className="compact-learning-progress-track" aria-hidden="true"><i style={{ width: `${safeValue}%` }} /></span>
      <b>{safeValue}%</b>
    </div>
  );
}
