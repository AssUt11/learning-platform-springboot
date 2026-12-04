import { inferLearningStage, stageLabel } from "./learningStages";

export const isExamCategory = value => typeof value === "string" ? value === "考研备考" : value?.name === "考研备考" || value?.categoryName === "考研备考";
export const examSubjectLabel = name => /^(?:计算机)?408$/.test(String(name || "")) ? "专业课（408）" : String(name || "").replace(/^考研/, "");
export const isExamCourse = course => isExamCategory(course) || /^考研/.test(course?.directionName || course?.subject || "");
export const courseGroupLabel = course => isExamCourse(course)
  ? examSubjectLabel(course.directionName || course.subject) || "考研课程"
  : stageLabel(course.learningStage || inferLearningStage(course.title, course.level));
