import GraphHierarchyList from "./GraphHierarchyList";

// Collapse any mutually dependent topics before assigning columns. Catalogue order
// only orders peers; it never creates a prerequisite relation.
function topicLevels(topics, relations) {
  const ids = new Set(topics.map(topic => topic.id));
  const outgoing = new Map(topics.map(topic => [topic.id, []]));
  relations.forEach(edge => { if (ids.has(edge.source) && ids.has(edge.target) && edge.source !== edge.target) outgoing.get(edge.source).push(edge.target); });
  const indices = new Map(), low = new Map(), stack = [], pending = new Set(), groups = [];
  function visit(id) {
    indices.set(id, indices.size); low.set(id, indices.get(id)); stack.push(id); pending.add(id);
    outgoing.get(id).forEach(target => {
      if (!indices.has(target)) { visit(target); low.set(id, Math.min(low.get(id), low.get(target))); }
      else if (pending.has(target)) low.set(id, Math.min(low.get(id), indices.get(target)));
    });
    if (low.get(id) !== indices.get(id)) return;
    const group = [];
    let member;
    do { member = stack.pop(); pending.delete(member); group.push(member); } while (member !== id);
    groups.push(group);
  }
  topics.forEach(topic => { if (!indices.has(topic.id)) visit(topic.id); });
  const groupById = new Map(groups.flatMap((group, index) => group.map(id => [id, index])));
  const cache = new Map();
  const level = index => {
    if (cache.has(index)) return cache.get(index);
    const parents = relations.filter(edge => groupById.get(edge.target) === index && groupById.has(edge.source) && groupById.get(edge.source) !== index);
    const result = parents.reduce((depth, edge) => Math.max(depth, level(groupById.get(edge.source)) + 1), 0);
    cache.set(index, result);
    return result;
  };
  return new Map(topics.map(topic => [topic.id, level(groupById.get(topic.id))]));
}

const stateStyle = state => state === "mastered" ? "completed" : ["learning", "learned"].includes(state) ? "in-progress" : state;

export default function CurriculumHierarchyList({ course, topics, allTopics, relations, active, lessons, states, onSelect, onOpenCourse, onOpenLesson }) {
  const rootId = `course:${course.courseId}`;
  const levels = topicLevels(topics, relations);
  const ids = new Set(topics.map(topic => topic.id));
  const edges = relations.filter(edge => edge.source !== edge.target && ids.has(edge.source) && ids.has(edge.target)).map(edge => ({ ...edge, type: "prerequisite" }));
  const columns = [{ id: "root", kind: "root", label: "当前课程", items: [{ id: rootId, node: { type: "course", course }, title: course.title, progress: course.progressPercent, status: "课程完成进度" }] }];
  const maxLevel = Math.max(0, ...levels.values());
  for (let level = 0; level <= maxLevel; level += 1) {
    const peers = topics.filter(topic => levels.get(topic.id) === level);
    columns.push({ id: `topics-${level}`, kind: "knowledge", label: level === 0 ? "知识点" : "后续知识", message: "暂无符合条件的知识点", items: peers.map(topic => {
      const parents = relations.filter(edge => edge.target === topic.id).map(edge => allTopics.find(item => item.id === edge.source)?.title).filter(Boolean);
      if (level === 0 && topic.courseIds.some(id => String(id) === String(course.courseId))) edges.push({ source: rootId, target: topic.id, type: "coverage" });
      return { id: topic.id, node: { type: "topic", topic }, title: topic.title, progress: topic.progressPercent, state: stateStyle(topic.state), status: states[topic.state], detail: parents.length ? `先修：${parents.join("、")}` : "", relation: [states[topic.state], parents.length ? `先修：${parents.join("、")}` : ""].filter(Boolean).join("；") };
    }) });
  }
  if (active && ids.has(active.id)) {
    columns.push({ id: `lessons:${active.id}`, kind: "course", label: "对应课时", message: "此知识点尚未关联可学课时", items: lessons.map(lesson => {
      const id = `lesson:${lesson.lessonId}`;
      edges.push({ source: active.id, target: id, type: "lesson", course: true });
      return { id, node: { type: "lesson", lesson }, title: lesson.title, progress: lesson.progressPercent, state: lesson.completed ? "completed" : lesson.progressPercent > 0 ? "in-progress" : "not_started", status: lesson.completed ? "已完成" : "待学习", detail: `${lesson.courseTitle} / ${lesson.chapterTitle}` };
    }) });
  }
  const trail = new Set([rootId, active?.id]);
  let changed;
  do {
    changed = false;
    edges.forEach(edge => { if (trail.has(edge.target) && !trail.has(edge.source)) { trail.add(edge.source); changed = true; } });
  } while (changed);

  return <GraphHierarchyList columns={columns} relations={edges} selectedId={active?.id} trail={trail} autoReveal={false} onSelect={node => {
    if (node.type === "lesson") onOpenLesson(node.lesson);
    else if (node.type === "course") onOpenCourse(node.course);
    else onSelect(node.topic);
  }} />;
}
