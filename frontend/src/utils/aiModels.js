const keyFor = userId => `learning-ai-model-${userId}`;
function currentUserId() {
  try { return JSON.parse(localStorage.getItem("learning_user") || "null")?.id; }
  catch { return null; }
}
export function getSelectedModel(userId = currentUserId()) {
  if (!userId) return "default";
  try {
    const id = localStorage.getItem(keyFor(userId));
    return id && /^[A-Za-z0-9_-]{1,200}$/.test(id) ? id : "default";
  } catch { return "default"; }
}
export function setSelectedModel(modelId, userId = currentUserId()) {
  if (!userId || !/^[A-Za-z0-9_-]{1,200}$/.test(modelId)) return;
  try { localStorage.setItem(keyFor(userId), modelId); } catch { /* Selection still applies to this view. */ }
  window.dispatchEvent(new CustomEvent("ai:model-change", { detail: { userId, modelId } }));
}
export function aiModelHeaders() { return { "X-AI-Model": getSelectedModel() }; }

export function modelDisplayName(model) {
  const label = String(model?.label || model?.model || model || "").trim();
  if (!label) return "学习助手";
  // Preserve configured human-readable names, and keep deployment identifiers
  // out of student-facing controls. API selection still uses the original ID.
  if (/qwen/i.test(label)) return "通义千问学习助手";
  if (/deepseek/i.test(label)) return "深度求索学习助手";
  if (/llama/i.test(label)) return "Llama 学习助手";
  if (/:|_q\d|q\d[_-]|[0-9]+b[-_]/i.test(label)) return "学习助手";
  return label;
}
