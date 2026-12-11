import { ALL_CATEGORIES_LABEL, findCategoryByPath } from "./catalogData";
import { knowledgeStatusLabel } from "./knowledgeProgress";

const pathId = path => `hierarchy:${JSON.stringify(path)}`;

// Classification edges describe ownership. Course edges use published lesson mappings.
export function knowledgeHierarchy({ tree, path, viewport, graph, nodeProgress, rootProgress, active, courseTargets, openingCourse, courseTargetNotice, keyword }) {
  const columns = [], trail = new Set(), ids = new Map();
  const item = (node, parentId, progress = nodeProgress(node, node.path || path)) => ({
    id: node.id, node, parentId, title: node.label, progress: progress.progress,
    state: progress.status, status: knowledgeStatusLabel(progress.status)
  });
  const root = { id: pathId([]), label: ALL_CATEGORIES_LABEL, type: "root", path: [], hierarchyPath: [] };
  columns.push({ id: "root", kind: "root", items: [item(root, undefined, rootProgress)] });
  let selectedId = root.id;
  if (path.length) trail.add(root.id);
  let parentId = root.id;
  for (let depth = 0; depth < Math.min(path.length + 1, 2); depth++) {
    const parentPath = path.slice(0, depth);
    const children = depth === 0 ? tree : findCategoryByPath(parentPath, tree)?.children || [];
    const text = path.length === depth ? keyword.trim().toLowerCase() : "";
    const items = children.filter(child => !text || child.label.toLowerCase().includes(text)).map(child => {
      const childPath = [...parentPath, child.label];
      const node = { id: pathId(childPath), label: child.label, type: depth ? "direction" : "category", path: childPath, hierarchyPath: childPath };
      if (path[depth] === child.label) {
        selectedId = node.id;
        if (path.length > depth + 1) trail.add(node.id);
      }
      return item(node, parentId);
    });
    columns.push({ id: depth ? "directions" : "categories", kind: depth ? "direction" : "category", label: depth ? "学习方向" : "一级大类", items });
    if (!path[depth]) break;
    parentId = pathId(path.slice(0, depth + 1));
  }
  if (path.length >= 2) {
    const stages = graph.nodes.filter(node => node.type === "stage");
    if (stages.length) {
      columns.push({ id: "stages", kind: "stage", label: "学习阶段", items: stages.map(node => {
        ids.set(node.id, node.id);
        if (viewport.nodes[0]?.id === node.id) selectedId = node.id;
        return item(node, parentId);
      }) });
    }
    const topics = viewport.nodes.filter(node => ["knowledge", "point"].includes(node.type) || (node.type === "root" && path.length >= 3));
    if (topics.length) columns.push({ id: "topics", kind: "knowledge", label: "知识小类", items: topics.map(node => {
      ids.set(node.id, node.id);
      return item(node, ids.get(node.parentId) || parentId);
    }) });
    else if (keyword.trim()) columns.push({ id: "topics", kind: "knowledge", label: "知识小类", items: [], message: "没有匹配的知识点，可调整搜索或筛选条件。" });
    if (topics.some(node => node.id === active?.id)) selectedId = active.id;
    if (topics.some(node => node.id === active?.id) && (openingCourse || courseTargetNotice)) {
      trail.add(active.id);
      const matches = courseTargets?.nodeId === active.id ? courseTargets.items : [];
      const courses = new Map();
      for (const match of matches) {
        if (!courses.has(String(match.courseId))) courses.set(String(match.courseId), match);
      }
      columns.push({ id: `courses:${active.id}`, kind: "course", label: "关联课程", items: [...courses.values()].map(match => ({
        id: `course:${match.courseId}`, parentId: active.id, title: match.courseTitle,
        detail: match.chapterTitle || match.lessonTitle,
        node: { type: "course", courseId: match.courseId, lessonId: match.lessonId },
        relation: "课程课时覆盖该知识点"
      })), message: openingCourse ? "正在查找关联课程…" : matches.length ? "" : courseTargetNotice,
      action: !openingCourse && !matches.length ? courseTargets ? { label: "查看方向课程", node: { hierarchyCatalog: true, path } } : { label: "重试", node: active } : null });
    }
  }
  const nodes = columns.flatMap(column => column.items);
  const byId = new Map(nodes.map(node => [node.id, node]));
  let current = byId.get(selectedId);
  while (current?.parentId && !trail.has(current.parentId)) {
    trail.add(current.parentId);
    current = byId.get(current.parentId);
  }
  return { columns, selectedId, trail };
}
