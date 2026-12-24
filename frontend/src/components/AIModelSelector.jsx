import { useEffect, useRef, useState } from "react";
import { ChevronDown, Circle, LoaderCircle, Power, RefreshCw } from "lucide-react";
import { getAiModels, startAiModel } from "../api/models";
import { getSelectedModel, setSelectedModel, modelDisplayName } from "../utils/aiModels";
import "../model-selector.css";

export default function AIModelSelector({ user, disabled = false, onChange, onStatusChange, compact = false }) {
  const userId = user?.id || (() => { try { return JSON.parse(localStorage.getItem("learning_user") || "null")?.id; } catch { return null; } })();
  const [models, setModels] = useState([]);
  const [selected, setSelected] = useState(() => getSelectedModel(userId));
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState(true);
  const alive = useRef(false);
  const callback = useRef(onChange); callback.current = onChange;
  const statusCallback = useRef(onStatusChange); statusCallback.current = onStatusChange;
  const epoch = useRef(0);
  const reloadRef = useRef(null);
  useEffect(() => {
    alive.current = true;
    epoch.current += 1;
    let timer, inFlight = false, reloadQueued = false;
    const controller = new AbortController();
    setSelected(getSelectedModel(userId)); setError(""); setLoading(true); setModels([]); setStarting(false);
    const load = async () => {
      if (controller.signal.aborted) return;
      if (inFlight) { reloadQueued = true; return; }
      inFlight = true; window.clearTimeout(timer);
      setLoading(true);
      try {
        const response = await getAiModels({ signal: controller.signal });
        if (!alive.current || controller.signal.aborted) return;
        const list = Array.isArray(response.models) ? response.models : [];
        setModels(list); setEnabled(response.enabled !== false); setError(response.message || "");
        const saved = getSelectedModel(userId);
        const choice = saved === "default" ? response.defaultId : saved;
        if (list.some(model => model.id === choice)) {
          setSelected(choice);
          if (choice !== saved) setSelectedModel(choice, userId);
        } else if (saved !== "default") {
          setError("先前选择的模型暂时不在已安装列表中，请重新选择。");
        }
        if (list.some(model => model.status === "starting")) timer = window.setTimeout(load, 2500);
      } catch (cause) {
        if (!controller.signal.aborted && alive.current) setError(cause.message || "无法读取模型状态");
      } finally {
        inFlight = false;
        if (!controller.signal.aborted && alive.current) {
          setLoading(false);
          if (reloadQueued) { reloadQueued = false; load(); }
        }
      }
    };
    reloadRef.current = load;
    const changed = event => {
      if (String(event.detail?.userId) === String(userId)) { setSelected(event.detail.modelId); callback.current?.(event.detail.modelId); }
    };
    window.addEventListener("ai:model-change", changed);
    window.addEventListener("ai:model-services-change", load);
    load();
    return () => { alive.current = false; epoch.current += 1; controller.abort(); window.clearTimeout(timer); window.removeEventListener("ai:model-change", changed); window.removeEventListener("ai:model-services-change", load); };
  }, [userId]);
  const displayModels = models.map(item => {
    const name = modelDisplayName(item);
    const same = models.filter(other => modelDisplayName(other) === name);
    const variant = String(item.model || item.label || "").match(/(?:qwen|deepseek|llama)[\w.:-]*?\d+(?:\.\d+)?[Bb]/i)?.[0] || item.label || item.model || "";
    return { ...item, displayLabel: same.length > 1 && variant ? `${name} · ${variant}` : name };
  });
  const model = models.find(item => item.id === selected);
  useEffect(() => { statusCallback.current?.(model || null); }, [model]);
  const launch = async () => {
    if (!model || disabled || starting) return;
    setStarting(true); setError("");
    const startedEpoch = epoch.current;
    const valid = () => alive.current && startedEpoch === epoch.current;
    try {
      await startAiModel(model.id);
      if (valid()) window.dispatchEvent(new Event("ai:model-services-change"));
    } catch (cause) { if (valid()) setError(cause.message || "启动未完成，请重试。"); }
    finally { if (valid()) setStarting(false); }
  };
  return <div className={`ai-model-control${compact ? " is-compact" : ""}`}>
    <div className="ai-model-toolbar">
      <label className="ai-model-select"><span>模型</span><select aria-label="选择 AI 模型" disabled={disabled || loading || starting || !models.length} value={selected} onChange={event => { setSelected(event.target.value); setSelectedModel(event.target.value, userId); }}>
        {!models.some(item => item.id === selected) && <option value={selected}>{loading ? "正在读取模型…" : "请选择已安装模型"}</option>}
        {displayModels.map(item => <option key={item.id} value={item.id}>{item.displayLabel}</option>)}
      </select><ChevronDown size={13} /></label>
      {model && <span className={`ai-model-status ${model.available ? "is-ready" : ""}`} title={model.reason}>
        {model.status === "starting" || starting ? <LoaderCircle size={12} className="model-spin" /> : <Circle size={7} fill="currentColor" />}
        {model.available ? "就绪" : model.status === "starting" || starting ? "启动中" : "未运行"}
      </span>}
      {model?.canStart && enabled && <button type="button" disabled={disabled || starting} className="ai-model-start" onClick={launch}><Power size={13} />启动模型</button>}
      <button type="button" className="ai-model-refresh" aria-label="刷新模型状态" title="刷新模型状态" disabled={loading || starting} onClick={() => reloadRef.current?.()}><RefreshCw size={13} /></button>
    </div>
    {error && <p className="ai-model-error" role="status">{error}</p>}
    {!error && !loading && !models.length && <p className="ai-model-error" role="status">尚未发现可用的已安装模型。</p>}
    {model && !model.available && !error && <p className="ai-model-hint">{model.status === "starting" ? model.reason : model.canStart ? "点击启动，模型就绪后即可使用。" : "服务尚未就绪；此环境未开放本机启动，可刷新状态。"}</p>}
  </div>;
}
