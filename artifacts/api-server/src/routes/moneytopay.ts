import { Router, type IRouter } from "express";
import { db, moneyToPayTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  ListMoneyToPayResponse,
  CreateMoneyToPayBody,
  GetMoneyToPaySummaryResponse,
  GetMoneyToPayParams,
  GetMoneyToPayResponse,
  UpdateMoneyToPayParams,
  UpdateMoneyToPayBody,
  UpdateMoneyToPayResponse,
  DeleteMoneyToPayParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/moneytopay/summary", async (_req, res): Promise<void> => {
  const [summary] = await db
    .select({
      total: sql<number>`COALESCE(SUM(${moneyToPayTable.amount}::numeric), 0)`,
      count: sql<number>`COUNT(*)`,
    })
    .from(moneyToPayTable)
    .where(sql`EXTRACT(YEAR FROM ${moneyToPayTable.date}::date) = EXTRACT(YEAR FROM CURRENT_DATE)`);
  res.json(GetMoneyToPaySummaryResponse.parse({
    total: Number(summary?.total ?? 0),
    count: Number(summary?.count ?? 0),
  }));
});

router.get("/moneytopay", async (_req, res): Promise<void> => {
  const items = await db.select().from(moneyToPayTable).orderBy(sql`${moneyToPayTable.date} DESC`);
  res.json(ListMoneyToPayResponse.parse(items.map(i => ({
    ...i,
    amount: Number(i.amount),
  }))));
});

router.post("/moneytopay", async (req, res): Promise<void> => {
  const body = CreateMoneyToPayBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [item] = await db.insert(moneyToPayTable).values({
    description: body.data.description,
    amount: String(body.data.amount),
    date: typeof body.data.date === "string" ? body.data.date : (body.data.date as Date).toISOString().slice(0, 10),
  }).returning();
  res.status(201).json(GetMoneyToPayResponse.parse({ ...item, amount: Number(item.amount) }));
});

router.get("/moneytopay/:id", async (req, res): Promise<void> => {
  const params = GetMoneyToPayParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [item] = await db.select().from(moneyToPayTable).where(eq(moneyToPayTable.id, params.data.id));
  if (!item) {
    res.status(404).json({ error: "Payment not found" });
    return;
  }
  res.json(GetMoneyToPayResponse.parse({ ...item, amount: Number(item.amount) }));
});

router.patch("/moneytopay/:id", async (req, res): Promise<void> => {
  const params = UpdateMoneyToPayParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateMoneyToPayBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.description !== undefined) updates.description = body.data.description;
  if (body.data.amount !== undefined) updates.amount = String(body.data.amount);
  if (body.data.date !== undefined) updates.date = body.data.date;

  const [item] = await db.update(moneyToPayTable).set(updates).where(eq(moneyToPayTable.id, params.data.id)).returning();
  if (!item) {
    res.status(404).json({ error: "Payment not found" });
    return;
  }
  res.json(UpdateMoneyToPayResponse.parse({ ...item, amount: Number(item.amount) }));
});

router.delete("/moneytopay/:id", async (req, res): Promise<void> => {
  const params = DeleteMoneyToPayParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [item] = await db.delete(moneyToPayTable).where(eq(moneyToPayTable.id, params.data.id)).returning();
  if (!item) {
    res.status(404).json({ error: "Payment not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
