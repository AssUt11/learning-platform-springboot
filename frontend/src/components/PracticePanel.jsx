import { modelDisplayName } from "../utils/aiModels";
import { useEffect, useRef, useState } from "react";
import { Brain, CheckCircle2, RefreshCcw } from "lucide-react";
import request from "../utils/request";
import GenerationStatus from "./GenerationStatus";
import AIModelSelector from "./AIModelSelector";

function assessmentSelectionKey(courseId) {
  try { return `learning_assessment_selection_${JSON.parse(localStorage.getItem("learning_user") || "null")?.id || "guest"}_${courseId}`; } catch { return `learning_assessment_selection_guest_${courseId}`; }
}

function LessonReinforcementAction({ quiz, base, onReinforce }) {
  const [review, setReview] = useState(null);
  useEffect(() => {
    if (quiz.score === 100) return;
    const controller = new AbortController();
    request(`${base}/reinforcement`, { signal: controller.signal })
      .then(state => {
        if (!controller.signal.aborted && state?.sourceQuizId === quiz.quizId) setReview(state);
      })
      .catch(() => {
        // The original result remains usable if the follow-up summary cannot be read.
      });
    return () => controller.abort();
  }, [base, quiz.quizId, quiz.score]);
  const completed = quiz.score === 100 || review?.eligible === false;
  const topics = review?.knowledgePoints ?? quiz.wrongKnowledgePoints;
  return <>
    <p>{completed ? "本次无待强化知识点" : topics?.length ? `本次待强化：${topics.join("、")}` : "可根据本次错题继续强化。"}</p>
    <button type="button" className="primary-btn" data-action="primary" disabled={completed} onClick={onReinforce}>开始强化练习</button>
  </>;
}

