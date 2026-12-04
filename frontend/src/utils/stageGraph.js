import { LEARNING_STAGES, inferLearningStage } from "./learningStages";
import { isExamCategory } from "./courseCategories";

export function graphEdgePath(source, target, aspect = 1) {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  // Match the canvas proportions when trimming the line at each node's border.
  const distance = Math.hypot(dx * aspect, dy);
  const sourceInset = source.edgeInset ?? 0;
  const targetInset = target.edgeInset ?? 0;
  const span = distance - sourceInset - targetInset;
  if (span <= 0) return "";

  const unitX = dx / distance;
  const unitY = dy / distance;
  const startX = source.x + unitX * sourceInset;
  const startY = source.y + unitY * sourceInset;
  const endX = target.x - unitX * targetInset;
  const endY = target.y - unitY * targetInset;
  return `M${startX},${startY} L${endX},${endY}`;
}

const JAVA_VARIABLES = "数据类型与变量";
const JAVA_VARIABLES_ALIAS = "变量与数据类型";

export function graphTopicTitle(path, title) {
  return path[0] === "软件工程" && path[1] === "Java" && title === JAVA_VARIABLES_ALIAS
    ? JAVA_VARIABLES
    : title;
}

export function graphTopicPath(path) {
  const title = graphTopicTitle(path, path[2]);
  return title === path[2] ? path : [...path.slice(0, 2), title, ...path.slice(3)];
}

export function graphCategoryTree(tree) {
  return tree.map((category) => category.label !== "软件工程" ? category : {
    ...category,
    children: (category.children || []).map((direction) => {
      if (direction.label !== "Java") return direction;
      const topics = direction.children || [];
      const alias = topics.find((topic) => topic.label === JAVA_VARIABLES_ALIAS);
      if (!alias) return direction;
      const canonical = topics.find((topic) => topic.label === JAVA_VARIABLES);
      const children = new Map((alias.children || []).map((child) => [child.label, child]));
      for (const child of canonical?.children || []) children.set(child.label, child);
      return {
        ...direction,
        children: topics
          .filter((topic) => !canonical || topic !== alias)
          .map((topic) => topic === (canonical || alias) ? {
            ...topic,
            label: JAVA_VARIABLES,
            children: [...children.values()]
          } : topic)
      };
    })
  });
}

export function mergeGraphTopicAliases(graph, path) {
  if (graphTopicTitle(path, JAVA_VARIABLES_ALIAS) === JAVA_VARIABLES_ALIAS) return graph;
  const isTopic = (node) => node.path ? node.path.length === 3 : node.type === "knowledge" || node.type === "root";
  const alias = graph.nodes.find((node) => node.label === JAVA_VARIABLES_ALIAS && isTopic(node));
  if (!alias) return graph;
  const canonical = graph.nodes.find((node) => node.label === JAVA_VARIABLES && isTopic(node));
  const keep = canonical || alias;
  const redirect = (id) => id === alias.id ? keep.id : id;
  const nodes = graph.nodes.filter((node) => redirect(node.id) === node.id).map((node) => {
    const next = { ...node, path: node.path && graphTopicPath(node.path), parentId: redirect(node.parentId) };
    return node === keep ? {
      ...next,
      label: JAVA_VARIABLES,
      description: node.description || alias.description,
      learningStage: node.learningStage || alias.learningStage
    } : next;
  });
  const links = new Map();
  for (const link of graph.links) {
    const source = redirect(link.source);
    const target = redirect(link.target);
    if (source === target && link.source !== link.target) continue;
    links.set(JSON.stringify([source, target, link.type]), { ...link, source, target });
  }
  return { ...graph, nodes, links: [...links.values()] };
}

