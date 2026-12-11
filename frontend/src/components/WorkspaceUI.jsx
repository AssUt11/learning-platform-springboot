import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import "../workspace-ui.css";

export function SegmentedTabs({ tabs, value, onChange, label, prefix }) {
  return <nav className="workspace-tabs" role="tablist" aria-label={label}>{tabs.map((tab, index) => <button key={tab.id} id={`${prefix}-tab-${tab.id}`} type="button" role="tab" aria-selected={value === tab.id} aria-controls={`${prefix}-panel-${tab.id}`} tabIndex={value === tab.id ? 0 : -1} onClick={() => onChange(tab.id)} onKeyDown={event => {
    const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault(); onChange(tabs[next].id);
    document.getElementById(`${prefix}-tab-${tabs[next].id}`)?.focus();
  }}>{tab.label}{tab.count != null && <span>{tab.count}</span>}</button>)}</nav>;
}

export function useWorkspaceTab(ids, fallback, legacyKey) {
  const allowed = ids.join(",");
  const read = () => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    return ids.includes(tab) ? tab : fallback;
  };
  const [tab, setTab] = useState(() => {
    const query = new URLSearchParams(window.location.search).get("tab");
    const stored = legacyKey && sessionStorage.getItem(legacyKey);
    return ids.includes(query) ? query : !query && ids.includes(stored) ? stored : fallback;
  });
  useEffect(() => {
    const restore = () => setTab(read());
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [allowed, fallback]);
  useLayoutEffect(() => {
    const url = new URL(window.location.href); url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    if (legacyKey) sessionStorage.setItem(legacyKey, tab);
  }, [tab, legacyKey]);
  const change = next => {
    if (!ids.includes(next) || next === tab) return;
    const url = new URL(window.location.href); url.searchParams.set("tab", next);
    window.history.pushState(window.history.state, "", url.pathname + url.search + url.hash);
    setTab(next);
  };
  return [tab, change];
}

export function WorkspaceDialog({ title, children, onClose, busy = false, drawer = false, wide = false, footer }) {
  const dialog = useRef(null), id = useId();
  useEffect(() => {
    const element = dialog.current, trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal(); document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className={`workspace-dialog${drawer ? " is-drawer" : ""}${wide ? " is-wide" : ""}`} aria-labelledby={id} aria-busy={busy} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <header><h2 id={id}>{title}</h2><button type="button" aria-label={`关闭${title}`} disabled={busy} onClick={onClose}><X size={19} /></button></header>
    <div className="workspace-dialog-body">{children}</div>
    {footer && <footer>{footer}</footer>}
  </dialog>;
}

export function useWorkspaceFeedback() {
  const [notice, setNotice] = useState(null), [confirmation, setConfirmation] = useState(null);
  const resolve = useRef(null);
  useEffect(() => () => resolve.current?.(false), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  const toast = (message, tone = "success") => setNotice({ message, tone });
  const confirm = options => new Promise(done => {
    resolve.current?.(false); resolve.current = done; setConfirmation(options);
  });
  const settle = result => { resolve.current?.(result); resolve.current = null; setConfirmation(null); };
  const feedback = <>
    {notice && <div className={`workspace-toast is-${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}><span>{notice.message}</span><button type="button" aria-label="关闭操作提示" onClick={() => setNotice(null)}><X size={16} /></button></div>}
    {confirmation && <WorkspaceDialog title={confirmation.title || "确认操作"} onClose={() => settle(false)} footer={<><button type="button" onClick={() => settle(false)} autoFocus>取消</button><button type="button" className={confirmation.danger ? "danger-button" : "primary-btn"} onClick={() => settle(true)}>{confirmation.confirmLabel || "确认"}</button></>}><p className="workspace-confirm-copy">{confirmation.message}</p></WorkspaceDialog>}
  </>;
  return { toast, confirm, feedback };
}

export function WorkspacePager({ page, pages, total, onChange, label }) {
  return <div className="workspace-pager" aria-label={label}><span>共 {total} 条</span><button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>上一页</button><span>{page} / {Math.max(1, pages)}</span><button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>下一页</button></div>;
}
