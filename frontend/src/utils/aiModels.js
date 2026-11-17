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
