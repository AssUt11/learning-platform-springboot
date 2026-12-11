import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Brain, X } from "lucide-react";

export default function PracticeDialog({ sectionId, title, children, courseAssessment = false }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const dialog = useRef(null);
  const close = () => {
    setOpen(false);
    if (window.location.hash === `#${sectionId}`) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  };
  const show = () => {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${sectionId}`);
    setOpen(true);
  };
  useEffect(() => {
    const restore = () => { if (window.location.hash === `#${sectionId}`) setOpen(true); };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, [sectionId]);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    element.showModal();
    document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);
  return <section id={sectionId} tabIndex={-1} className="practice-launcher" aria-label={`${title}入口`}>
    <h2><Brain size={19} aria-hidden="true" />{title}</h2>
    <button type="button" data-practice-open aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={show}>{courseAssessment ? "打开测试" : "打开出题"}<ArrowUpRight size={15} aria-hidden="true" /></button>
    <dialog id={id} ref={dialog} className="practice-dialog" aria-labelledby={`${id}-title`} onClose={() => setOpen(false)} onCancel={event => { event.preventDefault(); close(); }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }}>
      <header className="practice-dialog-header"><h2 id={`${id}-title`}>{title}</h2><button type="button" aria-label={`关闭${title}`} onClick={close} autoFocus><X size={20} aria-hidden="true" /></button></header>
      <div className="practice-dialog-body">{children}</div>
      <footer className="practice-dialog-footer"><button type="button" onClick={close}>返回课程</button></footer>
    </dialog>
  </section>;
}
