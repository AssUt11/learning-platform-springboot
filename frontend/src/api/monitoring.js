import request from "../utils/request";

export const getMonitoringOptions = () => request("/monitoring/options");
export const getMonitoringTasks = () => request("/monitoring/tasks");
export const getMonitoringTask = (id) => request(`/monitoring/tasks/${encodeURIComponent(id)}`);
export const createMonitoringTask = (body) => request("/monitoring/tasks", { method: "POST", body, timeout: 30000 });
export const retryMonitoringTask = (id) => request(`/monitoring/tasks/${encodeURIComponent(id)}/retry`, { method: "POST", timeout: 30000 });
export const confirmMonitoringImport = (id, studentId) => request(`/monitoring/imports/${encodeURIComponent(id)}/confirm`, { method: "POST", body: { studentId } });
export const uploadMonitoringMaterials = (files, studentId) => {
  const body = new FormData();
  files.forEach(file => body.append("files", file));
  if (studentId) body.append("studentId", studentId);
  return request("/monitoring/imports", { method: "POST", body, timeout: 60000 });
};
export const downloadMonitoringReport = (id) => request(`/monitoring/tasks/${encodeURIComponent(id)}/download`, { responseType: "blob", timeout: 30000 });
