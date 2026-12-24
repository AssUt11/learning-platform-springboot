import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";

export default function CompactRecordList({ items = [], children, label, limit = 4, className = "", resetKey, triggerLabel, dialogTitle }) {
  const [open, setOpen] = useState(false);
  const dialogId = useId();
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);
  const bodyRef = useRef(null);
  useEffect(() => {
    setOpen(false);
  }, [resetKey]);
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    dialog.showModal();
    document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;
    };
  }, [open]);
  const hasMore = items.length > limit || !!triggerLabel;
  return <div className="compact-record-list">
    <div className={`compact-record-list-items ${className}`}>{items.slice(0, limit).map(children)}</div>
    {hasMore && <div className="compact-record-list-footer"><span>共 {items.length} 条</span><button
      ref={triggerRef}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={dialogId}
      aria-label={triggerLabel || `查看更多${label}`}
      onClick={() => setOpen(true)}
    >{triggerLabel || "查看更多"}<ArrowUpRight size={14} aria-hidden="true" /></button></div>}
    <dialog
      id={dialogId}
      ref={dialogRef}
      className="compact-record-dialog"
      aria-labelledby={`${dialogId}-title`}
      onClose={() => {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setOpen(false);
      }}
    >
      <header className="compact-record-dialog-header"><div><h2 id={`${dialogId}-title`}>{dialogTitle || `全部${label}`}</h2><p>共 {items.length} 条</p></div><button type="button" className="compact-record-dialog-close" aria-label={`关闭${label}列表`} onClick={() => setOpen(false)} autoFocus><X size={20} aria-hidden="true" /></button></header>
      <div ref={bodyRef} className={`compact-record-dialog-body compact-record-list-items ${className}`} role="region" aria-label={`${label}全部记录`} tabIndex={0}>{open && (items.length ? items.map(children) : <p>暂无{label}。</p>)}</div>
      <footer className="compact-record-dialog-footer"><button type="button" onClick={() => setOpen(false)}>关闭</button></footer>
    </dialog>
  </div>;
}
