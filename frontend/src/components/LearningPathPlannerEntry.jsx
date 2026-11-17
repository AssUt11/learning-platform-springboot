import { ArrowRight, Route } from "lucide-react";

export default function LearningPathPlannerEntry({ hasPath, onPlan }) {
  return <section className="path-planner-entry" aria-labelledby="path-planner-entry-title">
    <h2 id="path-planner-entry-title"><Route size={21} aria-hidden="true" />AI 学习路径规划</h2>
    <p>设置学习方向、基础、目标、起点和每日时间，AI 结合课程与知识图谱，为你安排学习顺序。</p>
    <div className="path-planner-entry-actions">
      <button type="button" onClick={onPlan}>{hasPath ? "调整并重新规划" : "开始规划学习路径"}<ArrowRight size={16} aria-hidden="true" /></button>
      <span>5 项设置 · 先预览后采用</span>
    </div>
  </section>;
}
