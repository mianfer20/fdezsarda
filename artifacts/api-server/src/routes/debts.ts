import { Router, type IRouter } from "express";
import { db, debtsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  ListDebtsResponse,
  CreateDebtBody,
  GetDebtsSummaryResponse,
  GetDebtParams,
  GetDebtResponse,
  UpdateDebtParams,
  UpdateDebtBody,
  UpdateDebtResponse,
  DeleteDebtParams,
  RecordDebtPaymentParams,
  RecordDebtPaymentBody,
  RecordDebtPaymentResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/debts/summary", async (_req, res): Promise<void> => {
  const [summary] = await db
    .select({
      totalOriginal: sql<number>`COALESCE(SUM(${debtsTable.originalAmount}::numeric), 0)`,
      totalCurrent: sql<number>`COALESCE(SUM(${debtsTable.currentAmount}::numeric), 0)`,
      count: sql<number>`COUNT(*)`,
    })
    .from(debtsTable);
  res.json(GetDebtsSummaryResponse.parse({
    totalOriginal: Number(summary?.totalOriginal ?? 0),
    totalCurrent: Number(summary?.totalCurrent ?? 0),
    count: Number(summary?.count ?? 0),
  }));
});

router.get("/debts", async (_req, res): Promise<void> => {
  const debts = await db.select().from(debtsTable).orderBy(debtsTable.createdAt);
  res.json(ListDebtsResponse.parse(debts.map(d => ({
    ...d,
    originalAmount: Number(d.originalAmount),
    currentAmount: Number(d.currentAmount),
  }))));
});

router.post("/debts", async (req, res): Promise<void> => {
  const body = CreateDebtBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [debt] = await db.insert(debtsTable).values({
    debtorName: body.data.debtorName,
    description: body.data.description ?? null,
    originalAmount: String(body.data.originalAmount),
    currentAmount: String(body.data.currentAmount),
  }).returning();
  res.status(201).json(GetDebtResponse.parse({
    ...debt,
    originalAmount: Number(debt.originalAmount),
    currentAmount: Number(debt.currentAmount),
  }));
});

router.get("/debts/:id", async (req, res): Promise<void> => {
  const params = GetDebtParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [debt] = await db.select().from(debtsTable).where(eq(debtsTable.id, params.data.id));
  if (!debt) {
    res.status(404).json({ error: "Debt not found" });
    return;
  }
  res.json(GetDebtResponse.parse({
    ...debt,
    originalAmount: Number(debt.originalAmount),
    currentAmount: Number(debt.currentAmount),
  }));
});

router.patch("/debts/:id", async (req, res): Promise<void> => {
  const params = UpdateDebtParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateDebtBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.debtorName !== undefined) updates.debtorName = body.data.debtorName;
  if ("description" in body.data) updates.description = body.data.description ?? null;
  if (body.data.currentAmount !== undefined) updates.currentAmount = String(body.data.currentAmount);

  const [debt] = await db.update(debtsTable).set(updates).where(eq(debtsTable.id, params.data.id)).returning();
  if (!debt) {
    res.status(404).json({ error: "Debt not found" });
    return;
  }
  res.json(UpdateDebtResponse.parse({
    ...debt,
    originalAmount: Number(debt.originalAmount),
    currentAmount: Number(debt.currentAmount),
  }));
});

router.delete("/debts/:id", async (req, res): Promise<void> => {
  const params = DeleteDebtParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [debt] = await db.delete(debtsTable).where(eq(debtsTable.id, params.data.id)).returning();
  if (!debt) {
    res.status(404).json({ error: "Debt not found" });
    return;
  }
  res.sendStatus(204);
});

router.patch("/debts/:id/payment", async (req, res): Promise<void> => {
  const params = RecordDebtPaymentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = RecordDebtPaymentBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [existing] = await db.select().from(debtsTable).where(eq(debtsTable.id, params.data.id));
  if (!existing) {
    res.status(404).json({ error: "Debt not found" });
    return;
  }
  const newAmount = Math.max(0, Number(existing.currentAmount) - body.data.amount);
  const [debt] = await db
    .update(debtsTable)
    .set({ currentAmount: String(newAmount) })
    .where(eq(debtsTable.id, params.data.id))
    .returning();
  res.json(RecordDebtPaymentResponse.parse({
    ...debt,
    originalAmount: Number(debt.originalAmount),
    currentAmount: Number(debt.currentAmount),
  }));
});

export default router;
