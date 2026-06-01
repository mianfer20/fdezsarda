import { Router, type IRouter } from "express";
import { db, bankTransactionsTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import {
  ListBankTransactionsQueryParams,
  ListBankTransactionsResponse,
  CreateBankTransactionBody,
  GetBankTransactionsSummaryQueryParams,
  GetBankTransactionsSummaryResponse,
  GetBankTransactionParams,
  GetBankTransactionResponse,
  UpdateBankTransactionParams,
  UpdateBankTransactionBody,
  UpdateBankTransactionResponse,
  DeleteBankTransactionParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/bank-transactions/summary", async (req, res): Promise<void> => {
  const query = GetBankTransactionsSummaryQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const month = query.data.month ?? new Date().toISOString().slice(0, 7);

  const [ingreso] = await db
    .select({ total: sql<number>`COALESCE(SUM(${bankTransactionsTable.amount}::numeric), 0)` })
    .from(bankTransactionsTable)
    .where(and(eq(bankTransactionsTable.month, month), eq(bankTransactionsTable.type, "ingreso")));

  const [gasto] = await db
    .select({ total: sql<number>`COALESCE(SUM(${bankTransactionsTable.amount}::numeric), 0)` })
    .from(bankTransactionsTable)
    .where(and(eq(bankTransactionsTable.month, month), eq(bankTransactionsTable.type, "gasto")));

  const byCategory = await db
    .select({
      category: bankTransactionsTable.category,
      type: bankTransactionsTable.type,
      total: sql<number>`COALESCE(SUM(${bankTransactionsTable.amount}::numeric), 0)`,
    })
    .from(bankTransactionsTable)
    .where(eq(bankTransactionsTable.month, month))
    .groupBy(bankTransactionsTable.category, bankTransactionsTable.type);

  const totalIngreso = Number(ingreso?.total ?? 0);
  const totalGasto = Number(gasto?.total ?? 0);

  res.json(GetBankTransactionsSummaryResponse.parse({
    month,
    totalIngreso,
    totalGasto,
    balance: totalIngreso - totalGasto,
    byCategory: byCategory.map(r => ({
      category: r.category,
      type: r.type ?? "ingreso",
      total: Number(r.total),
    })),
  }));
});

router.get("/bank-transactions", async (req, res): Promise<void> => {
  const query = ListBankTransactionsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.month) conditions.push(eq(bankTransactionsTable.month, query.data.month));
  if (query.data.type) conditions.push(eq(bankTransactionsTable.type, query.data.type));
  if (query.data.category) conditions.push(eq(bankTransactionsTable.category, query.data.category));

  const txs = conditions.length > 0
    ? await db.select().from(bankTransactionsTable).where(and(...conditions)).orderBy(bankTransactionsTable.date)
    : await db.select().from(bankTransactionsTable).orderBy(bankTransactionsTable.date);

  res.json(ListBankTransactionsResponse.parse(txs.map(t => ({
    ...t,
    amount: Number(t.amount),
    manuallyClassified: t.manuallyClassified ?? false,
  }))));
});

router.post("/bank-transactions", async (req, res): Promise<void> => {
  const body = CreateBankTransactionBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [tx] = await db.insert(bankTransactionsTable).values({
    month: body.data.month,
    date: typeof body.data.date === "string" ? body.data.date : (body.data.date as Date).toISOString().slice(0, 10),
    description: body.data.description,
    amount: String(body.data.amount),
    type: body.data.type ?? null,
    category: body.data.category ?? null,
    subcategory: body.data.subcategory ?? null,
    manuallyClassified: body.data.manuallyClassified ?? false,
  }).returning();
  res.status(201).json(GetBankTransactionResponse.parse({
    ...tx,
    amount: Number(tx.amount),
    manuallyClassified: tx.manuallyClassified ?? false,
  }));
});

router.get("/bank-transactions/:id", async (req, res): Promise<void> => {
  const params = GetBankTransactionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [tx] = await db.select().from(bankTransactionsTable).where(eq(bankTransactionsTable.id, params.data.id));
  if (!tx) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  res.json(GetBankTransactionResponse.parse({
    ...tx,
    amount: Number(tx.amount),
    manuallyClassified: tx.manuallyClassified ?? false,
  }));
});

router.patch("/bank-transactions/:id", async (req, res): Promise<void> => {
  const params = UpdateBankTransactionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateBankTransactionBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const updates: Record<string, unknown> = {};
  if (body.data.description !== undefined) updates.description = body.data.description;
  if (body.data.amount !== undefined) updates.amount = String(body.data.amount);
  if ("type" in body.data) updates.type = body.data.type ?? null;
  if ("category" in body.data) updates.category = body.data.category ?? null;
  if ("subcategory" in body.data) updates.subcategory = body.data.subcategory ?? null;
  if (body.data.manuallyClassified !== undefined) updates.manuallyClassified = body.data.manuallyClassified;

  const [tx] = await db.update(bankTransactionsTable).set(updates).where(eq(bankTransactionsTable.id, params.data.id)).returning();
  if (!tx) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  res.json(UpdateBankTransactionResponse.parse({
    ...tx,
    amount: Number(tx.amount),
    manuallyClassified: tx.manuallyClassified ?? false,
  }));
});

router.delete("/bank-transactions/:id", async (req, res): Promise<void> => {
  const params = DeleteBankTransactionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [tx] = await db.delete(bankTransactionsTable).where(eq(bankTransactionsTable.id, params.data.id)).returning();
  if (!tx) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
