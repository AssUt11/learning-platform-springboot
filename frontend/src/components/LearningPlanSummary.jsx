import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, GitBranch, RefreshCcw, Route } from "lucide-react";
import { getCurrentLearningPlan } from "../api/planning";
import { inferLearningStage, stageLabel } from "../utils/learningStages";

// 学习状态只影响颜色和文案，不改变步骤顺序：路径顺序来自 AI 分析结果。
const STATE_TONES = {
  "学习已完成": "done",
  "建议自测": "untested",
  "优先复习": "alert",
  "继续学习": "active",
  "待学习": "todo",
  "自主练习": "todo",
  "课程已下架": "muted"
};
const STATE_TEXT = {
  "学习已完成": "已完成",
  "建议自测": "待自测",
  "优先复习": "需复习",
  "继续学习": "学习中",
  "待学习": "未开始",
  "自主练习": "自主练习",
  "课程已下架": "课程下架"
};

export default function LearningPlanSummary({ user, setPage }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0);
  const chainRef = useRef(null);
  const activeRef = useRef(null);
  useEffect(() => {
    if (user?.role !== "student") return;
    let active = true;
    getCurrentLearningPlan()
      .then((result) => {
        if (active) {
          setData(result);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [user?.id, reload]);
  const path = data?.path;
  const nodes = path?.nodes || [];
  const next =
    path?.nextAction || nodes.find((node) => Number(node.progressPercent || 0) < 100);
  const nextId = path?.nextAction?.nodeId || next?.id;
  // 步骤多时把「正在进行的那一步」滚到可见区域，避免用户只看到前几步。
  useEffect(() => {
    const chain = chainRef.current;
    const current = activeRef.current;
    if (!chain || !current) return;
    const box = chain.getBoundingClientRect();
    const step = current.getBoundingClientRect();
    if (step.left >= box.left && step.right <= box.right) return;
    chain.scrollLeft += step.left - box.left - (box.width - step.width) / 2;
  }, [path?.pathId, nextId, nodes.length]);
  if (user?.role !== "student") return null;
  const doneCount = nodes.filter((node) => node.learningState === "学习已完成").length;
  const nextIndex = nodes.findIndex((node) => node.id === nextId);
  const nextProgress = Number(nodes[nextIndex]?.progressPercent || 0);
  const progressNote = doneCount
    ? ` · 已完成 ${doneCount} 步`
    : nextIndex >= 0 && nextProgress > 0
      ? ` · 第 ${nextIndex + 1} 步进行中`
      : " · 尚未开始";
  const openNode = (node) => {
    if (!node.courseId) return;
    if (node.id === nextId && next?.lessonId)
      return setPage("learn", { courseId: node.courseId, lessonId: next.lessonId });
    setPage("course", { courseId: node.courseId });
  };
  return (
    <section className="home-learning-plan" aria-label="我的学习计划">
      <div className="home-plan-heading">
        <div>
          <Route size={21} />
          <div>
            <h2>我的学习计划</h2>
          </div>
        </div>
        <button onClick={() => setPage("planning")}>
          {path?.available ? "调整学习目标" : "开始规划"}
          <ArrowRight size={16} />
        </button>
      </div>
      {error ? (
        <div role="alert">
          学习计划暂未加载：{error}
          <button onClick={() => setReload((value) => value + 1)}>
            <RefreshCcw size={15} />
            重试
          </button>
        </div>
      ) : path?.available ? (
        nodes.length ? (
          <>
            <div className="home-plan-chain-head">
              <span>
                共 {nodes.length} 步{progressNote}
              </span>
              <small>虚线箭头表示建议的学习顺序，点步骤可进入对应课程</small>
            </div>
            <ol className="home-plan-chain" ref={chainRef} aria-label={`学习路径，共 ${nodes.length} 步`}>
              {nodes.map((node, index) => {
                const isNext = node.id === nextId;
                const tone = STATE_TONES[node.learningState] || "todo";
                const progress = Math.max(0, Math.min(100, Number(node.progressPercent || 0)));
                const stage = node.stage || inferLearningStage(node.title);
                return (
                  <li key={node.id}>
                    {index > 0 && <span className="home-plan-connector" aria-hidden="true" />}
                    <button
                      type="button"
                      ref={isNext ? activeRef : null}
                      className={`home-plan-step is-${tone}${isNext ? " is-next" : ""}${node.courseId ? "" : " is-muted"}`}
                      aria-current={isNext ? "step" : undefined}
                      onClick={() => openNode(node)}
                      title={node.recommendationReason || node.goal || node.title}
                    >
                      <span className="home-plan-step-top">
                        <i className="home-plan-step-index">{tone === "done" ? <CheckCircle2 size={13} /> : index + 1}</i>
                        <em>{stageLabel(stage)}</em>
                      </span>
                      <strong>{node.title}</strong>
                      <span className="home-plan-step-foot">
                        <span className="home-plan-step-state">
                          {isNext ? "下一步" : STATE_TEXT[node.learningState] || "待学习"}
                        </span>
                        <span className="home-plan-step-percent">{progress}%</span>
                      </span>
                      <span className="home-plan-step-meter" aria-hidden="true">
                        <i style={{ width: `${progress}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {next && (
              <div className="home-plan-next">
                <div>
                  <small>
                    现在进行
                    {nextIndex >= 0 ? ` · 第 ${nextIndex + 1} 步 · ${stageLabel(nodes[nextIndex].stage || inferLearningStage(next.title))}` : ""}
                  </small>
                  <p>{next.reason || "按路径顺序继续未完成课时，学习后通过练习检验理解。"}</p>
                </div>
                <div>
                  <button onClick={() => setPage("graph", { view: "path", pathId: path.pathId })}>
                    <GitBranch size={15} />
                    图谱视图
                  </button>
                  {next?.courseId && (
                    <button
                      className="primary-btn"
                      onClick={() =>
                        setPage(next.lessonId ? "learn" : "course", {
                          courseId: next.courseId,
                          lessonId: next.lessonId
                        })
                      }
                    >
                      继续学习
                      <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <p>{path.summary || "学习路径还没有具体步骤，先调整学习目标再来看看。"}</p>
        )
      ) : (
        <p>用五个简单选择，找到适合你的起点。规划会保留你已经取得的学习进度。</p>
      )}
    </section>
  );
}
