import { graphEdgePath } from "./stageGraph";

const TURN = Math.PI * 2;
const PADDING = 25;

export function curriculumPageSize(width) {
  if (width >= 920) return 15;
  if (width >= 700) return 12;
  if (width >= 495) return 8;
  return width >= 325 ? 6 : 3;
}

function ellipsePoint(center, radiusX, radiusY, angle) {
  return { x: center.x + radiusX * Math.cos(angle), y: center.y + radiusY * Math.sin(angle) };
}

// Space nodes along the perimeter so the ends of a wide ellipse have room, too.
function orbitAngles(radiusX, radiusY, count, start) {
  const steps = 144;
  const origin = { x: 0, y: 0 };
  const distances = [0];
  let previous = ellipsePoint(origin, radiusX, radiusY, start);
  for (let index = 1; index <= steps; index += 1) {
    const next = ellipsePoint(origin, radiusX, radiusY, start + TURN * index / steps);
    distances.push(distances[index - 1] + Math.hypot(next.x - previous.x, next.y - previous.y));
    previous = next;
  }
  let step = 1;
  return Array.from({ length: count }, (_, index) => {
    const distance = distances[steps] * index / count;
    while (distances[step] < distance) step += 1;
    const fraction = (distance - distances[step - 1]) / (distances[step] - distances[step - 1]);
    return start + TURN * (step - 1 + fraction) / steps;
  });
}

// Keep linked topics near each other within the current page.
function groupRelatedTopics(topics, relations) {
  const byId = new Map(topics.map(topic => [topic.id, topic]));
  const neighbors = new Map(topics.map(topic => [topic.id, []]));
  for (const { source, target } of relations) {
    neighbors.get(source).push(byId.get(target));
    neighbors.get(target).push(byId.get(source));
  }
  const grouped = new Set();
  const visit = topic => {
    if (grouped.has(topic)) return;
    grouped.add(topic);
    neighbors.get(topic.id).forEach(visit);
  };
  topics.forEach(visit);
  return [...grouped];
}

export function layoutCurriculumGraph(width, topics, relations) {
  const count = topics.length;
  const radius = width >= 650 ? 53 : Math.min(50, Math.floor(width / 7.4));
  const verticalPair = count <= 2 && width < 325;
  const radiusX = Math.max(1, Math.min(width / 2 - radius - PADDING, count <= 2 ? 205 : count <= 5 ? 290 : 480));
  const radiusY = count <= 2 ? 108 : count === 3 ? 144 : count <= 6 ? 168 : 207;
  const height = count ? 2 * (radiusY + radius + PADDING) : 190;
  const start = count > 2 || verticalPair ? -Math.PI / 2 : 0;
  const angles = orbitAngles(radiusX, radiusY, count, start);
  const hubClearance = Math.min(...angles.map(angle => Math.hypot(radiusX * Math.cos(angle), radiusY * Math.sin(angle)))) - radius - 15;
  const center = { x: width / 2, y: count ? height / 2 : 70, radius: count ? Math.max(26, Math.min(71, hubClearance)) : 51 };
  const orderedTopics = groupRelatedTopics(topics, relations);
  const nodes = new Map(orderedTopics.map((topic, index) => {
    const angle = angles[index];
    return [topic.id, { ...ellipsePoint(center, radiusX, radiusY, angle), radius, angle }];
  }));
  return { height, center, radiusX, radiusY, nodes, orderedTopics };
}

export function curriculumCoveragePath(from, to) {
  const svgPoint = node => ({ x: node.x, y: node.y, edgeInset: node.radius - 1 });
  return graphEdgePath(svgPoint(from), svgPoint(to));
}

export function curriculumPrerequisitePath(from, to, { center, radiusX, radiusY }) {
  if (from === to) return "";
  // Route arrows outside the nodes to keep the course-to-topic lines clear.
  const difference = (to.angle - from.angle + 3 * Math.PI) % TURN - Math.PI;
  const direction = Math.sign(difference);
  const turn = direction * Math.min(.085, Math.abs(difference) / 4);
  const lane = from.radius + 8 + Math.abs(difference) * 2;
  const outerX = radiusX + lane, outerY = radiusY + lane;
  const outer = angle => ellipsePoint(center, outerX, outerY, angle);
  const rim = (node, gate, gap) => {
    const dx = gate.x - node.x, dy = gate.y - node.y;
    const inset = (node.radius + gap) / Math.hypot(dx, dy);
    return { x: node.x + dx * inset, y: node.y + dy * inset };
  };
  const start = outer(from.angle), end = outer(to.angle);
  const point = ({ x, y }) => `${x},${y}`;
  return `M${point(rim(from, start, -1))} Q${point(start)} ${point(outer(from.angle + turn))} A${outerX},${outerY} 0 0 ${direction > 0 ? 1 : 0} ${point(outer(to.angle - turn))} Q${point(end)} ${point(rim(to, end, 3))}`;
}