export default function PracticePanel({ courseId, lessonId, setPage, courseAssessment = false, progressVersion = 0, sectionId, embedded = false, reinforcement = false, allowSmartMode = true, onResult, onReinforce }) {
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [assessment, setAssessment] = useState(null);
  const [difficulty, setDifficulty] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [mode, setMode] = useState("lesson");
  const [smartPlan, setSmartPlan] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const [questionCount, setQuestionCount] = useState(12);
  const [focusQuestion, setFocusQuestion] = useState("");
  const [assessmentSelection, setAssessmentSelection] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(assessmentSelectionKey(courseId)) || "null");
      return { mode: saved?.mode === "adaptive" ? "adaptive" : "normal", chapterId: saved?.chapterId || "" };
    } catch { return { mode: "normal", chapterId: "" }; }
  });
  const [chapters, setChapters] = useState([]);
  const assessmentMode = assessmentSelection.mode;
  const chapterId = assessmentSelection.chapterId;
  useEffect(() => {
    if (courseAssessment) localStorage.setItem(assessmentSelectionKey(courseId), JSON.stringify(assessmentSelection));
  }, [courseId, courseAssessment, assessmentSelection]);
  const quizIdRef = useRef(null);
  const resultCallback = useRef(onResult); resultCallback.current = onResult;
  const scopeRef = useRef("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const smartMode = !courseAssessment && !reinforcement && mode === "smart";
  const base = courseAssessment ? `/practice/courses/${courseId}/assessment` : reinforcement ? `/practice/courses/${courseId}/lessons/${lessonId}/reinforcement` : smartMode ? `/practice/courses/${courseId}/smart` : `/practice/courses/${courseId}/lessons/${lessonId}`;
  const assessmentQuery = new URLSearchParams({ mode: assessmentMode });
  if (chapterId) assessmentQuery.set("chapterId", chapterId);
  const latestUrl = courseAssessment ? `${base}?${assessmentQuery}` : reinforcement ? base : `${base}/latest`;
  const requestScope = courseAssessment ? latestUrl : base;
  const restore = (data) => {
    setQuiz(data?.available ? data : null);
    const samePendingQuiz = data?.quizId && data.quizId === quizIdRef.current && !data.submitted;
    setAnswers(current => samePendingQuiz ? current : data?.answers || []);
    quizIdRef.current = data?.available ? data.quizId : null;
    if (!courseAssessment && !reinforcement && !smartMode) resultCallback.current?.(data?.available ? data : null);
  };
  useEffect(() => {
    let active = true;
    let timer;
    if (scopeRef.current !== requestScope) {
      scopeRef.current = requestScope;
      quizIdRef.current = null;
      setQuiz(null);
      setAnswers([]);
      setSmartPlan(null);
      setGenerating(false);
      setBusy("");
      setDifficulty("");
    }
    setLoading(true);
    setError("");
    const load = () =>
      request(latestUrl)
        .then((data) => {
          if (!active) return;
          if (reinforcement) {
            setSmartPlan(data);
            restore(data?.quiz);
          } else if (smartMode) {
            setSmartPlan(data?.personalization || null);
            restore(data?.quiz);
          } else if (courseAssessment) {
            setAssessment(data);
            if (data?.chapters) setChapters(data.chapters);
            restore(data?.quiz);
            if (data?.quiz?.available && !data.quiz.submitted) {
              if (data.quiz.questions?.length >= 10) setQuestionCount(data.quiz.questions.length);
              setDifficulty(data.quiz.difficulty || "");
              setFocusQuestion(data.quiz.personalization?.questionFocus || "");
            }
            if (data?.generation && ["queued", "running", "failed"].includes(data.generation.status)) {
              setQuestionCount(data.generation.questionCount || 12);
              setFocusQuestion(data.generation.focusQuestion || "");
            }
          } else restore(data);
          setGenerating(Boolean(data?.generating));
          if (data?.generating) timer = window.setTimeout(load, 3000);
        })
        .catch((err) => {
          if (active) setError(err.message);
          if (active && generating) timer = window.setTimeout(load, 5000);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [requestScope, progressVersion, loadVersion]);
  const perform = async (action) => {
    if (busy || (action === "generate" && modelStatus?.available === false) || (action === "retry" && modelStatus?.id === assessment?.generation?.modelId && modelStatus?.available === false)) return;
    const requestedScope = requestScope;
    const valid = () => mounted.current && scopeRef.current === requestedScope;
    setBusy(action);
    setError("");
    try {
      const data = await request(
        action === "generate" ? `${base}/generate` : action === "retry" ? `${base}/generations/${assessment.generation.id}/retry` : `/practice/${quiz.quizId}/submit`,
        {
          method: "POST",
          ...(action === "submit" ? { body: JSON.stringify({ answers }) } : courseAssessment && action === "generate" ? { body: JSON.stringify({ difficulty: difficulty || assessment?.nextDifficulty, questionCount, focusQuestion: focusQuestion.trim(), chapterId: chapterId ? Number(chapterId) : null, mode: assessmentMode }) } : {}),
          timeout: 180000
        }
      );
      if (valid()) {
        if (courseAssessment && data?.generation) {
          setAssessment(current => ({ ...current, generation: data.generation }));
          setGenerating(Boolean(data.generating));
          restore(null);
          setLoadVersion(value => value + 1);
        } else restore(data);
        if (action === "submit") window.dispatchEvent(new Event("learning:progress-changed"));
        if (courseAssessment || smartMode || reinforcement) {
          // Keep the saved result visible even if refreshing the stage summary fails.
          const state = await request(latestUrl);
          if (valid()) {
            if (reinforcement) setSmartPlan(state);
            else if (smartMode) setSmartPlan(state?.personalization || null);
            else { setAssessment(state); setDifficulty(""); }
          }
        }
      }
    } catch (err) {
      if (valid()) setError(err.message || "练习请求失败。");
    } finally {
      if (valid()) setBusy("");
    }
  };
  const generation = courseAssessment ? assessment?.generation : null;
  const profile = reinforcement ? null : courseAssessment && (!quiz || generating) ? generation?.personalization : smartMode && (!quiz || quiz.submitted) ? smartPlan : quiz?.personalization;
  const pendingQuiz = quiz && !quiz.submitted;
  return (
    <section id={sectionId || (courseAssessment ? "course-assessment" : undefined)} tabIndex={courseAssessment || sectionId ? -1 : undefined} className={`practice-panel${courseAssessment ? " course-assessment-panel" : ""}`} aria-label={reinforcement ? "强化练习" : courseAssessment ? "AI 课程测试" : "AI 课后练习"} aria-busy={Boolean(busy)}>
      <header>
        {!embedded && <div>
          <h2><Brain size={19} /> {reinforcement ? "强化练习" : courseAssessment ? "AI 课程测试" : "测验题目"}</h2>
          {courseAssessment && <span className="assessment-sequence">基础 / 巩固 / 进阶 · 难度自选</span>}
        </div>}
        <button
          disabled={loading || Boolean(busy) || generating || modelStatus?.available === false || (reinforcement && !smartPlan?.eligible) || (courseAssessment && !assessment?.unlocked) || (smartMode && !smartPlan?.eligible)}
          onClick={() => perform("generate")}
        >
          <RefreshCcw size={16} />
          {busy === "generate" || generating ? "正在生成…" : reinforcement ? quiz && !quiz.submitted ? "继续本轮强化" : "按本节错题生成强化练习" : courseAssessment ? quiz && !quiz.submitted ? "继续本次测试" : `向 AI 索要${difficulty || assessment?.nextDifficulty || "基础"}题` : smartMode ? quiz && !quiz.submitted ? "继续本轮练习" : "生成个性化练习" : quiz ? "重新出题" : "生成课时练习"}
        </button>
      </header>
      <div className="ai-feature-modelbar"><AIModelSelector compact disabled={Boolean(busy) || generating} onStatusChange={setModelStatus} /></div>
      {courseAssessment && <>
      <div className="practice-mode-switch" role="group" aria-label="出题方式">
        <button type="button" aria-pressed={assessmentMode === "normal"} disabled={Boolean(busy) || generating} onClick={() => setAssessmentSelection(current => ({ ...current, mode: "normal" }))}>常规出题</button>
        <button type="button" aria-pressed={assessmentMode === "adaptive"} disabled={Boolean(busy) || generating} onClick={() => setAssessmentSelection(current => ({ ...current, mode: "adaptive" }))}>按学习情况出题</button>
      </div>
      <div className="assessment-request-controls" role="group" aria-label="课程测试出题设置">
        <label>出题范围<select aria-label="出题范围" value={chapterId} disabled={Boolean(busy) || generating} onChange={event => setAssessmentSelection(current => ({ ...current, chapterId: event.target.value }))}><option value="">整门课程</option>{chapters.map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select><small>已学或未学均可练习</small></label>
        <label>每套题量<select aria-label="课程测试题量" value={questionCount} disabled={Boolean(busy) || generating || pendingQuiz} onChange={event => setQuestionCount(Number(event.target.value))}>{[10, 12, 15].map(count => <option value={count} key={count}>{count} 题</option>)}</select></label>
        <label>想加强的问题（可选）<textarea aria-label="想加强的问题" maxLength={600} rows={2} placeholder="例如：我总是分不清继承和多态，希望多练相关应用题。" value={focusQuestion} disabled={Boolean(busy) || generating || pendingQuiz} onChange={event => setFocusQuestion(event.target.value)} /><small>{assessmentMode === "adaptive" ? "结合所选范围的进度、近期作答和提问；没有记录时先做诊断练习。" : "依据所选范围的讲义均衡出题，可补充本次希望考查的内容。"}</small></label>
      </div></>}
      {!courseAssessment && !reinforcement && allowSmartMode && <div className="practice-mode-switch" role="group" aria-label="出题方式">
        <button type="button" aria-pressed={!smartMode} disabled={Boolean(busy) || generating} onClick={() => setMode("lesson")}>当前课时</button>
        <button type="button" aria-pressed={smartMode} disabled={Boolean(busy) || generating} onClick={() => setMode("smart")}>按学习情况</button>
      </div>}
      <p>
        {reinforcement ? "只围绕本节测验尚未巩固的错题知识点出题，完成后更新学习路径和学情报告。" : courseAssessment ? "无需学完整门课程，选择整课或单个章节即可生成 10–15 题。难度可自由选择，整套生成后统一作答，提交后查看成绩、原文依据与解析。" : smartMode ? "结合本课程学习记录、近期答题表现和易错知识点选题。没有学习记录时也可先做基础诊断。" : "根据当前课时文字资料和近期答题情况生成练习，未学或已学都可作答，提交后保存结果。"}
      </p>
      {reinforcement && !loading && smartPlan && <p className="reinforcement-guidance" role="status">{smartPlan.reason}{smartPlan.knowledgePoints?.length > 0 && ` 待强化：${smartPlan.knowledgePoints.join("、")}`}</p>}
      {profile && <section className="practice-personalization" aria-label={profile.mode === "normal" ? "常规出题依据" : "个性化出题依据"}>
        <h3>{smartMode && quiz?.submitted ? "下一轮出题建议" : "本次出题依据"}</h3>
        <p>{profile.reason}</p>
        {profile.eligible && <>
          {profile.mode !== "normal" && <dl>
            <div><dt>已学图文</dt><dd>{profile.studiedTextLessons}/{profile.totalTextLessons} 节</dd></div>
            <div><dt>近期正确率</dt><dd>{profile.recentAccuracy == null ? "尚未测评" : `${profile.recentAccuracy}%`}{profile.recentQuestionCount > 0 && <small>最近 {profile.recentQuestionCount} 题</small>}</dd></div>
            <div><dt>建议难度</dt><dd>{profile.difficulty}</dd></div>
          </dl>}
          {profile.sourceLessonTitle && <p className="practice-focus">重点课时：{profile.sourceLessonTitle}</p>}
          {courseAssessment && <p>{profile.mode !== "normal" && `参考所选范围提问 ${profile.askedQuestionCount || 0} 条 · `}覆盖 {profile.coveredTextLessons || 1} 个有讲义的课时{profile.questionFocus && ` · 本次关注：${profile.questionFocus}`}</p>}
          {profile.weakTopics?.length > 0 && <p>优先复习：{profile.weakTopics.map(topic => `${topic.title}（${topic.accuracy}%）`).join("、")}</p>}
        </>}
      </section>}
      {courseAssessment && assessment && <>
        <p className="assessment-eligibility" role="status">
          {`当前范围：${assessment.scopeLabel || "整门课程"} · 已完成 ${assessment.completedLessons || 0}/${assessment.totalLessons || 0} 个课时，学习进度不限制练习。`}
          {assessment.pendingVideos > 0 && `本课程另有 ${assessment.pendingVideos} 个录播课时等待补充素材，未发布内容不纳入出题范围。`}
        </p>
        <ol className="assessment-stages" aria-label="测试难度进度">
          {(assessment.stages || []).map(stage => <li key={stage.difficulty} className={stage.passed ? "passed" : ""}>
            <button type="button" aria-pressed={(difficulty || assessment.nextDifficulty) === stage.difficulty} disabled={!assessment.unlocked || Boolean(busy) || generating || (quiz && !quiz.submitted)} onClick={() => setDifficulty(stage.difficulty)}>
              <strong>{stage.difficulty}</strong>
              <span>{stage.bestScore != null ? `最高 ${stage.bestScore} 分` : "可直接练习"}</span>
              {stage.passed && <CheckCircle2 size={15} />}
            </button>
          </li>)}
        </ol>
      </>}
      {loading && <p role="status">正在读取已保存的练习…</p>}
      {error && (
        <div className="inline-error-state" role="alert">
          {error}
          <button type="button" disabled={Boolean(busy)} onClick={() => setLoadVersion(value => value + 1)}>重新读取</button>
        </div>
      )}
      {courseAssessment && generation?.status === "failed" && <div className="inline-error-state" role="alert"><span>{generation.error}已通过校验 {generation.completedQuestions}/{generation.questionCount} 题，整套完成后开放作答。续生成沿用 {modelDisplayName(generation.model)}；更换模型可重新生成整套。</span><button type="button" disabled={Boolean(busy) || (modelStatus?.id === generation.modelId && modelStatus?.available === false)} onClick={() => perform("retry")}>继续生成剩余题目</button></div>}
      {courseAssessment && generating && generation && <div className="assessment-generation-progress" role="status"><div><strong>已校验 {generation.completedQuestions}/{generation.questionCount} 题</strong><span>本次模型：{generation.model}</span></div><progress aria-label="课程测试生成进度" value={generation.completedQuestions} max={generation.questionCount} /><p>后台正在生成整套题目，可离开页面后再回来查看。</p></div>}
      {(busy === "generate" || generating) && !(courseAssessment && generating && generation) && (
        <GenerationStatus
          className="practice-thinking"
          label={reinforcement ? "正在根据本节错题出题" : courseAssessment ? "正在生成课程测试" : smartMode ? "正在根据学习情况出题" : "正在生成课时练习"}
          detail={courseAssessment ? "正在结合讲义、学习情况和提问逐题生成并核对，整套完成后自动保存。" : smartMode ? "正在结合讲义、进度和历史答题记录选题，生成后自动保存。" : "模型正在阅读讲义并出题，请稍候。离开后可返回本课时读取已保存的题目。"}
        />
      )}
      {quiz && (
        <>
          {courseAssessment && pendingQuiz && quiz.questions.length < 10 && <p className="assessment-legacy-note" role="note">当前恢复的是此前保存的 {quiz.questions.length} 题测试。提交后即可按 10–15 题生成新的一套。</p>}
          <div className="practice-meta">
            <span>难度：{quiz.difficulty}</span>
            <span>共 {quiz.questions.length} 题</span>
            <span>{courseAssessment ? `范围：${quiz.personalization?.scopeLabel || assessment?.scopeLabel || "整门课程"} · ${(quiz.mode || assessmentMode) === "normal" ? "常规出题" : "按学习情况出题"}` : smartMode ? "范围：本课程学习诊断" : "范围：当前课时"}</span>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              perform("submit");
            }}
          >
            {quiz.questions.map((question, index) => (
              <fieldset key={`${quiz.quizId}-${index}`} disabled={quiz.submitted || Boolean(busy) || (courseAssessment && !assessment?.unlocked)}>
                <legend>
                  {index + 1}. {question.stem}
                </legend>
                {question.sourceLessonTitle && <p className="practice-question-source">考查课时：{question.sourceLessonTitle}</p>}
                {quiz.submitted && question.knowledgePoints?.length > 0 && <p className="practice-question-source">对应知识点：{question.knowledgePoints.join("、")}</p>}
                {question.options.map((option, value) => (
                  <label className="practice-option" key={value}>
                    <input
                      type="radio"
                      name={`question-${quiz.quizId}-${index}`}
                      checked={answers[index] === value}
                      required
                      onChange={() =>
                        setAnswers((current) => {
                          const next = [...current];
                          next[index] = value;
                          return next;
                        })
                      }
                    />
                    {String.fromCharCode(65 + value)}. {option}
                  </label>
                ))}
                {quiz.submitted && (
                  <p className="practice-explanation">
                    <strong>
                      {answers[index] === question.answer ? "回答正确" : "需要巩固"} · 正确答案{" "}
                      {String.fromCharCode(65 + question.answer)}
                    </strong>
                    <br />
                    {question.explanation}
                    {question.reference && (
                      <>
                        <br />
                        讲义依据：{question.reference}
                      </>
                    )}
                  </p>
                )}
              </fieldset>
            ))}
            {!quiz.submitted && (
              <button className="primary-btn" data-action="primary" disabled={Boolean(busy) || (courseAssessment && !assessment?.unlocked)} type="submit">
                {busy === "submit" ? "正在保存…" : "提交并查看解析"}
              </button>
            )}
          </form>
          {quiz.submitted && (
            <div className="practice-result" role="status">
              <CheckCircle2 size={22} />
              <div>
                <strong>本次自测 {quiz.score} 分 · 已保存</strong>
                {(courseAssessment || embedded) && <p>
                  {courseAssessment ? quiz.score >= 80 ? quiz.difficulty === "进阶" ? "已通过进阶测试，可以继续索题巩固。" : "本次表现良好，可以选择更高难度或其他章节。" : "建议结合解析巩固，也可选择其他难度继续练习。" : quiz.score < 60
                    ? "建议重新阅读本课时并做基础练习。"
                    : quiz.score < 80
                      ? "建议继续巩固，再尝试进阶内容。"
                      : "本次表现良好，可以结合课程进度继续学习。"}
                </p>}
                {!courseAssessment && !reinforcement && !smartMode && (
                  onReinforce
                    ? <LessonReinforcementAction key={quiz.quizId} quiz={quiz} base={base} onReinforce={onReinforce} />
                    : <button onClick={() => setPage("quiz", { courseId, lessonId })}>查看本节测验与强化练习</button>
                )}
                {embedded && <button onClick={() => setPage("learning")}>查看更新后的学习路径</button>}
                <button onClick={() => setPage("report")}>查看本次测验的学情分析</button>
              </div>
            </div>
          )}
        </>
      )}
      <small>
        AI 生成的题目和解析可能有误，请结合教师讲解核对。出题需要文字摘要或配套讲义。
      </small>
    </section>
  );
}
