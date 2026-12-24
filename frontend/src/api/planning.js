import request from "../utils/request";
export const getLearningProfile = () => request("/learning/profile");
export const saveLearningProfile = (answers) =>
  request("/learning/profile", { method: "PUT", body: JSON.stringify(answers) });
export const deferLearningPlan = () => request("/learning/profile/defer", { method: "POST" });
export const generateLearningPlan = (version) =>
  request("/learning/planning/preview", {
    method: "POST",
    body: JSON.stringify({ version }),
    timeout: 180000
  });
export const adoptLearningPlan = (previewId) =>
  request("/learning/planning/adopt", {
    method: "POST",
    body: JSON.stringify({ previewId }),
    timeout: 30000
  });
export const getCurrentLearningPlan = () => request("/learning/planning/current");
export const getClassicRoutes = () => request("/learning/planning/classic");
export const adoptClassicRoute = id => request(`/learning/planning/classic/${encodeURIComponent(id)}`, { method: "POST" });
export const getLearningPlanHistory = () => request("/learning/planning/history");
export const activateLearningPlan = pathId => request("/learning/planning/activate", { method: "POST", body: JSON.stringify({ pathId }) });
