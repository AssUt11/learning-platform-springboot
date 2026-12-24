import { modelDisplayName } from "../utils/aiModels";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BarChart3, Check, CheckCircle2, ChevronDown, FileText, LoaderCircle, RefreshCw, Upload, X, XCircle } from "lucide-react";
import {
  confirmMonitoringImport, createMonitoringTask, downloadMonitoringReport,
  getMonitoringOptions, getMonitoringTask, getMonitoringTasks,
  retryMonitoringTask, uploadMonitoringMaterials
} from "../api/monitoring";
import "../monitoring.css";
import AIModelSelector from "./AIModelSelector";
import { getSelectedModel } from "../utils/aiModels";
import MonitoringLearningQuality, { AnalysisText, reportQuality } from "./MonitoringLearningQuality";

const SOURCE_LABELS = { platform: "平台学习记录", upload: "教师上传材料", combined: "平台与教师材料" };
const STATUS_LABELS = { queued: "等待分析", running: "分析中", completed: "已完成", failed: "分析失败" };
const STEP_DEFAULTS = [
  { id: "collection", title: "数据整理智能体", detail: "核对记录、周期与数据来源" },
  { id: "diagnosis", title: "学情诊断智能体", detail: "分析课程投入与测验表现" },
  { id: "planning", title: "学习规划智能体", detail: "匹配复习重点与学习资源" },
  { id: "report", title: "报告生成与核验", detail: "核对指标，整理图文报告" }
];
const isRunning = task => task && ["queued", "running"].includes(task.status);
const numeric = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const number = value => numeric(value) ? new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(Number(value)) : "—";
const dateString = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const rangeFor = days => {
  const end = new Date(), start = new Date(end);
  start.setDate(end.getDate() - days + 1);
  return { startDate: dateString(start), endDate: dateString(end) };
};
const formatDate = value => {
  if (!value) return "时间暂未记录";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value).replace("T", " ").slice(0, 16) : new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
};
const taskName = task => `第 ${task.sequence ?? "—"} 次学情分析`;
const sortTasks = tasks => [...tasks].sort((a, b) => {
  const time = task => Number.isFinite(Date.parse(task.createdAt)) ? Date.parse(task.createdAt) : 0;
  return time(b) - time(a) || Number(b.sequence || 0) - Number(a.sequence || 0) || String(b.id).localeCompare(String(a.id));
});
const allStudents = (options, extra) => {
  const students = [...(options.students || []), ...(options.imports || []).flatMap(item => item.students || []), ...(extra?.students || [])];
  return [...new Map(students.map(student => [String(student.id), student])).values()];
};

