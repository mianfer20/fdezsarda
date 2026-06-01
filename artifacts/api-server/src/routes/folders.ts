import { Router, type IRouter } from "express";
import { db, foldersTable } from "@workspace/db";
import { eq, and, isNull } from "drizzle-orm";
import {
  ListFoldersQueryParams,
  ListFoldersResponse,
  CreateFolderBody,
  GetFolderParams,
  GetFolderResponse,
  UpdateFolderParams,
  UpdateFolderBody,
  UpdateFolderResponse,
  DeleteFolderParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/folders", async (req, res): Promise<void> => {
  const query = ListFoldersQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.moduleSlug) {
    conditions.push(eq(foldersTable.moduleSlug, query.data.moduleSlug));
  }
  if (query.data.parentId != null) {
    conditions.push(eq(foldersTable.parentId, query.data.parentId));
  } else if (query.data.parentId === null && query.data.moduleSlug) {
    conditions.push(isNull(foldersTable.parentId));
  }

  const folders = conditions.length > 0
    ? await db.select().from(foldersTable).where(and(...conditions)).orderBy(foldersTable.name)
    : await db.select().from(foldersTable).orderBy(foldersTable.name);

  res.json(ListFoldersResponse.parse(folders));
});

router.post("/folders", async (req, res): Promise<void> => {
  const body = CreateFolderBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [folder] = await db.insert(foldersTable).values({
    name: body.data.name,
    moduleSlug: body.data.moduleSlug ?? null,
    parentId: body.data.parentId ?? null,
  }).returning();
  res.status(201).json(GetFolderResponse.parse(folder));
});

router.get("/folders/:id", async (req, res): Promise<void> => {
  const params = GetFolderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [folder] = await db.select().from(foldersTable).where(eq(foldersTable.id, params.data.id));
  if (!folder) {
    res.status(404).json({ error: "Folder not found" });
    return;
  }
  res.json(GetFolderResponse.parse(folder));
});

router.patch("/folders/:id", async (req, res): Promise<void> => {
  const params = UpdateFolderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateFolderBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.name !== undefined) updates.name = body.data.name;
  if ("parentId" in body.data) updates.parentId = body.data.parentId ?? null;

  const [folder] = await db.update(foldersTable).set(updates).where(eq(foldersTable.id, params.data.id)).returning();
  if (!folder) {
    res.status(404).json({ error: "Folder not found" });
    return;
  }
  res.json(UpdateFolderResponse.parse(folder));
});

router.delete("/folders/:id", async (req, res): Promise<void> => {
  const params = DeleteFolderParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [folder] = await db.delete(foldersTable).where(eq(foldersTable.id, params.data.id)).returning();
  if (!folder) {
    res.status(404).json({ error: "Folder not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
