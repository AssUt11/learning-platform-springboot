import { ArrowRight, Route } from "lucide-react";

export default function LearningPathPlannerEntry({ hasPath, onPlan }) {
  return <section className="path-planner-entry" aria-labelledby="path-planner-entry-title">
    <h2 id="path-planner-entry-title"><Route size={21} aria-hidden="true" />AI 学习路径规划</h2>
    <div className="path-planner-entry-actions">
      <button type="button" onClick={onPlan}>{hasPath ? "调整并重新规划" : "开始规划学习路径"}<ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  </section>;
}
