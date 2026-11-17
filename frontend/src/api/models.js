import request from "../utils/request";
export const getAiModels = options => request("/ai/models", { timeout: 15000, ...options });
export const startAiModel = id => request(`/ai/models/${encodeURIComponent(id)}/start`, { method: "POST", timeout: 15000 });
