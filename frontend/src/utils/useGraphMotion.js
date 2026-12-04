import { useEffect, useLayoutEffect, useRef } from "react";
import { graphEdgePath } from "./stageGraph";

// Keep the live coordinates outside React so drifting does not re-render the page.
export default function useGraphMotion(stageRef, nodes, layout, loading, draggingRef, paused, edgePath = graphEdgePath) {
  const pausedRef = useRef(paused);
  const edgePathRef = useRef(edgePath);
  const updatePlaybackRef = useRef(null);
  const refreshPositionsRef = useRef(null);

  useEffect(() => {
    pausedRef.current = paused;
    updatePlaybackRef.current?.();
  }, [paused]);

  useLayoutEffect(() => {
    edgePathRef.current = edgePath;
    refreshPositionsRef.current?.();
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || loading) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const points = new Map([...stage.querySelectorAll("[data-graph-node-id]")].map((element, index) => [
      element.dataset.graphNodeId,
      { element, index, offsetX: 0, offsetY: 0 }
    ]));
    const drawing = stage.querySelector(":scope > svg");
    let edges = [];
    let width = 0;
    let height = 0;
    let coordinateWidth = 100;
    let coordinateHeight = 100;
    let amplitude = 0;
    let visible = false;
    let frame = null;
    let lastTime = null;
    let lastPaint = 0;
    let elapsed = 0;

    const basePosition = element => ({
      x: parseFloat(element.style.left) * (element.style.left.endsWith("%") ? width / 100 : 1),
      y: parseFloat(element.style.top) * (element.style.top.endsWith("%") ? height / 100 : 1)
    });

    const paint = (advance) => {
      if (!width || !height) return;
      const positions = new Map();
      const strength = Math.min(1, elapsed / 1400);
      const seconds = elapsed / 1000;

      for (const [id, point] of points) {
        const { element, index } = point;
        const diameter = element.offsetWidth;
        const { x: baseX, y: baseY } = basePosition(element);
        const fixed = element.hasAttribute("data-graph-pinned");
        const interacting = draggingRef.current || element.matches(":hover, :focus");
        if (fixed || motionPreference.matches) {
          point.offsetX = 0;
          point.offsetY = 0;
        } else if (advance && !interacting) {
          const phase = index * 2.4;
          const distance = amplitude * (index === 0 ? .2 : .8 + index % 3 * .1);
          const targetX = Math.sin(seconds * (.65 + index % 3 * .06) + phase) * distance * strength;
          const targetY = Math.sin(seconds * (.8 + index % 2 * .07) + phase * .7) * distance * .8 * strength;
          point.offsetX += (targetX - point.offsetX) * .16;
          point.offsetY += (targetY - point.offsetY) * .16;
        }

        if (!fixed) {
          const insetX = diameter * .53 + 3;
          const insetY = element.offsetHeight * .53 + 3;
          point.offsetX = Math.max(insetX, Math.min(baseX + point.offsetX, width - insetX)) - baseX;
          point.offsetY = Math.max(insetY, Math.min(baseY + point.offsetY, height - insetY)) - baseY;
        }
        element.style.setProperty("--graph-drift-x", `${point.offsetX}px`);
        element.style.setProperty("--graph-drift-y", `${point.offsetY}px`);
        positions.set(id, {
          x: (baseX + point.offsetX) * coordinateWidth / width,
          y: (baseY + point.offsetY) * coordinateHeight / height,
          // Let the stroke meet the circle just inside its border.
          edgeInset: (diameter / 2 - 1) * coordinateHeight / height
        });
      }

      for (const edge of edges) {
        const from = positions.get(edge.dataset.graphSource);
        const to = positions.get(edge.dataset.graphTarget);
        if (!from || !to) continue;
        const aspect = width * coordinateHeight / (height * coordinateWidth);
        const path = edgePathRef.current(from, to, aspect, edge);
        for (const stroke of edge.children) {
          stroke.setAttribute("d", path);
        }
      }
    };
    const measure = () => {
      width = stage.clientWidth;
      height = stage.clientHeight;
      coordinateWidth = drawing?.viewBox.baseVal.width || 100;
      coordinateHeight = drawing?.viewBox.baseVal.height || 100;
      edges = [...stage.querySelectorAll("[data-graph-source]")];
      const circles = [...points.values()].map(({ element }) => ({
        ...basePosition(element),
        radius: element.offsetWidth / 2
      }));
      let clearance = Infinity;
      for (let index = 0; index < circles.length; index += 1) {
        for (const other of circles.slice(index + 1)) {
          const circle = circles[index];
          clearance = Math.min(clearance, Math.hypot(circle.x - other.x, circle.y - other.y) - circle.radius - other.radius);
        }
      }
      // Reserve room for a hovered node and for two neighbours drifting towards each other.
      amplitude = Math.min(11, width * .014, Math.max(0, clearance - 4) / 2.6);
      for (const point of points.values()) {
        const limit = amplitude * (point.index === 0 ? .2 : 1);
        point.offsetX = Math.max(-limit, Math.min(point.offsetX, limit));
        point.offsetY = Math.max(-limit, Math.min(point.offsetY, limit));
      }
      paint(false);
    };

    const tick = (time) => {
      if (lastTime !== null) elapsed += Math.min(time - lastTime, 80);
      lastTime = time;
      // Slow motion needs fewer repaints and leaves nodes easy to target.
      if (time - lastPaint >= 40) {
        paint(true);
        lastPaint = time;
      }
      frame = requestAnimationFrame(tick);
    };
    const updatePlayback = () => {
      cancelAnimationFrame(frame);
      frame = null;
      lastTime = null;
      paint(false);
      if (!pausedRef.current && !motionPreference.matches && visible && !document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    };
    updatePlaybackRef.current = updatePlayback;
    refreshPositionsRef.current = measure;
    const resizeObserver = new ResizeObserver(measure);
    measure();
    resizeObserver.observe(stage);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updatePlayback();
    });
    visibilityObserver.observe(stage);
    motionPreference.addEventListener("change", updatePlayback);
    document.addEventListener("visibilitychange", updatePlayback);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      motionPreference.removeEventListener("change", updatePlayback);
      document.removeEventListener("visibilitychange", updatePlayback);
      updatePlaybackRef.current = null;
      refreshPositionsRef.current = null;
      for (const point of points.values()) {
        point.element.style.removeProperty("--graph-drift-x");
        point.element.style.removeProperty("--graph-drift-y");
      }
    };
  }, [stageRef, nodes, layout, loading, draggingRef]);
}
