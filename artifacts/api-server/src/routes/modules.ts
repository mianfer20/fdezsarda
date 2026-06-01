import { Router, type IRouter } from "express";
import { db, modulesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetModuleParams, ListModulesResponse, GetModuleResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/modules", async (_req, res): Promise<void> => {
  const modules = await db.select().from(modulesTable).orderBy(modulesTable.id);
  res.json(ListModulesResponse.parse(modules));
});

router.get("/modules/:slug", async (req, res): Promise<void> => {
  const params = GetModuleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [mod] = await db.select().from(modulesTable).where(eq(modulesTable.slug, params.data.slug));
  if (!mod) {
    res.status(404).json({ error: "Module not found" });
    return;
  }
  res.json(GetModuleResponse.parse(mod));
});

export default router;
