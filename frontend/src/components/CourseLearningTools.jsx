import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import AiTutorPanel from "./AiTutorPanel";
import CourseSectionNav from "./CourseSectionNav";

const TUTOR_ID = "lesson-ai-tutor";
const hasTutorLink = () => window.location.hash === `#${TUTOR_ID}`;

export default function CourseLearningTools({ courseId, lessonId, courseTitle, lessonTitle }) {
  const [tutor, setTutor] = useState(() => hasTutorLink() ? "open" : "unopened");
  const launcher = useRef(null);
  const dialog = useRef(null);
  const tutorOpen = tutor === "open";

  useEffect(() => {
    const openLinkedTutor = () => { if (hasTutorLink()) setTutor("open"); };
    openLinkedTutor();
    window.addEventListener("hashchange", openLinkedTutor);
    return () => window.removeEventListener("hashchange", openLinkedTutor);
  }, [courseId, lessonId]);

  useEffect(() => {
    if (!tutorOpen) return;
    const panel = dialog.current;
    panel.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    if (!viewport) return;
    // Keep the composer inside the visible viewport when a touch keyboard opens.
    const fitViewport = () => {
      panel.style.setProperty("--tutor-visible-height", `${viewport.height}px`);
      panel.style.setProperty("--tutor-viewport-inset", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    };
    fitViewport();
    viewport.addEventListener("resize", fitViewport);
    viewport.addEventListener("scroll", fitViewport);
    return () => {
      viewport.removeEventListener("resize", fitViewport);
      viewport.removeEventListener("scroll", fitViewport);
    };
  }, [tutorOpen]);

  const closeTutor = () => {
    setTutor("closed");
    if (hasTutorLink()) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  };
  const dismissTutor = () => {
    closeTutor();
    launcher.current?.focus({ preventScroll: true });
  };

  return <>
    <div className="learn-side-tools">
      <CourseSectionNav scopeKey={`${courseId}:${lessonId}`} onExpand={tutorOpen ? closeTutor : undefined} />
      <button
        ref={launcher}
        type="button"
        className="learn-tutor-launcher"
        aria-expanded={tutorOpen}
        aria-controls={TUTOR_ID}
        aria-haspopup="dialog"
        onClick={() => tutorOpen ? dismissTutor() : setTutor("open")}
      >
        <MessageCircle size={17} aria-hidden="true" />
        AI 伴学
      </button>
    </div>
    <section
      id={TUTOR_ID}
      className="learn-tutor-dialog"
      role="dialog"
      aria-label="AI 伴学"
      hidden={!tutorOpen}
      tabIndex={-1}
      ref={dialog}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing || event.target.closest?.("dialog[open]")) return;
        event.preventDefault();
        dismissTutor();
      }}
    >
      {tutor !== "unopened" && <AiTutorPanel
        courseId={courseId}
        lessonId={lessonId}
        courseTitle={courseTitle}
        lessonTitle={lessonTitle}
        open={tutorOpen}
        onClose={dismissTutor}
      />}
    </section>
  </>;
}
