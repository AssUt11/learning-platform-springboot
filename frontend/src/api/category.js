import request from "../utils/request";
import { cachedReference } from "../utils/referenceCache";

export const getCategories = (options) => cachedReference("/categories", () => request("/categories"), options);
export const getDirections = (categoryId, options) => cachedReference(`/categories/${categoryId}/directions`, () => request(`/categories/${categoryId}/directions`), options);
export const getKnowledgeCategoryTree = (options) => cachedReference("/knowledge/categories/tree", () => request("/knowledge/categories/tree"), options);
