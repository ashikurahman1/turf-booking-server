// HTTP layer for categories.
import { asyncHandler, ok } from "../../lib/http.js";
import { categorySchema, idParams } from "../../schemas.js";
import * as service from "./category.service.js";

export const list = asyncHandler(async (_req, res) => {
  const categories = await service.listCategories();
  ok(res, { categories }, "OK");
});

export const create = asyncHandler(async (req, res) => {
  const { name } = categorySchema.parse(req.body);
  const category = await service.createCategory(name);
  ok(res, { category }, "Category created", 201);
});

export const update = asyncHandler(async (req, res) => {
  const { name } = categorySchema.parse(req.body);
  const category = await service.updateCategory(idParams.parse(req.params).id, name);
  ok(res, { category }, "Category updated");
});

export const remove = asyncHandler(async (req, res) => {
  await service.deleteCategory(idParams.parse(req.params).id);
  ok(res, null, "Category deleted");
});