async function saveMonitoringReport(item, valid) {
  const blob = await downloadMonitoringReport(item.id);
  if (!valid()) return;
  if (!(blob instanceof Blob) || !blob.size) throw new Error("报告文件暂不可用，请稍后重试。");
  const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (signature.length !== 4 || signature[0] !== 0x50 || signature[1] !== 0x4b || signature[2] !== 0x03 || signature[3] !== 0x04) throw new Error("服务器未返回有效的 Word 文档，请重新下载。");
  if (!valid()) return;
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url;
  link.download = `${item.studentName || "学生"}-${taskName(item)}.docx`.replace(/[\\/:*?"<>|]/g, "_");
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function MonitoringPage(props) {
  return <>
    <MonitoringWorkspace key={props.user?.id} {...props} />
    {props.selection?.reportId && <MonitoringReportDialog key={`${props.user?.id}:${props.selection.reportId}`} {...props} taskId={props.selection.reportId} />}
  </>;
}

function MonitoringWorkspace({ user, setPage, selection }) {
  const [tab, setTab] = useState(selection?.tab || "new");
  const [options, setOptions] = useState({ students: [], imports: [] });
  const [history, setHistory] = useState([]);
  const [studentId, setStudentId] = useState("");
  const [source, setSource] = useState("platform");
  const [period, setPeriod] = useState("30");
  const [dates, setDates] = useState(() => rangeFor(30));
  const [importId, setImportId] = useState("");
  const [preview, setPreview] = useState(null);
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [action, setAction] = useState("");
  const [downloadId, setDownloadId] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [modelStatus, setModelStatus] = useState(null);
  const [rangeExpanded, setRangeExpanded] = useState(false);
  const mounted = useRef(true);
  const actionLock = useRef(false);
  const userEpoch = useRef(0);
  const teacher = ["teacher", "admin"].includes(user?.role);
  const students = allStudents(options, preview);
  const selectedStudent = students.find(student => String(student.id) === String(studentId));
  const imports = [...new Map([...(options.imports || []), ...(preview ? [preview] : [])].map(item => [String(item.id), item])).values()];
  const selectedImport = imports.find(item => String(item.id) === String(importId));
  const importedStudentMatches = !selectedImport?.students?.length || selectedImport.students.some(student => String(student.id) === String(studentId));
  const needsImport = source !== "platform";
  const importReady = !needsImport || (selectedImport?.status === "confirmed" && importedStudentMatches);
  const rangeDays = (Date.parse(dates.endDate) - Date.parse(dates.startDate)) / 86400000;
  const invalidDate = !dates.startDate || !dates.endDate || !Number.isFinite(rangeDays) || rangeDays < 0 || rangeDays > 365 || dates.endDate > dateString(new Date());
  const canCreate = !loading && !action && !isRunning(task) && Boolean(studentId) && !invalidDate && importReady && modelStatus?.available !== false;

  useEffect(() => { setTab(selection?.tab || "new"); }, [selection?.tab]);
  const changeTab = value => { setTab(value); setPage("agents", { tab: value }); };
  const openReport = item => setPage("agents", { reportId: item.id, tab, preserveScroll: true });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; userEpoch.current += 1; };
  }, []);

  useEffect(() => {
    const epoch = ++userEpoch.current;
    let active = true;
    actionLock.current = false; setAction(""); setDownloadId(null); setPollError("");
    setLoading(true); setError(""); setTask(null); setPreview(null); setImportId("");
    setHistory([]); setOptions({ students: [], imports: [] }); setStudentId(""); setSource("platform");
    setModelStatus(null);
    setRangeExpanded(false);
    Promise.all([getMonitoringOptions(), getMonitoringTasks()]).then(([nextOptions, data]) => {
      if (!active || epoch !== userEpoch.current) return;
      const tasks = sortTasks(data.tasks || []);
      setOptions(nextOptions); setHistory(tasks);
      const availableStudents = allStudents(nextOptions);
      const initialStudent = availableStudents.find(student => String(student.id) === String(user?.id)) || availableStudents[0];
      setStudentId(initialStudent ? String(initialStudent.id) : "");
      let savedId;
      try { savedId = sessionStorage.getItem(`monitoring-task-${user?.id}`); } catch { /* Session storage is optional. */ }
      const restored = tasks.find(item => isRunning(item)) || tasks.find(item => String(item.id) === savedId);
      if (restored) setTask(restored);
    }).catch(cause => {
      if (active && epoch === userEpoch.current) setError(cause.message || "分析工作台暂时无法加载，请重试。");
    }).finally(() => { if (active && epoch === userEpoch.current) setLoading(false); });
    return () => { active = false; };
  }, [user?.id, refreshVersion]);

  const rememberTask = nextTask => {
    setTask(nextTask);
    setHistory(current => sortTasks([nextTask, ...current.filter(item => String(item.id) !== String(nextTask.id))]));
    try { sessionStorage.setItem(`monitoring-task-${user?.id}`, String(nextTask.id)); } catch { /* The report is also saved on the server. */ }
  };

  useEffect(() => {
    if (!isRunning(task)) return;
    let active = true, timer;
    const epoch = userEpoch.current;
    const load = async () => {
      try {
        const updated = await getMonitoringTask(task.id);
        if (!active || epoch !== userEpoch.current) return;
        rememberTask(updated); setPollError("");
        if (isRunning(updated)) timer = window.setTimeout(load, 2000);
      } catch (cause) {
        if (!active || epoch !== userEpoch.current) return;
        setPollError(cause.message || "进度暂时无法读取，后台分析仍会保存。");
        timer = window.setTimeout(load, 5000);
      }
    };
    timer = window.setTimeout(load, 1200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [task?.id, task?.status, user?.id]);

  const runAction = async (name, work) => {
    if (actionLock.current) return;
    actionLock.current = true;
    const epoch = userEpoch.current;
    setAction(name); setError("");
    try { await work(() => mounted.current && epoch === userEpoch.current); }
    catch (cause) { if (mounted.current && epoch === userEpoch.current) setError(cause.message || "操作暂时未完成，请重试。"); }
    finally { if (mounted.current && epoch === userEpoch.current) { actionLock.current = false; setAction(""); } }
  };

  const create = event => {
    event.preventDefault();
    if (!canCreate) return;
    runAction("create", async valid => {
      const result = await createMonitoringTask({ studentId: selectedStudent?.external ? studentId : Number(studentId), source, importId: needsImport ? importId : undefined, modelId: getSelectedModel(user?.id), ...dates });
      if (valid()) { rememberTask(result); setPollError(""); setRangeExpanded(false); }
    });
  };
  const upload = event => {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    if (!files.length) return;
    runAction("upload", async valid => {
      const data = await uploadMonitoringMaterials(files, selectedStudent?.external ? undefined : studentId);
      if (!valid()) return;
      setPreview(data); setImportId(String(data.id));
      if (data.students?.length && !data.students.some(student => String(student.id) === studentId)) setStudentId(String(data.students[0].id));
      setSource("upload");
    });
  };
  const confirmImport = () => runAction("confirm", async valid => {
    const data = await confirmMonitoringImport(preview.id, selectedStudent?.external ? studentId : Number(studentId));
    if (valid()) {
      setPreview(data); setImportId(String(data.id));
      setOptions(current => ({ ...current, imports: [...(current.imports || []).filter(item => String(item.id) !== String(data.id)), data] }));
    }
  });
  const retry = () => runAction("retry", async valid => {
    const data = await retryMonitoringTask(task.id);
    if (valid()) { rememberTask(data); setPollError(""); }
  });
  const view = item => runAction(`view-${item.id}`, async valid => {
    const data = await getMonitoringTask(item.id);
    if (valid()) { rememberTask(data); setPollError(""); }
  });
  const download = async item => {
    if (downloadId !== null) return;
    const epoch = userEpoch.current;
    setDownloadId(item.id); setError("");
    try {
      await saveMonitoringReport(item, () => mounted.current && epoch === userEpoch.current);
    } catch (cause) { if (mounted.current && epoch === userEpoch.current) setError(cause.message || "Word 报告下载失败，请重试。"); }
    finally { if (mounted.current && epoch === userEpoch.current) setDownloadId(null); }
  };
  const changeStudent = value => {
    setStudentId(value);
    if (students.find(student => String(student.id) === value)?.external) setSource("upload");
  };
  const changePeriod = value => { setPeriod(value); if (value !== "custom") setDates(rangeFor(Number(value))); };
  const downloadTemplate = () => {
    const link = document.createElement("a");
    link.href = `${import.meta.env.BASE_URL}monitoring-template.csv`;
    link.download = "学情导入模板.csv"; link.click();
  };

  return <main className="content monitoring-page" aria-hidden={selection?.reportId ? true : undefined}>
    <header className="monitoring-heading">
      <div><h1>学情监测</h1></div>
      <button className="monitoring-statistics-link" type="button" onClick={() => setPage("report")}><BarChart3 size={16} aria-hidden="true" />学习统计<ArrowRight size={15} aria-hidden="true" /></button>
    </header>
    <div className="monitoring-tabs" role="tablist" aria-label="学情监测视图">
      <button role="tab" id="monitor-new-tab" aria-selected={tab === "new"} aria-controls="monitor-new-panel" onClick={() => changeTab("new")}>新建分析</button>
      <button role="tab" id="monitor-history-tab" aria-selected={tab === "history"} aria-controls="monitor-history-panel" onClick={() => changeTab("history")}>历史报告</button>
      {isRunning(task) && <span>有一项分析正在进行</span>}
    </div>
    {error && <div className="monitoring-error" role="alert"><XCircle size={17} /><span>{error}</span><button onClick={() => setRefreshVersion(value => value + 1)} disabled={Boolean(action)}>重新加载</button></div>}
    {tab === "new" ? <section role="tabpanel" id="monitor-new-panel" aria-labelledby="monitor-new-tab">
      {task?.status === "completed" && !rangeExpanded ? <div className="monitoring-new-report-action"><span>本次分析已保存，可在历史报告中回看。</span><button onClick={() => setRangeExpanded(true)}>调整范围并新建分析<ArrowRight size={15} /></button></div> : <form className="monitoring-setup" onSubmit={create} aria-busy={Boolean(action)}>
        <div className="monitoring-setup-title"><div><h2>分析范围</h2></div><AIModelSelector user={user} compact disabled={loading || Boolean(action) || isRunning(task)} onStatusChange={setModelStatus} /></div>
        <div className="monitoring-controls">
          <label className="monitoring-student-field">分析对象<select aria-label="分析对象" value={studentId} onChange={event => changeStudent(event.target.value)} disabled={loading || Boolean(action) || isRunning(task)}>
            {!students.length && <option value="">{loading ? "正在读取学生…" : "暂无可分析的学生"}</option>}
            {students.map(student => <option key={student.id} value={String(student.id)}>{student.name}{student.external ? " · 上传材料" : ""}</option>)}
          </select></label>
          <label>统计周期<select aria-label="统计周期" value={period} onChange={event => changePeriod(event.target.value)} disabled={Boolean(action) || isRunning(task)}><option value="7">最近 7 天</option><option value="30">最近 30 天</option><option value="custom">自定义时间</option></select></label>
          <label>数据来源<select aria-label="数据来源" value={source} onChange={event => setSource(event.target.value)} disabled={Boolean(action) || isRunning(task)}>
            {Object.entries(SOURCE_LABELS).map(([value, label]) => <option key={value} value={value} disabled={selectedStudent?.external && value !== "upload"}>{label}</option>)}
          </select></label>
          <button className={`monitoring-create ${task?.status === "completed" ? "secondary" : ""}`} type="submit" disabled={!canCreate}>{action === "create" ? <LoaderCircle size={16} className="monitoring-spinner" /> : <ArrowRight size={16} />}{isRunning(task) ? "当前分析正在进行" : action === "create" ? "正在创建分析…" : "开始学情分析"}</button>
        </div>
        {modelStatus?.available === false && !isRunning(task) && <p className="monitoring-validation">当前模型尚未就绪，请先启动模型或选择已就绪的模型。</p>}
        {period === "custom" ? <div className="monitoring-custom-dates"><label>开始日期<input aria-label="开始日期" type="date" value={dates.startDate} max={dates.endDate || dateString(new Date())} onChange={event => setDates(current => ({ ...current, startDate: event.target.value }))} disabled={Boolean(action) || isRunning(task)} /></label><span>至</span><label>结束日期<input aria-label="结束日期" type="date" value={dates.endDate} min={dates.startDate} max={dateString(new Date())} onChange={event => setDates(current => ({ ...current, endDate: event.target.value }))} disabled={Boolean(action) || isRunning(task)} /></label>{invalidDate && <span className="monitoring-validation">请选择不晚于今天、跨度不超过 366 天的日期。</span>}</div> : <p className="monitoring-range-note">{dates.startDate} — {dates.endDate}</p>}
        {needsImport && <div className="monitoring-materials">
          <div className="monitoring-materials-heading"><div><strong>教师学习材料</strong><p>Excel／CSV 学习明细，可同时附上 PDF、Word 或 TXT 评语。</p></div>{teacher && <div className="monitoring-material-actions"><button type="button" onClick={downloadTemplate}>下载字段模板</button><label className="monitoring-upload"><Upload size={16} />{action === "upload" ? "正在读取材料…" : "上传学习材料"}<input type="file" multiple accept=".xlsx,.xls,.csv,.pdf,.docx,.txt" aria-label="上传学习材料" onChange={upload} disabled={Boolean(action) || isRunning(task)} /></label></div>}</div>
          <label className="monitoring-import-select">使用的材料批次<select aria-label="使用的材料批次" value={importId} onChange={event => { setImportId(event.target.value); if (preview && String(preview.id) !== event.target.value) setPreview(null); }} disabled={Boolean(action) || isRunning(task)}><option value="">选择已确认的教师材料</option>{imports.map(item => <option key={item.id} value={String(item.id)}>{item.fileName} · {item.status === "confirmed" ? "已确认" : "待核对"}</option>)}</select></label>
          {!teacher && !imports.length && <p className="monitoring-empty-inline">尚无可用的教师材料，请先使用平台学习记录进行分析。</p>}
          {preview && String(preview.id) === importId && <ImportPreview preview={preview} onConfirm={confirmImport} busy={Boolean(action)} />}
          {selectedImport && !importedStudentMatches && <p className="monitoring-validation">这份材料没有当前学生的记录，请切换学生或材料批次。</p>}
          <p className="monitoring-material-note">导入不改写平台课程进度。</p>
        </div>}
      </form>}
      {loading ? <div className="monitoring-loading" role="status"><LoaderCircle size={18} className="monitoring-spinner" />正在读取分析工作台…</div> : <AnalysisWorkspace task={task} selectedStudent={selectedStudent} dates={dates} source={source} pollError={pollError} onRefresh={() => task && view(task)} onRetry={retry} busy={Boolean(action)} onOpenReport={openReport} setPage={setPage} />}
    </section> : <section role="tabpanel" id="monitor-history-panel" aria-labelledby="monitor-history-tab">
      <div className="monitoring-history">
        <header><div><h2>已保存的分析文档</h2></div><span>{history.length} 份记录</span></header>
        {loading && <p role="status">正在读取历史报告…</p>}
        {!loading && !history.length && <div className="monitoring-history-empty"><FileText size={24} /><div><strong>还没有学情报告</strong></div><button onClick={() => changeTab("new")}>新建分析<ArrowRight size={15} /></button></div>}
        <ul>{history.map(item => <li key={item.id}>
          <FileText size={20} className="monitoring-document-icon" />
          <div className="monitoring-history-title"><strong>{taskName(item)}</strong><span>{item.studentName} · {item.startDate} — {item.endDate}</span></div>
          <div className="monitoring-history-meta"><time>{formatDate(item.createdAt)}</time><span>{SOURCE_LABELS[item.source] || "数据来源待确认"}</span></div>
          <span className={`monitoring-status ${item.status}`}>{STATUS_LABELS[item.status] || "状态待确认"}</span>
          <div className="monitoring-history-actions"><button onClick={() => openReport(item)}>查看</button><button onClick={() => download(item)} disabled={item.status !== "completed" || downloadId !== null}>{downloadId === item.id ? "下载中…" : "下载 Word"}</button></div>
        </li>)}</ul>
      </div>
    </section>}
  </main>;
}

function MonitoringReportDialog({ user, taskId, selection, setPage }) {
  const [task, setTask] = useState(null), [loading, setLoading] = useState(true);
  const [error, setError] = useState(""), [pollError, setPollError] = useState("");
  const [reload, setReload] = useState(0), [busy, setBusy] = useState(false), [downloadId, setDownloadId] = useState(null);
  const mounted = useRef(true), lock = useRef(false);
  const dialog = useRef(null), reportBody = useRef(null), titleId = useId();
  const closeReport = () => setPage("agents", { tab: selection?.tab || "new", preserveScroll: true });
  useEffect(() => {
    const element = dialog.current, trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    element.showModal();
    document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
    if (reportBody.current) reportBody.current.scrollTop = 0;
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setTask(null);
    getMonitoringTask(taskId).then(data => {
      if (!active) return;
      if (!data?.id || String(data.id) !== String(taskId)) throw new Error("报告不存在或你没有查看权限。");
      setTask(data); setPollError("");
    }).catch(cause => { if (active) setError(cause.message || "报告暂时无法读取，请重试。"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [taskId, user?.id, reload]);
  useEffect(() => {
    if (!isRunning(task)) return;
    let active = true, timer;
    const poll = async () => {
      try {
        const updated = await getMonitoringTask(task.id);
        if (!active) return;
        setTask(updated); setPollError("");
        if (isRunning(updated)) timer = window.setTimeout(poll, 2000);
      } catch (cause) {
        if (!active) return;
        setPollError(cause.message || "进度暂时无法读取，请重试。");
        timer = window.setTimeout(poll, 5000);
      }
    };
    timer = window.setTimeout(poll, 1200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [task?.id, task?.status]);
  const retry = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const updated = await retryMonitoringTask(task.id);
      if (mounted.current) { setTask(updated); setPollError(""); }
    } catch (cause) { if (mounted.current) setError(cause.message || "重试失败，请稍后再试。"); }
    finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  const download = async item => {
    if (lock.current) return;
    lock.current = true; setDownloadId(item.id); setError("");
    try { await saveMonitoringReport(item, () => mounted.current); }
    catch (cause) { if (mounted.current) setError(cause.message || "Word 报告下载失败，请重试。"); }
    finally { if (mounted.current) { lock.current = false; setDownloadId(null); } }
  };
  return <dialog ref={dialog} className="monitoring-page compact-record-dialog monitoring-report-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); closeReport(); }} onClose={closeReport}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = [...event.currentTarget.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus({ preventScroll: true }); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus({ preventScroll: true }); }
    }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeReport();
    }}>
    <header className="compact-record-dialog-header monitoring-report-dialog-header"><div><h2 id={titleId}>完整学情报告</h2><p>{task ? `${task.studentName} · ${taskName(task)} · ${task.startDate} — ${task.endDate}` : "查看本次分析的完整结果"}</p></div><button className="compact-record-dialog-close" type="button" aria-label="关闭完整报告" onClick={closeReport} autoFocus><X size={20} aria-hidden="true" /></button></header>
    <div ref={reportBody} className="compact-record-dialog-body monitoring-report-dialog-body" role="region" aria-label="完整报告内容" tabIndex={0}>
    {error && <div className="monitoring-error" role="alert"><XCircle size={17} /><span>{error}</span><button type="button" onClick={() => setReload(value => value + 1)} disabled={busy}>重新加载报告</button></div>}
    {loading ? <div className="monitoring-loading" role="status"><LoaderCircle size={18} className="monitoring-spinner" />正在读取报告…</div> : task && <AnalysisWorkspace task={task} fullReport pollError={pollError} onRefresh={() => setReload(value => value + 1)} onRetry={retry} busy={busy} onDownload={download} downloadId={downloadId} setPage={setPage} />}
    </div>
    <footer className="compact-record-dialog-footer"><button type="button" onClick={closeReport}>关闭</button></footer>
  </dialog>;
}

function ImportPreview({ preview, onConfirm, busy }) {
  return <section className="monitoring-import-preview" aria-label="上传材料核对">
    <div className="monitoring-preview-summary"><strong>{preview.status === "confirmed" ? "材料已确认" : "请核对识别结果"}</strong><span>{number(preview.rowCount)} 条学习记录 · {preview.students?.length ?? 0} 位学生</span></div>
    {preview.issues?.length > 0 && <ul className="monitoring-import-issues">{preview.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
    {preview.rows?.length > 0 && <div className="monitoring-preview-table"><table><thead><tr><th>学生</th><th>课程</th><th>学习日期</th><th className="num">分钟</th><th className="num">进度</th><th className="num">成绩</th></tr></thead><tbody>{preview.rows.slice(0, 5).map((row, index) => <tr key={index}><td>{row.studentName || row.studentKey || "未识别"}</td><td>{row.courseTitle || "—"}</td><td>{row.date || "—"}</td><td className="num">{number(row.minutes)}</td><td className="num">{numeric(row.progress) ? `${number(row.progress)}%` : "—"}</td><td className="num">{number(row.score)}</td></tr>)}</tbody></table></div>}
    {preview.rowCount > 5 && <p>预览前 5 条，共 {number(preview.rowCount)} 条记录。</p>}
    {preview.notes && <p>{preview.notes}</p>}
    {numeric(preview.duplicateCount) && Number(preview.duplicateCount) > 0 && <p>已去除 {number(preview.duplicateCount)} 条重复记录。</p>}
    {preview.commentPreview && <details className="monitoring-comment-preview"><summary>核对教师补充评语<ChevronDown size={13} /></summary><p>{preview.commentPreview}</p></details>}
    {preview.status !== "confirmed" && <button className="monitoring-confirm" type="button" disabled={!preview.canConfirm || busy} onClick={onConfirm}><Check size={16} />{busy ? "正在确认…" : "确认这份材料"}</button>}
    {preview.status === "confirmed" && <p className="monitoring-import-confirmed"><CheckCircle2 size={15} />核对完成，可用于本次分析。</p>}
  </section>;
}

function AnalysisWorkspace({ task, selectedStudent, dates, source, pollError, onRefresh, onRetry, busy, onDownload, downloadId, onOpenReport, fullReport = false, setPage }) {
  const steps = STEP_DEFAULTS.map(step => ({ ...step, ...(task?.steps?.find(item => item.id === step.id) || {}), status: task?.steps?.find(item => item.id === step.id)?.status || "pending" }));
  const completedSteps = steps.filter(step => step.status === "completed").length;
  const activeStep = steps.find(step => step.status === "running");
  return <div className={`monitoring-workspace${task?.status === "completed" ? fullReport ? " is-report-complete" : " is-preview" : ""}`}>
    <aside className="monitoring-process" aria-label="多智能体分析流程">
      <header><h2>多智能体分析流程</h2><span>{task ? `${completedSteps} / ${steps.length} 已完成` : "等待开始"}</span></header>
      <ol>{steps.map((step, index) => <li key={step.id} className={step.status} aria-current={step.status === "running" ? "step" : undefined}>
        <span className="monitoring-step-mark">{step.status === "completed" ? <Check size={15} /> : step.status === "running" ? <LoaderCircle size={16} className="monitoring-spinner" /> : step.status === "failed" ? <XCircle size={16} /> : <span>{index + 1}</span>}</span>
        <div><h3><span className="monitoring-step-full">{step.title}</span><span className="monitoring-step-compact">{{ collection: "数据整理", diagnosis: "学情诊断", planning: "学习规划", report: "报告核验" }[step.id] || step.title}</span></h3>{step.summary && <p>{step.summary}</p>}<span className="monitoring-step-state">{{ pending: "等待开始", running: "正在执行", completed: "已完成", failed: "需要重试" }[step.status]}</span>{step.content && <details><summary>查看步骤依据<ChevronDown size={13} /></summary><p className="monitoring-step-content">{step.content}</p></details>}</div>
      </li>)}</ol>
    </aside>
    <section className="monitoring-output" aria-label="学情分析结果" aria-busy={isRunning(task)}>
      {!task ? <div className="monitoring-ready">
        <div className="monitoring-ready-title"><FileText size={21} /><h2>待开始分析</h2></div>
        <dl><div><dt>分析对象</dt><dd>{selectedStudent?.name || "请选择学生"}</dd></div><div><dt>统计周期</dt><dd>{dates?.startDate} — {dates?.endDate}</dd></div><div><dt>数据来源</dt><dd>{SOURCE_LABELS[source]}</dd></div></dl>
      </div> : <>
        <header className="monitoring-output-heading"><div><span className="monitoring-kicker">{taskName(task)} · {task.studentName}</span><h2>{task.status === "completed" ? "学习分析报告" : task.status === "failed" ? "本次分析尚未完成" : "正在分析学习情况"}</h2><p>{task.startDate} — {task.endDate}<span> · {SOURCE_LABELS[task.source]}</span></p>{task.model && (fullReport || isRunning(task)) && <p className="monitoring-task-model">本次模型：{modelDisplayName(task.model)} · 重试沿用本次模型与数据</p>}</div><div className="monitoring-result-actions"><span className={`monitoring-status ${task.status}`}>{STATUS_LABELS[task.status]}</span>{fullReport && task.status === "completed" && task.report && onDownload && <button className="monitoring-download" data-action="secondary" onClick={() => onDownload(task)} disabled={downloadId !== null}><ArrowDownToLine size={16} />{downloadId === task.id ? "正在下载…" : "下载 Word 报告"}</button>}</div></header>
        {pollError && <div className="monitoring-error" role="alert"><span>{pollError}</span><button type="button" onClick={onRefresh} disabled={busy}>重新读取进度</button></div>}
        {isRunning(task) && <div className="monitoring-running" role="status"><LoaderCircle size={21} className="monitoring-spinner" /><div><strong>{activeStep?.title || "分析任务已保存"}</strong><p>{activeStep?.summary || "正在整理本次分析的学习数据。"}</p><span>可以切换页面，返回后继续查看。报告会自动保存。</span></div></div>}
        {task.status === "failed" && <div className="monitoring-task-error" role="alert"><XCircle size={22} /><div><strong>已保存完成的步骤和数据</strong><p>{task.error || "分析未能完成，请稍后重试。"}</p><button onClick={onRetry} disabled={busy}><RefreshCw size={15} />{busy ? "正在重试…" : "重试分析"}</button></div></div>}
        {task.status === "completed" && task.report && (fullReport ? <ReportView task={task} setPage={setPage} /> : <ReportPreview task={task} onOpen={onOpenReport} setPage={setPage} />)}
        {task.status === "completed" && !task.report && <div className="monitoring-empty-inline">报告内容暂未返回。<button type="button" onClick={onRefresh} disabled={busy}>重新读取报告</button></div>}
      </>}
    </section>
    {fullReport && task?.status === "completed" && <details className="monitoring-generation-record"><summary>查看报告生成过程<ChevronDown size={14} aria-hidden="true" /></summary><ol>{steps.map(step => <li key={step.id}><strong>{step.title}</strong><AnalysisText text={step.content || step.summary || "已完成"} /></li>)}</ol></details>}
  </div>;
}

function ReportPreview({ task, onOpen, setPage }) {
  const report = task.report, metrics = report.metrics || {};
  const courses = report.courses || [], topics = report.weakTopics || [];
  const accuracy = reportQuality(report).dimensions.find(item => item.key === "questionAccuracy")?.value;
  const items = [
    { label: "有效测验", value: metrics.assessmentCount, unit: "次" },
    { label: "测验均分", value: metrics.averageScore, unit: "分" },
    { label: "答题正确率", value: accuracy, unit: "%" },
    { label: "待巩固内容", value: topics.length, unit: "项" }
  ];
  return <section className="monitoring-report-preview" aria-label="学习报告预览">
    {(report.diagnosis || report.summary) && <div className="monitoring-preview-core"><h3>学习诊断</h3><p className="monitoring-preview-conclusion">{report.diagnosis || report.summary}</p></div>}
    <dl className="monitoring-metrics">{items.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{number(item.value)}{numeric(item.value) && <small>{item.unit}</small>}</dd></div>)}</dl>
    <div className="monitoring-preview-columns">
      <section aria-label="课程进度预览"><header><h3>课程进度</h3><span>共 {courses.length} 门 · 预览 {Math.min(2, courses.length)} 门</span></header><ul>{courses.slice(0, 2).map((course, index) => <li key={course.id ?? index}><div>{numeric(course.id) ? <button type="button" title={course.title} onClick={() => setPage("course", { courseId: course.id })}>{course.title}</button> : <strong>{course.title}</strong>}<span>{numeric(course.progressPercent) ? `${number(course.progressPercent)}%` : "—"}</span></div><div className="monitoring-course-bar"><span style={{ width: `${numeric(course.progressPercent) ? Math.max(0, Math.min(100, Number(course.progressPercent))) : 0}%` }} /></div></li>)}</ul>{!courses.length && <p className="monitoring-empty-inline">暂无课程进度记录。</p>}</section>
      <section aria-label="待巩固内容预览"><header><h3>待巩固内容</h3><span>共 {topics.length} 项 · 预览 {Math.min(2, topics.length)} 项</span></header><ul>{topics.slice(0, 2).map((topic, index) => <li key={index}><div><strong title={topic.title}>{topic.title}</strong><span>{numeric(topic.accuracy) ? `${number(topic.accuracy)}%` : "—"}</span></div><p>{numeric(topic.assessmentCount) ? `${number(topic.assessmentCount)} 次上传测验均分` : numeric(topic.questionCount) ? `${number(topic.questionCount)} 题作答记录` : "依据本次测验记录"}</p></li>)}</ul>{!topics.length && <p className="monitoring-empty-inline">暂无足够测验依据。</p>}</section>
    </div>
    <footer className="monitoring-preview-footer"><span><FileText size={16} aria-hidden="true" />{task.downloadUrl ? "Word 报告已生成" : "查看图文报告与文档"}</span><a href={`/agents?report=${encodeURIComponent(task.id)}`} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onOpen(task); }}>查看完整报告<ArrowUpRight size={16} aria-hidden="true" /></a></footer>
  </section>;
}

function ReportView({ task, setPage }) {
  const report = task.report, metrics = report.metrics || {};
  const metricItems = [
    { label: "纳入分析的课程", value: metrics.courseCount, unit: "门" },
    { label: "有记录的学习天数", value: metrics.activeDays, unit: "天" },
    { label: "记录的活跃时长", value: metrics.studyMinutes, unit: "分钟" },
    { label: "测验平均成绩", value: metrics.averageScore, unit: "分" }
  ];
  return <div className="monitoring-report">
    <section className="monitoring-report-section monitoring-performance-trends" aria-label="学习与测验趋势"><TrendChart data={report.trend || []} field="minutes" /><TrendChart data={report.trend || []} field="score" /></section>
    <MonitoringLearningQuality report={report} />
    <div className="monitoring-report-intro"><div><h3>分析结论</h3><AnalysisText text={report.conclusion || report.summary} /></div></div>
    <section className="monitoring-report-section"><header><h3>待巩固内容</h3><span>依据已提交的测验记录</span></header>{report.weakTopics?.length ? <ul className="monitoring-weak-list">{report.weakTopics.map((topic, index) => <li key={`${topic.title}-${index}`}><div><strong>{topic.title}</strong><p>{topic.reason || "结合近期作答，建议再次练习并核对讲义。"}</p></div><div className="monitoring-weak-score"><strong>{numeric(topic.accuracy) ? `${number(topic.accuracy)}%` : "—"}</strong><span>{numeric(topic.assessmentCount) ? `${number(topic.assessmentCount)} 次上传测验` : numeric(topic.questionCount) ? `${number(topic.questionCount)} 题记录` : "题数暂未记录"}</span></div></li>)}</ul> : <p className="monitoring-empty-inline">当前没有足够的测验依据标记薄弱知识点，未测验不等于薄弱。</p>}</section>
    <details className="monitoring-course-support"><summary>课程进度与学习记录（{metrics.courseCount ?? "—"} 门课程）<ChevronDown size={15} aria-hidden="true" /></summary><dl className="monitoring-metrics">{metricItems.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{number(item.value)}{numeric(item.value) && <small>{item.unit}</small>}</dd></div>)}</dl><CompletionChart data={report.completion || []} /><CourseProgress courses={report.courses || []} setPage={setPage} /></details>
    {report.dataNotes?.length > 0 && <details className="monitoring-data-notes"><summary>数据来源与统计说明<ChevronDown size={15} /></summary><ul>{report.dataNotes.map((note, index) => <li key={index}>{note}</li>)}</ul></details>}
    <section className="monitoring-learning-plan" aria-label="学习安排"><h3>学习安排</h3>{report.plan ? <AnalysisText text={report.plan} /> : <p className="monitoring-empty-inline">本次暂无具体学习安排。</p>}</section>
    <section className="monitoring-report-section monitoring-next-learning" aria-label="下一步学习建议"><header><h3>下一步学习建议</h3><span>结合本次学习与测验表现</span></header>{report.recommendations?.length ? <ol className="monitoring-recommendations">{report.recommendations.map((item, index) => <li key={`${item.title}-${index}`}><span className="monitoring-recommendation-number">{index + 1}</span><div><strong>{item.title}</strong><p>{item.reason}</p></div>{numeric(item.courseId) && <button onClick={() => setPage(item.lessonId ? "learn" : "course", { courseId: item.courseId, ...(item.lessonId ? { lessonId: item.lessonId } : {}) })}>去学习<ArrowRight size={14} /></button>}</li>)}</ol> : <p className="monitoring-empty-inline">本次没有返回具体课程建议，可结合报告继续整理学习目标。</p>}</section>
  </div>;
}

function TrendChart({ data, field }) {
  const [hovered, setHovered] = useState(null);
  const [width, setWidth] = useState(640), container = useRef(null);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(280, Math.round(element.clientWidth)));
    measure();
    if (!window.ResizeObserver) { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const unit = field === "minutes" ? "分钟" : "分";
  const points = data.filter(row => row.date && Number.isFinite(Date.parse(row.date))).map(row => ({ ...row, value: numeric(row[field]) ? Number(row[field]) : null })).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const values = points.filter(row => row.value !== null);
  const maximum = Math.max(...values.map(row => row.value), 0);
  const rawStep = maximum > 0 ? maximum / 4 : 1, magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const step = [1, 2, 5, 10].find(value => value * magnitude >= rawStep) * magnitude;
  const top = field === "score" ? 100 : step * 4;
  const w = width, h = 204, left = 48, right = 20, upper = 20, bottom = 40;
  const plotW = w - left - right, plotH = h - upper - bottom;
  const times = points.map(row => Date.parse(row.date)), first = Math.min(...times), last = Math.max(...times);
  const x = index => points.length === 1 ? left + plotW / 2 : left + (times[index] - first) / (last - first || 1) * plotW;
  const y = value => upper + plotH - value / top * plotH;
  let path = "", connected = false;
  points.forEach((row, index) => { if (row.value === null) { connected = false; return; } if (index > 0 && times[index] - times[index - 1] > 86400000) connected = false; path += `${connected ? "L" : "M"}${x(index)},${y(row.value)} `; connected = true; });
  const labelCount = Math.min(4, points.length);
  const labelIndexes = [...new Set(Array.from({ length: labelCount }, (_, index) => Math.round(index * (points.length - 1) / Math.max(1, labelCount - 1))))];
  const picked = hovered !== null ? points[hovered] : null;
  const tooltipX = hovered !== null ? Math.min(w - 174, Math.max(left, x(hovered) - 74)) : left;
  return <section ref={container} className="monitoring-chart monitoring-trend" aria-label={field === "minutes" ? "学习时长趋势" : "测验成绩趋势"}>
    <header><div><h3>{field === "minutes" ? "学习时长趋势" : "测验成绩趋势"}</h3><span>{field === "minutes" ? "按日记录，单位：分钟" : "按日记录，单位：分（0–100）"}</span></div></header>
    {values.length ? <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${field === "minutes" ? "每日学习分钟" : "每日测验成绩"}折线图`}>
      {[0, 1, 2, 3, 4].map(index => { const value = top / 4 * index; return <g key={index}><line x1={left} x2={w - right} y1={y(value)} y2={y(value)} className="monitoring-chart-grid" /><text x={left - 10} y={y(value) + 4} textAnchor="end">{number(value)}</text></g>; })}
      <path d={path} className="monitoring-chart-line" />
      {points.map((row, index) => {
        const previous = index > 0 && points[index - 1].value !== null && times[index] - times[index - 1] <= 86400000;
        const next = index < points.length - 1 && points[index + 1].value !== null && times[index + 1] - times[index] <= 86400000;
        return row.value !== null && !previous && !next && <circle key={index} cx={x(index)} cy={y(row.value)} r="3" className="monitoring-chart-dot" />;
      })}
      {labelIndexes.map(index => <text key={index} x={x(index)} y={h - 12} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}>{String(points[index].date).slice(5)}</text>)}
      {points.map((row, index) => {
        const slot = plotW / Math.max(1, points.length), start = Math.max(left, x(index) - slot / 2);
        return row.value !== null && <g key={row.date} tabIndex={0} role="button" aria-label={`${row.date}，${number(row.value)}${unit}`} onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(null)} onFocus={() => setHovered(index)} onBlur={() => setHovered(null)}><rect x={start} y={upper} width={Math.min(w - right - start, Math.max(12, slot))} height={plotH} fill="transparent" /><title>{row.date}：{number(row.value)}{unit}</title></g>;
      })}
      {picked && <g className="monitoring-chart-tooltip" pointerEvents="none"><line x1={x(hovered)} x2={x(hovered)} y1={upper} y2={h - bottom} /><circle cx={x(hovered)} cy={y(picked.value)} r="4" /><rect x={tooltipX} y="3" width="154" height="30" rx="4" /><text x={tooltipX + 9} y="23">{String(picked.date).slice(5)} · {number(picked.value)} {unit}</text></g>}
    </svg> : <div className="monitoring-chart-empty"><svg viewBox="0 0 420 120" aria-hidden="true"><line x1="36" x2="400" y1="92" y2="92" /><text x="22" y="96">0</text></svg><p>本周期没有可绘制的{field === "minutes" ? "逐日时长" : "测验成绩"}记录。</p></div>}
    <p className="monitoring-chart-note">{values.length === 1 ? "目前只有一个有记录的日期，继续记录后可查看变化。" : "空缺日期保留为空，不推算未记录的学习。"}</p>
  </section>;
}

function CompletionChart({ data }) {
  const parts = data.filter(row => numeric(row.value) && Number(row.value) >= 0);
  const total = parts.reduce((sum, row) => sum + Number(row.value), 0);
  const colours = { "已完成": "#2563EB", "学习中": "#89ACEF", "未开始": "#DCE4F0" };
  const radius = 55, circumference = 2 * Math.PI * radius;
  let offset = 0;
  return <section className="monitoring-chart monitoring-completion" aria-label="课程完成情况">
    <header><div><h3>课程完成情况</h3><span>本次纳入分析的课程</span></div></header>
    <div className="monitoring-ring-layout"><svg viewBox="0 0 150 150" role="img" aria-label={total ? parts.map(row => `${row.name} ${number(row.value)} 门`).join("，") : "暂无课程完成记录"}>
      <circle cx="75" cy="75" r={radius} fill="none" stroke="#E8EDF5" strokeWidth="10" />
      {total > 0 && parts.map(row => { const length = Number(row.value) / total * circumference, previous = offset; offset += length; return <circle key={row.name} cx="75" cy="75" r={radius} fill="none" stroke={colours[row.name] || "#AAB8CE"} strokeWidth="10" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-previous} transform="rotate(-90 75 75)"><title>{row.name}：{number(row.value)} 门</title></circle>; })}
      <text x="75" y="73" textAnchor="middle" className="monitoring-ring-total">{parts.length ? number(total) : "—"}</text><text x="75" y="96" textAnchor="middle">门课程</text>
    </svg><ul>{parts.map(row => <li key={row.name}><span className="monitoring-ring-swatch" style={{ backgroundColor: colours[row.name] || "#AAB8CE" }} /><span>{row.name}</span><strong>{number(row.value)}</strong></li>)}</ul></div>
    <p className="monitoring-chart-note">完成情况反映学习进度，知识掌握仍需结合测验。</p>
  </section>;
}

function CourseProgress({ courses, setPage }) {
  return <section className="monitoring-report-section monitoring-course-progress" aria-label="课程学习进度"><header><h3>课程学习进度</h3><span>{courses.length} 门课程</span></header>
    {courses.length ? <><div className="monitoring-course-axis"><span>0%</span><span>50%</span><span>100%</span></div><ul>{courses.map((course, index) => <li key={course.id ?? `${course.title}-${index}`}><div className="monitoring-course-label">{numeric(course.id) ? <button onClick={() => setPage("course", { courseId: course.id })}>{course.title}<ArrowRight size={13} /></button> : <strong>{course.title}</strong>}<span>{numeric(course.completedLessons) && numeric(course.totalLessons) ? `${number(course.completedLessons)}/${number(course.totalLessons)} 课时` : SOURCE_LABELS[course.source] || "本次学习记录"}</span><b>{numeric(course.progressPercent) ? `${number(course.progressPercent)}%` : "—"}</b></div><div className="monitoring-course-bar" role="meter" aria-label={course.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={numeric(course.progressPercent) ? Number(course.progressPercent) : undefined}><span style={{ width: `${numeric(course.progressPercent) ? Math.max(0, Math.min(100, Number(course.progressPercent))) : 0}%` }} /></div></li>)}</ul></> : <p className="monitoring-empty-inline">本次没有可核对的课程进度记录。</p>}
  </section>;
}
