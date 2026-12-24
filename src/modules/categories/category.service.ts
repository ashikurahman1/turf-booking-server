// Category logic. Public can list; only the admin creates, renames or deletes.
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../lib/http.js";

export async function listCategories() {
  return prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { turfs: true } } },
  });
}

export async function createCategory(name: string) {
  return prisma.category.create({ data: { name } });
}

export async function updateCategory(id: string, name: string) {
  const found = await prisma.category.findUnique({ where: { id } });
  if (!found) throw new ApiError(404, "Category not found");
  return prisma.category.update({ where: { id }, data: { name } });
}

export async function deleteCategory(id: string) {
  const turfs = await prisma.turf.count({ where: { categoryId: id } });
  if (turfs > 0) throw new ApiError(409, "This category still has turfs");
  await prisma.category.delete({ where: { id } });
}
