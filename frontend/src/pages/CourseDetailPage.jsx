import { useState, useRef, useEffect } from "react";
import {
  getCourseCommunity,
  getCourseDetail,
  addCourseQuestion,
  addCourseNote,
  deleteCourseNote,
  submitCourseReview
} from "../api/course";
import {
  buildResourceTextContent,
  api,
  lessonMinutes,
  formatCommunityDate
} from "../utils/viewHelpers";
import { getLessonPlayback, getCourseLearningProgress } from "../api/learning";
import { handleActionError } from "../utils/auth";
import CourseLoading from "../components/CourseLoading";
import {
  FileText,
  BookOpen,
  GitBranch,
  MessageCircle,
  NotebookPen,
  Star,
  ArrowRight,
  Clock3,
  Users,
  BarChart3,
  CheckCircle2,
  RefreshCcw,
  PlayCircle,
  ChevronDown,
  Send
} from "lucide-react";
import CourseVideo from "../components/CourseVideo";
import CourseKnowledgeBridge from "../components/CourseKnowledgeBridge";
import CourseCover, { CourseArtworkCredit } from "../components/CourseCover";
import CourseCardPreview from "../components/CourseCardPreview";

export default function CourseDetailPage({
  courseId,
  user,
  fallbackCourse,
  setResources,
  setPage,
  setSelectedSubject
}) {
  const [course, setCourse] = useState(fallbackCourse || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailReload, setDetailReload] = useState(0);
  const [activeTab, setActiveTab] = useState("chapters");
  const courseNavRef = useRef(null);
  const [community, setCommunity] = useState({
    questions: [],
    notes: [],
    reviews: [],
    replies: [],
    reviewSummary: {}
  });
  const [questionText, setQuestionText] = useState("");
  const [noteDraft, setNoteDraft] = useState({ lessonTitle: "课程总览", content: "" });
  const [reviewDraft, setReviewDraft] = useState({ rating: 5, content: "" });
  const [busyAction, setBusyAction] = useState("");
  const [notice, setNotice] = useState("");
  const [learningPlayer, setLearningPlayer] = useState({
    open: false,
    lesson: null,
    status: "idle",
    videoUrl: null,
    assetId: null,
    reasonCode: null
  });
  const learningVideoRef = useRef(null);
  const playbackAbortRef = useRef(null);
  const playbackRequestRef = useRef(0);

  const loadCommunity = async () => {
    if (!courseId) return;
    try {
      const data = await getCourseCommunity(courseId);
      setCommunity({
        questions: Array.isArray(data.questions) ? data.questions : [],
        notes: Array.isArray(data.notes) ? data.notes : [],
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
        replies: Array.isArray(data.replies) ? data.replies : [],
        reviewSummary: data.reviewSummary || {}
      });
    } catch {
      setCommunity({ questions: [], notes: [], reviews: [], replies: [], reviewSummary: {} });
    }
  };

  useEffect(() => {
    if (!courseId) {
      setError("没有找到要打开的课程。");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    let cancelled = false;
    Promise.allSettled([getCourseDetail(courseId), getCourseCommunity(courseId)])
      .then(([detailResult, communityResult]) => {
        if (cancelled) return;
        if (detailResult.status === "fulfilled") {
          setCourse(detailResult.value);
        } else {
          setError(detailResult.reason?.message || "课程详情加载失败");
        }
        if (communityResult.status === "fulfilled") {
          const data = communityResult.value || {};
          setCommunity({
            questions: Array.isArray(data.questions) ? data.questions : [],
            notes: Array.isArray(data.notes) ? data.notes : [],
            reviews: Array.isArray(data.reviews) ? data.reviews : [],
            replies: Array.isArray(data.replies) ? data.replies : [],
            reviewSummary: data.reviewSummary || {}
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, detailReload]);

  const outline = course?.outline || {};
  const chapters = Array.isArray(outline.chapters) ? outline.chapters : [];
  const knowledgeNodes = Array.isArray(course?.knowledgeNodes)
    ? course.knowledgeNodes.slice(0, 6)
    : [];
  const progress = Math.max(0, Math.min(Number(course?.progress || 0), 100));
  const totalLessons = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  const averageRating = Number(community.reviewSummary?.averageRating || 0);
  const adminPreview = user?.role === "admin";
  const courseStudyText =
    learningPlayer.lesson?.contentText ||
    course?.content ||
    buildResourceTextContent(course || fallbackCourse || {});
  const activeLessonType = learningPlayer.lesson?.lessonType || null;
  const activeLessonResourceUrl =
    activeLessonType === "video"
      ? learningPlayer.videoUrl
      : learningPlayer.lesson?.playbackUrl || null;

  const clearCurrentVideo = () => {
    const video = learningVideoRef.current;
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
  };

  const cancelPlaybackRequest = () => {
    playbackRequestRef.current += 1;
    playbackAbortRef.current?.abort();
    playbackAbortRef.current = null;
  };

  const closeLearning = () => {
    cancelPlaybackRequest();
    clearCurrentVideo();
    setLearningPlayer({
      open: false,
      lesson: null,
      status: "idle",
      videoUrl: null,
      assetId: null,
      reasonCode: null
    });
  };

  useEffect(
    () => () => {
      playbackAbortRef.current?.abort();
      clearCurrentVideo();
    },
    []
  );

  useEffect(() => {
    if (!learningPlayer.open) return;
    const frame = requestAnimationFrame(() => {
      document
        .getElementById("course-player")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [learningPlayer.open, learningPlayer.lesson?.title]);

  const openLearning = async (lesson = null) => {
    if (!course?.id) return;
    const selectedLesson = lesson || chapters[0]?.lessons?.[0];
    if (!selectedLesson) {
      setNotice("这门课程还没有可学习的真实课时，请等待教师完善目录。");
      return;
    }
    if (!adminPreview) {
      setPage("learn", { courseId: course.id, lessonId: selectedLesson.id });
      return;
    }
    cancelPlaybackRequest();
    clearCurrentVideo();
    const requestId = playbackRequestRef.current;
    const controller = new AbortController();
    playbackAbortRef.current = controller;
    setNotice("");
    setActiveTab("chapters");
    setLearningPlayer({
      open: true,
      lesson: selectedLesson,
      status: selectedLesson.lessonType === "video" ? "loading" : "ready",
      videoUrl: null,
      assetId: null,
      reasonCode: null
    });
    if (selectedLesson.lessonType !== "video") {
      playbackAbortRef.current = null;
      setNotice("课程学习区已打开，可以开始学习本课时内容。");
      return;
    }
    try {
      const playback = await getLessonPlayback(course.id, selectedLesson.id, {
        signal: controller.signal
      });
      if (
        requestId !== playbackRequestRef.current ||
        Number(playback.lessonId) !== Number(selectedLesson.id)
      )
        return;
      playbackAbortRef.current = null;
      if (playback.playable && playback.videoUrl) {
        setLearningPlayer({
          open: true,
          lesson: selectedLesson,
          status: "playable",
          videoUrl: playback.videoUrl,
          assetId: playback.assetId,
          reasonCode: null
        });
        setNotice("本课时独立视频已打开。");
        return;
      }
      const status = playback.reasonCode === "ASSET_NOT_READY" ? "processing" : "unavailable";
      setLearningPlayer({
        open: true,
        lesson: selectedLesson,
        status,
        videoUrl: null,
        assetId: null,
        reasonCode: playback.reasonCode
      });
      setNotice(
        playback.reasonCode === "ASSET_NOT_READY" ? "视频正在处理中。" : "本课时暂无视频。"
      );
    } catch (playbackError) {
      if (playbackError?.code === "ERR_CANCELED" || requestId !== playbackRequestRef.current)
        return;
      playbackAbortRef.current = null;
      clearCurrentVideo();
      setLearningPlayer({
        open: true,
        lesson: selectedLesson,
        status: "error",
        videoUrl: null,
        assetId: null,
        reasonCode: "PLAYBACK_REQUEST_FAILED"
      });
      setNotice(playbackError?.message || "课时视频加载失败，请重试。");
    }
  };

  const startLearning = async () => {
    if (!course?.id || loading || busyAction) return;
    setBusyAction("learning");
    try {
      if (adminPreview) {
        await openLearning(null);
        return;
      }
      const courseProgress = await getCourseLearningProgress(course.id);
      const allLessons = chapters.flatMap((chapter) => chapter.lessons || []);
      const resumeLesson = allLessons.find(
        (item) => Number(item.id) === Number(courseProgress.lastLessonId)
      );
      await openLearning(resumeLesson || null);
    } catch (actionError) {
      handleActionError(actionError, "打开学习页失败");
    } finally {
      setBusyAction("");
    }
  };

  const completeLearning = async () => {
    if (!course?.id || busyAction) return;
    if (adminPreview) {
      setNotice("管理员预览不会写入学习进度。");
      return;
    }
    setBusyAction("complete-learning");
    try {
      await api("/learning/records", {
        method: "POST",
        body: JSON.stringify({ resourceId: course.id, progress: 100 })
      });
      setCourse((current) => ({ ...current, progress: 100 }));
      setResources((items) =>
        items.map((item) =>
          Number(item.id) === Number(course.id) ? { ...item, progress: 100 } : item
        )
      );
      setNotice("本课程已标记完成，学习进度更新为 100%。");
    } catch (actionError) {
      handleActionError(actionError, "课程完成状态保存失败");
    } finally {
      setBusyAction("");
    }
  };

  const submitQuestion = async (event) => {
    event.preventDefault();
    const content = questionText.trim();
    if (!content || busyAction) return;
    setBusyAction("question");
    try {
      await addCourseQuestion(courseId, content);
      setQuestionText("");
      await loadCommunity();
    } catch (actionError) {
      handleActionError(actionError, "问题发布失败");
    } finally {
      setBusyAction("");
    }
  };

  const submitNote = async (event) => {
    event.preventDefault();
    if (!noteDraft.content.trim() || busyAction) return;
    setBusyAction("note");
    try {
      await addCourseNote(courseId, noteDraft);
      setNoteDraft((current) => ({ ...current, content: "" }));
      await loadCommunity();
    } catch (actionError) {
      handleActionError(actionError, "笔记保存失败");
    } finally {
      setBusyAction("");
    }
  };

  const removeNote = async (noteId) => {
    if (busyAction) return;
    setBusyAction(`note-${noteId}`);
    try {
      await deleteCourseNote(courseId, noteId);
      await loadCommunity();
    } catch (actionError) {
      handleActionError(actionError, "笔记删除失败");
    } finally {
      setBusyAction("");
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!reviewDraft.content.trim() || busyAction) return;
    setBusyAction("review");
    try {
      await submitCourseReview(courseId, reviewDraft);
      setReviewDraft({ rating: 5, content: "" });
      await loadCommunity();
    } catch (actionError) {
      handleActionError(actionError, "评价提交失败");
    } finally {
      setBusyAction("");
    }
  };

  const openRelatedGraph = () => {
    const subject = course?.directionName || course?.subject || "软件工程";
    setSelectedSubject(subject);
    setPage("graph", { view: "path", courseId: course.id });
  };

  if (loading) {
    return <CourseLoading />;
  }

  if (error || !course) {
    return (
      <main className="course-detail-loading">
        <h2 role="alert">{error || "课程不存在或已下架"}</h2>
        <button onClick={() => setDetailReload((value) => value + 1)}>重新加载</button>
        <button onClick={() => setPage("home")}>返回首页</button>
      </main>
    );
  }

  const tabs = [
    { id: "overview", label: "概览", icon: FileText },
    { id: "chapters", label: "目录", count: totalLessons, icon: BookOpen },
    { id: "graph", label: "知识图谱", icon: GitBranch },
    { id: "questions", label: "问答", count: community.questions.length, icon: MessageCircle },
    { id: "notes", label: "笔记", count: community.notes.length, icon: NotebookPen },
    { id: "reviews", label: "评价", count: community.reviews.length, icon: Star }
  ];
  const previewLesson = chapters
    .flatMap((chapter) => chapter.lessons || [])
    .find((lesson) => lesson.lessonType === "video" && lesson.freePreview && lesson.assetReady);

  return (
    <main className="course-detail-page">
      <section className="course-detail-hero">
        <div className="course-detail-hero-inner">
          <button className="course-back-button" onClick={() => setPage("home")}>
            <ArrowRight size={15} />
            返回课程大厅
          </button>
          <div className="course-hero-layout">
            <div className="course-hero-copy">
              <div className="course-breadcrumb">
                <span>{course.categoryName || "课程"}</span>
                <i />
                {course.directionName || course.subject}
              </div>
              <h1>{course.title}</h1>
              <p>
                {course.description ||
                  `围绕 ${course.subject} 的核心能力组织章节、练习与知识关系，帮助你从理解走向独立实践。`}
              </p>
              <div className="course-hero-meta">
                <span>
                  <Clock3 size={17} />
                  {Math.ceil(
                    Number(outline.totalDurationSeconds || course.minutes * 60 || 0) / 60
                  )}{" "}
                  分钟
                </span>
                <span>
                  <Users size={17} />
                  {course.learnerCount || 0} 人学习
                </span>
                <span>
                  <Star size={17} />
                  {averageRating ? averageRating.toFixed(1) : "暂无评分"}
                </span>
                <span>
                  <BarChart3 size={17} />
                  {course.difficulty || course.level || "入门"}
                </span>
              </div>
              <div className="course-hero-footer">
                <div className="course-instructor">
                  <span>{String(course.teacher || "平台讲师").slice(0, 1)}</span>
                  <div>
                    <strong>{course.teacher || "平台讲师"}</strong>
                    <small>{course.directionName || course.subject} 课程讲师</small>
                  </div>
                </div>
                <div className="course-detail-actions">
                  <button
                    type="button"
                    className="course-detail-start"
                    onClick={startLearning}
                    disabled={!!busyAction}
                  >
                    {busyAction === "learning"
                      ? "正在打开…"
                      : progress > 0
                        ? "继续学习"
                        : "开始学习"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("chapters");
                      courseNavRef.current?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <BookOpen size={16} aria-hidden="true" />
                    查看课程目录
                  </button>
                  <button type="button" className="course-detail-map" onClick={openRelatedGraph}>
                    <GitBranch size={16} aria-hidden="true" />
                    查看本课程图谱
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <nav ref={courseNavRef} className="course-tabbar" aria-label="课程内容导航">
        <div>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                className={activeTab === tab.id ? "active" : ""}
                aria-pressed={activeTab === tab.id}
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={17} />
                {tab.label}
                {tab.count != null && <span>{tab.count}</span>}
              </button>
            );
          })}
        </div>
      </nav>

      <section
        className={`course-detail-content${activeTab === "graph" ? " has-course-map" : ""}`}
        id="course-content"
      >
        <div className="course-content-main">
          {notice && (
            <p className="course-notice">
              <CheckCircle2 size={16} />
              {notice}
            </p>
          )}

          {learningPlayer.open && (
            <section className="course-learning-player" id="course-player" aria-label="课程学习区">
              <header>
                <div>
                  <span>NOW LEARNING</span>
                  <h2>{learningPlayer.lesson?.title || "课程导学"}</h2>
                </div>
                <button type="button" onClick={closeLearning}>
                  收起学习区
                </button>
              </header>
              {activeLessonType === "video" && learningPlayer.status === "loading" ? (
                <div className="course-player-empty">
                  <RefreshCcw size={46} />
                  <div>
                    <strong>正在加载当前课时视频</strong>
                    <p>切换课时后不会继续显示上一课时内容。</p>
                  </div>
                </div>
              ) : activeLessonType === "video" &&
                learningPlayer.status === "playable" &&
                activeLessonResourceUrl ? (
                <CourseVideo
                  ref={learningVideoRef}
                  key={`${learningPlayer.lesson?.id}-${learningPlayer.assetId}`}
                  src={activeLessonResourceUrl}
                  title={learningPlayer.lesson?.title || course.title}
                  autoPlay
                />
              ) : activeLessonType === "video" ? (
                <div className="course-player-empty">
                  <PlayCircle size={54} />
                  <div>
                    <strong>
                      {learningPlayer.status === "processing"
                        ? "视频正在处理中"
                        : learningPlayer.status === "error"
                          ? "课时视频加载失败"
                          : "本课时暂无视频"}
                    </strong>
                    <p>每个课时只读取自己绑定的视频，不会重复播放其他课时的视频。</p>
                    {learningPlayer.status === "error" && (
                      <button type="button" onClick={() => openLearning(learningPlayer.lesson)}>
                        重新加载
                      </button>
                    )}
                  </div>
                </div>
              ) : activeLessonType === "document" && activeLessonResourceUrl ? (
                <div className="course-player-empty">
                  <FileText size={48} />
                  <div>
                    <strong>本课时为文档学习</strong>
                    <p>
                      <a href={activeLessonResourceUrl} target="_blank" rel="noreferrer">
                        打开课程文档
                      </a>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="course-reading-label">
                  <BookOpen size={20} />
                  <span>
                    {activeLessonType === "exercise" ? "练习课时" : "图文课程 · 阅读学习"}
                  </span>
                </div>
              )}
              {activeLessonType !== "video" && activeLessonType !== "document" && (
                <article className="course-reading-content">
                  {courseStudyText
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((paragraph, index) => (
                      <p key={`course-reading-${index}`}>{paragraph}</p>
                    ))}
                </article>
              )}
              <footer>
                <span>
                  <Clock3 size={15} />
                  本节约 {lessonMinutes(learningPlayer.lesson)} 分钟
                </span>
                <button
                  type="button"
                  onClick={completeLearning}
                  disabled={busyAction === "complete-learning" || adminPreview}
                >
                  {adminPreview
                    ? "管理员预览"
                    : busyAction === "complete-learning"
                      ? "保存中..."
                      : progress >= 100
                        ? "课程已完成"
                        : "完成本课"}
                  <CheckCircle2 size={16} />
                </button>
              </footer>
            </section>
          )}

          {activeTab === "overview" && (
            <section className="course-overview-card" aria-label="课程概览">
              <h2>课程概览</h2>
              {course.description && <p>{course.description}</p>}
              <dl className="course-overview-facts">
                <div>
                  <dt>章节</dt>
                  <dd>{chapters.length} 章</dd>
                </div>
                <div>
                  <dt>课时</dt>
                  <dd>{totalLessons} 节</dd>
                </div>
                <div>
                  <dt>学习进度</dt>
                  <dd>{progress}%</dd>
                </div>
              </dl>
              {knowledgeNodes.length > 0 && (
                <div className="course-side-nodes">
                  {knowledgeNodes.map((node, index) => (
                    <button
                      type="button"
                      key={node.id || node.name || index}
                      onClick={() => setActiveTab("graph")}
                    >
                      {node.name || node.title}
                      <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          {activeTab === "chapters" && (
            <>
              <div className="course-section-heading">
                <div>
                  <span className="studio-kicker">CURRICULUM</span>
                  <h2>课程章节</h2>
                </div>
                <span>
                  {chapters.length} 章 · {totalLessons} 节
                </span>
              </div>
              <div className="curriculum-list">
                {chapters.map((chapter, chapterIndex) => (
                  <details key={chapter.id} open={chapterIndex === 0 ? true : undefined}>
                    <summary>
                      <span>0{chapterIndex + 1}</span>
                      <div>
                        <strong>{chapter.title}</strong>
                        <small>{chapter.description}</small>
                      </div>
                      <ChevronDown size={18} />
                    </summary>
                    <div className="lesson-list">
                      {chapter.lessons.map((lesson) => (
                        <button
                          key={lesson.id || lesson.title}
                          onClick={() => openLearning(lesson)}
                        >
                          <span>
                            {lesson.lessonType === "video" ? (
                              <PlayCircle size={18} />
                            ) : lesson.lessonType === "document" ? (
                              <FileText size={18} />
                            ) : (
                              <BookOpen size={18} />
                            )}
                            {lesson.title}
                          </span>
                          <small>
                            {lesson.lessonType === "video"
                              ? "视频"
                              : lesson.lessonType === "exercise"
                                ? "练习"
                                : "图文"}
                            {" · "}
                            {lessonMinutes(lesson)} 分钟
                            {lesson.assetReady === false &&
                              (lesson.lessonType === "video" ? " · 待上传" : " · 待配置")}
                          </small>
                        </button>
                      ))}
                    </div>
                  </details>
                ))}
                {!chapters.length && (
                  <p className="empty-state-react">教师尚未发布课程目录，暂时没有可学习的课时。</p>
                )}
              </div>
            </>
          )}

          {activeTab === "questions" && (
            <section className="community-panel">
              <div className="course-section-heading">
                <div>
                  <span className="studio-kicker">COURSE Q&A</span>
                  <h2>课程问答</h2>
                </div>
                <span>围绕课程内容进行讨论</span>
              </div>
              <form className="community-composer" onSubmit={submitQuestion}>
                <textarea
                  value={questionText}
                  onChange={(event) => setQuestionText(event.target.value)}
                  maxLength={500}
                  placeholder="描述你在学习中遇到的问题，清晰的问题更容易获得有效回答。"
                />
                <div>
                  <small>{questionText.length}/500</small>
                  <button disabled={!questionText.trim() || busyAction === "question"}>
                    {busyAction === "question" ? "发布中..." : "发布问题"}
                    <Send size={15} />
                  </button>
                </div>
              </form>
              <div className="community-list">
                {community.questions.map((item) => (
                  <article key={item.id}>
                    <span className="community-avatar">
                      {String(item.authorName || "学").slice(0, 1)}
                    </span>
                    <div>
                      <header>
                        <strong>{item.authorName || "课程学员"}</strong>
                        <small>{formatCommunityDate(item.createdAt)}</small>
                      </header>
                      <p>{item.content}</p>
                      <footer>
                        <MessageCircle size={14} />
                        {item.answerCount || 0} 条教师回复
                      </footer>
                      {community.replies
                        .filter(
                          (reply) =>
                            reply.targetType === "question" &&
                            Number(reply.targetId) === Number(item.id)
                        )
                        .map((reply) => (
                          <div className="teacher-reply" key={reply.id}>
                            <strong>{reply.teacherName || "课程教师"} 回复</strong>
                            <p>{reply.content}</p>
                            <small>{formatCommunityDate(reply.createdAt)}</small>
                          </div>
                        ))}
                    </div>
                  </article>
                ))}
                {!community.questions.length && (
                  <div className="community-empty">
                    <MessageCircle size={28} />
                    <strong>还没有课程问题</strong>
                    <p>成为第一个提出高质量问题的学习者。</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "notes" && (
            <section className="community-panel">
              <div className="course-section-heading">
                <div>
                  <span className="studio-kicker">PRIVATE NOTES</span>
                  <h2>我的课程笔记</h2>
                </div>
                <span>仅自己可见</span>
              </div>
              <form className="community-composer note-composer" onSubmit={submitNote}>
                <select
                  value={noteDraft.lessonTitle}
                  onChange={(event) =>
                    setNoteDraft((current) => ({ ...current, lessonTitle: event.target.value }))
                  }
                >
                  <option>课程总览</option>
                  {chapters
                    .flatMap((chapter) => chapter.lessons)
                    .map((lesson) => (
                      <option key={lesson.title}>{lesson.title}</option>
                    ))}
                </select>
                <textarea
                  value={noteDraft.content}
                  onChange={(event) =>
                    setNoteDraft((current) => ({ ...current, content: event.target.value }))
                  }
                  maxLength={3000}
                  placeholder="记录关键概念、代码思路或还需要验证的问题..."
                />
                <div>
                  <small>{noteDraft.content.length}/3000</small>
                  <button disabled={!noteDraft.content.trim() || busyAction === "note"}>
                    {busyAction === "note" ? "保存中..." : "保存笔记"}
                    <NotebookPen size={15} />
                  </button>
                </div>
              </form>
              <div className="note-list">
                {community.notes.map((item) => (
                  <article key={item.id}>
                    <header>
                      <span>{item.lessonTitle || "课程总览"}</span>
                      <small>{formatCommunityDate(item.updatedAt || item.createdAt)}</small>
                    </header>
                    <p>{item.content}</p>
                    <button
                      onClick={() => removeNote(item.id)}
                      disabled={busyAction === `note-${item.id}`}
                    >
                      删除
                    </button>
                  </article>
                ))}
                {!community.notes.length && (
                  <div className="community-empty">
                    <NotebookPen size={28} />
                    <strong>开始记录第一条笔记</strong>
                    <p>笔记会与你的账号绑定，在下次学习时继续使用。</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "reviews" && (
            <section className="community-panel">
              <div className="course-section-heading">
                <div>
                  <span className="studio-kicker">COURSE REVIEWS</span>
                  <h2>课程评价</h2>
                </div>
                <span>{community.reviewSummary?.reviewCount || 0} 位学习者参与</span>
              </div>
              <div className="review-summary">
                <strong>{averageRating ? averageRating.toFixed(1) : "—"}</strong>
                <div>
                  <span>
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Star
                        key={value}
                        size={18}
                        className={value <= Math.round(averageRating) ? "filled" : ""}
                      />
                    ))}
                  </span>
                  <p>{averageRating ? "来自真实学习记录的评价" : "等待第一条课程评价"}</p>
                </div>
              </div>
              <form className="community-composer review-composer" onSubmit={submitReview}>
                <div className="rating-picker">
                  <span>我的评分</span>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      type="button"
                      key={value}
                      className={value <= reviewDraft.rating ? "active" : ""}
                      onClick={() => setReviewDraft((current) => ({ ...current, rating: value }))}
                    >
                      <Star size={20} />
                    </button>
                  ))}
                </div>
                <textarea
                  value={reviewDraft.content}
                  onChange={(event) =>
                    setReviewDraft((current) => ({ ...current, content: event.target.value }))
                  }
                  maxLength={1000}
                  placeholder="分享课程最有价值的部分，以及你希望继续改进的地方。"
                />
                <div>
                  <small>{reviewDraft.content.length}/1000</small>
                  <button disabled={!reviewDraft.content.trim() || busyAction === "review"}>
                    {busyAction === "review" ? "提交中..." : "提交评价"}
                    <Send size={15} />
                  </button>
                </div>
              </form>
              <div className="community-list review-list">
                {community.reviews.map((item) => (
                  <article key={item.id}>
                    <span className="community-avatar">
                      {String(item.authorName || "学").slice(0, 1)}
                    </span>
                    <div>
                      <header>
                        <strong>{item.authorName || "课程学员"}</strong>
                        <span>
                          {Array.from({ length: 5 }, (_, index) => (
                            <Star
                              key={index}
                              size={13}
                              className={index < item.rating ? "filled" : ""}
                            />
                          ))}
                        </span>
                        <small>{formatCommunityDate(item.updatedAt || item.createdAt)}</small>
                      </header>
                      <p>{item.content}</p>
                      {community.replies
                        .filter(
                          (reply) =>
                            reply.targetType === "review" &&
                            Number(reply.targetId) === Number(item.id)
                        )
                        .map((reply) => (
                          <div className="teacher-reply" key={reply.id}>
                            <strong>{reply.teacherName || "课程教师"} 回复</strong>
                            <p>{reply.content}</p>
                            <small>{formatCommunityDate(reply.createdAt)}</small>
                          </div>
                        ))}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeTab === "graph" && (
            <CourseKnowledgeBridge courseId={course.id} setPage={setPage} expanded />
          )}
        </div>

        {activeTab !== "graph" && (
          <aside className="course-content-side">
            <div className="course-enroll-card">
              <button
                type="button"
                className="course-enroll-visual"
                onClick={() => (previewLesson ? openLearning(previewLesson) : startLearning())}
                disabled={loading || !!busyAction}
                aria-label={previewLesson ? `试看：${previewLesson.title}` : "打开课程学习资料"}
              >
                <span className="course-detail-preview-media course-cover-artwork">
                  <CourseCover item={course} variant="detail" showBadge={false} />
                  {previewLesson && (
                    <CourseCardPreview
                      item={{
                        id: course.id,
                        title: previewLesson.title,
                        previewLessonId: previewLesson.id,
                        previewVideoTemporary:
                          course.previewLessonId === previewLesson.id &&
                          course.previewVideoTemporary
                      }}
                    />
                  )}
                </span>
                <span className="course-media-action">
                  {previewLesson ? (
                    <PlayCircle size={18} aria-hidden="true" />
                  ) : (
                    <BookOpen size={18} aria-hidden="true" />
                  )}
                  {previewLesson ? `试看 · ${previewLesson.title}` : "打开课程课时"}
                </span>
              </button>
              <div className="course-enroll-body">
                <div className="course-enroll-progress">
                  <span>
                    <b style={{ width: `${progress}%` }} />
                  </span>
                  <strong>{progress}%</strong>
                </div>
                <p>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  学习进度 · {chapters.length} 章 · {totalLessons} 节
                </p>
                <CourseArtworkCredit />
              </div>
            </div>
          </aside>
        )}
      </section>
    </main>
  );
}