function find(path, tree) {
  let items = tree,
    current;
  for (const label of path) {
    current = items.find((item) => item.label === label);
    if (!current) return null;
    items = current.children || [];
  }
  return current;
}
export function knowledgeLeavesForPath(tree, path) {
  const result = [];
  const visit = (item, parent) => {
    const fullPath = [...parent, item.label];
    if (item.children?.length) item.children.forEach((child) => visit(child, fullPath));
    else if (fullPath.length >= 3)
      result.push({
        id: fullPath.join("/"),
        label: item.label,
        path: fullPath,
        type: "knowledge",
        learningStage: item.learningStage || inferLearningStage(item.label)
      });
  };
  if (path.length) {
    const root = find(path, tree);
    if (root) visit(root, path.slice(0, -1));
  } else {
    tree.forEach((category) => visit(category, []));
  }
  return result;
}
export function buildStageGraph(graph, path, tree, filter = "") {
  const nodes = graph.nodes.map((node) => ({
    ...node,
    learningStage:
      node.learningStage ||
      find(node.path || [], tree)?.learningStage ||
      inferLearningStage(node.label)
  }));
  if (path.length !== 2 || isExamCategory(path[0])) {
    const filtered = nodes.filter(
      (node) =>
        !filter || !["knowledge", "point"].includes(node.type) || node.learningStage === filter
    );
    const ids = new Set(filtered.map((node) => node.id));
    return {
      ...graph,
      nodes: filtered,
      links: graph.links.filter((link) => ids.has(link.source) && ids.has(link.target))
    };
  }
  const root = nodes.find((node) => node.type === "root") || nodes[0];
  if (!root) return graph;
  const members = nodes.filter(
    (node) => node.id !== root.id && ["knowledge", "point"].includes(node.type)
  );
  // The authoritative taxonomy may contain newly published lessons absent from an older graph snapshot.
  for (const topic of knowledgeLeavesForPath(tree, path)) {
    if (!members.some((node) => node.label === topic.label)) members.push(topic);
  }
  const result = [root],
    links = [];
  for (const stage of LEARNING_STAGES.filter((item) => !filter || item.code === filter)) {
    const topics = members.filter((node) => node.learningStage === stage.code);
    const group = {
      id: `${root.id}:stage:${stage.code}`,
      label: stage.label,
      type: "stage",
      path,
      learningStage: stage.code,
      description: stage.detail,
      memberNodes: topics,
      parentId: root.id
    };
    result.push(group);
    links.push({ source: root.id, target: group.id, type: "STAGE_GROUP" });
    for (const topic of topics) {
      result.push({ ...topic, parentId: group.id });
      links.push({ source: group.id, target: topic.id, type: "STAGE_GROUP" });
    }
  }
  const displayedIds = new Set(result.map(node => node.id));
  const relationships = graph.links.filter(link => displayedIds.has(link.source) && displayedIds.has(link.target));
  return { ...graph, nodes: result, links: [...links, ...relationships] };
}

const GRAPH_PAGE_SIZE = 8;

export function graphViewport(graph, { keyword, stage, page }) {
  const root = graph.nodes.find(node => node.type === "root") || graph.nodes[0];
  const stageHub = graph.nodes.find(node => node.type === "stage" && node.learningStage === stage);
  const candidates = graph.nodes.filter(node => node.id !== root?.id && node.id !== stageHub?.id);
  const text = keyword.trim().toLowerCase();
  const directIds = new Set(graph.links.filter(link => link.source === root?.id).map(link => link.target));
  const branches = candidates.filter(node => directIds.has(node.id) && (node.type === "direction" || node.type === "stage"));
  // For large branches, show the directions or stages first and let users choose a branch or search.
  const overview = !text && !stage && candidates.length > GRAPH_PAGE_SIZE && branches.length > 0;
  const filtered = text
    ? candidates.filter(node => node.label.toLowerCase().includes(text) || (
        node.label === JAVA_VARIABLES &&
        graphTopicTitle(node.path || graph.path || [], JAVA_VARIABLES_ALIAS) === JAVA_VARIABLES &&
        JAVA_VARIABLES_ALIAS.includes(text)
      ))
    : overview ? branches : candidates;
  const pageCount = Math.max(1, Math.ceil(filtered.length / GRAPH_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageNodes = filtered.slice(currentPage * GRAPH_PAGE_SIZE, (currentPage + 1) * GRAPH_PAGE_SIZE);
  const parentId = text && pageNodes[0]?.parentId;
  const sharedParent = parentId && pageNodes.every(node => node.parentId === parentId) && graph.nodes.find(node => node.id === parentId);
  const hub = stageHub || sharedParent || root;
  const nodes = hub ? [hub, ...pageNodes] : [];
  const ids = new Set(nodes.map(node => node.id));
  const links = graph.links.filter(link => ids.has(link.source) && ids.has(link.target));
  return { nodes, links, currentPage, pageCount, total: filtered.length, overview };
}
