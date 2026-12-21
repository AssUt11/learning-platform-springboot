export const routeProgress = node => Math.max(0, Math.min(100, Number(node?.progressPercent) || 0));
export const routeState = node => ({ completed: "done", needs_review: "review", pending_quiz: "quiz", learning: "active", not_started: "todo" }[node?.nodeState] || (routeProgress(node) >= 100 ? "done" : routeProgress(node) > 0 ? "active" : "todo"));
export const routeStateText = (node, state = routeState(node)) => node?.learningState === "课程已下架" ? "暂不可用" : ({ done: "已完成", review: "待巩固", quiz: "待测验", active: "学习中", todo: "未开始" }[state] || "未开始");
export const cleanLearningTitle = value => String(value || "").replace(/【功能演示】\s*/g, "").replace(/与\s*与/g, "与").replace("并发编程与安全与任务", "并发编程、安全与任务").trim();

export function nextLearningAction(path) {
  const nodes = path?.nodes || [], suggested = path?.nextAction;
  const available = node => node?.courseId && node.learningState !== "课程已下架" && routeState(node) !== "done";
  const match = nodes.find(node => String(node.id) === String(suggested?.nodeId ?? suggested?.id));
  if (available(match)) {
    const sameCourse = !suggested.courseId || String(suggested.courseId) === String(match.courseId);
    return {
      ...match, nodeId: match.id,
      lessonId: match.lessonId || (sameCourse && suggested.lessonId) || match.nextLessonId,
      lessonTitle: sameCourse ? suggested.lessonTitle : undefined,
      reason: (sameCourse && suggested.reason) || match.recommendationReason
    };
  }
  const next = nodes.find(available);
  return next ? { ...next, nodeId: next.id, reason: next.recommendationReason } : null;
}

// Keep every original edge and node order. Modules are balanced windows of at most seven steps.
export function learningRouteModules(nodes) {
  const count = Math.ceil(nodes.length / 7), groups = [];
  let offset = 0;
  for (let index = 0; index < count; index++) {
    const size = Math.ceil((nodes.length - offset) / (count - index));
    const items = nodes.slice(offset, offset + size);
    const subjects = [...new Set(items.map(node => node.subject).filter(Boolean))];
    const stages = [...new Set(items.map(node => node.stage).filter(Boolean))];
    const stageName = { foundation: "基础课程", intermediate: "核心课程", advanced: "进阶实践" }[stages[0]];
    groups.push({ id: items[0].id, items, offset, label: subjects.length ? subjects.slice(0, 2).join(" · ") + (subjects.length > 2 ? "等" : "") : stages.length === 1 ? stageName || "学习模块" : "学习模块" });
    offset += size;
  }
  return groups;
}

export function remainingRouteWeeks(nodes, dailyMinutes) {
  const pending = nodes.filter(node => routeState(node) !== "done");
  if (!(Number(dailyMinutes) > 0) || !pending.length || pending.some(node => !(Number(node.estimatedMinutes) > 0))) return null;
  const minutes = pending.reduce((total, node) => total + Number(node.estimatedMinutes) * (1 - routeProgress(node) / 100), 0);
  return Math.max(1, Math.ceil(minutes / Number(dailyMinutes) / 7));
}
