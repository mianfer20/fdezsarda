import { Router, type IRouter } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { db, accountsTable, accountTransactionsTable, transactionCategoriesTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });

// ─── helpers ────────────────────────────────────────────────────────────────

function toDate(raw: string | number): string {
  if (typeof raw === "number") {
    // Excel serial date
    const d = XLSX.SSF.parse_date_code(raw);
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(raw).trim();
  // DD/MM/YYYY
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s.slice(0, 10);
}

function toMonth(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function toAmount(raw: string | number): number {
  if (typeof raw === "number") return raw;
  return parseFloat(String(raw).replace(/\./g, "").replace(",", "."));
}

function serializeAccount(a: typeof accountsTable.$inferSelect) {
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    bank: a.bank ?? null,
    iban: a.iban ?? null,
    holder: a.holder ?? null,
    manual: a.manual ?? false,
    currentBalance: Number(a.currentBalance ?? 0),
    createdAt: a.createdAt?.toISOString() ?? new Date().toISOString(),
  };
}

function serializeTx(t: typeof accountTransactionsTable.$inferSelect) {
  return {
    id: t.id,
    accountId: t.accountId!,
    operationDate: typeof t.operationDate === "string" ? t.operationDate : (t.operationDate as unknown as Date)?.toISOString?.().slice(0, 10) ?? t.operationDate,
    valueDate: t.valueDate ? (typeof t.valueDate === "string" ? t.valueDate : (t.valueDate as unknown as Date)?.toISOString?.().slice(0, 10)) : null,
    concept: t.concept,
    amount: Number(t.amount),
    balance: t.balance !== null && t.balance !== undefined ? Number(t.balance) : null,
    type: t.type ?? null,
    category: t.category ?? null,
    needsReview: t.needsReview ?? false,
    month: t.month ?? null,
    reference1: t.reference1 ?? null,
    reference2: t.reference2 ?? null,
    createdAt: t.createdAt?.toISOString() ?? new Date().toISOString(),
  };
}

// ─── GET /api/accounts ───────────────────────────────────────────────────────
router.get("/accounts", async (_req, res): Promise<void> => {
  const accounts = await db.select().from(accountsTable).orderBy(accountsTable.id);
  res.json(accounts.map(serializeAccount));
});

// ─── PATCH /api/accounts/:id/balance ────────────────────────────────────────
router.patch("/accounts/:id/balance", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const { balance } = req.body as { balance: number };
  if (typeof balance !== "number") {
    res.status(400).json({ error: "balance must be a number" });
    return;
  }
  const [acc] = await db
    .update(accountsTable)
    .set({ currentBalance: String(balance) })
    .where(eq(accountsTable.id, id))
    .returning();
  if (!acc) { res.status(404).json({ error: "Not found" }); return; }
  res.json(serializeAccount(acc));
});

// ─── GET /api/accounts/:id/transactions ─────────────────────────────────────
router.get("/accounts/:id/transactions", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const { month, category, needs_review } = req.query as Record<string, string>;

  const existing = await db.select({ id: accountsTable.id }).from(accountsTable).where(eq(accountsTable.id, id));
  if (!existing.length) { res.status(404).json({ error: "Not found" }); return; }

  let query = db.select().from(accountTransactionsTable)
    .where(eq(accountTransactionsTable.accountId, id))
    .$dynamic();

  if (month) {
    query = query.where(eq(accountTransactionsTable.month, month)) as typeof query;
  }
  if (category) {
    query = query.where(eq(accountTransactionsTable.category, category)) as typeof query;
  }
  if (needs_review === "true") {
    query = query.where(eq(accountTransactionsTable.needsReview, true)) as typeof query;
  }

  const txs = await db.select().from(accountTransactionsTable)
    .where(
      and(
        eq(accountTransactionsTable.accountId, id),
        ...(month ? [eq(accountTransactionsTable.month, month)] : []),
        ...(category ? [eq(accountTransactionsTable.category, category)] : []),
        ...(needs_review === "true" ? [eq(accountTransactionsTable.needsReview, true)] : []),
      )
    )
    .orderBy(desc(accountTransactionsTable.operationDate));

  res.json(txs.map(serializeTx));
});

// ─── POST /api/accounts/:id/upload ──────────────────────────────────────────
router.post("/accounts/:id/upload", upload.single("file"), async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const [account] = await db.select().from(accountsTable).where(eq(accountsTable.id, id));
  if (!account) { res.status(404).json({ error: "Not found" }); return; }
  if (!req.file) { res.status(400).json({ error: "No file uploaded" }); return; }

  let rows: (string | number)[][];
  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer", cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" }) as (string | number)[][];
  } catch {
    res.status(400).json({ error: "Cannot parse file" });
    return;
  }

  const bank = (account.bank ?? "").toLowerCase();
  const isSantander = bank.includes("santander");
  const isSabadell = bank.includes("sabadell");

  let headerRowIdx = -1;
  if (isSantander) {
    headerRowIdx = rows.findIndex(r => String(r[0]).startsWith("FECHA OPERACIÓN") || String(r[0]).startsWith("FECHA OPERACION"));
  } else if (isSabadell) {
    headerRowIdx = rows.findIndex(r => String(r[0]).startsWith("F. Operativa"));
  }

  if (headerRowIdx === -1) {
    res.status(422).json({ error: "Could not find header row in file" });
    return;
  }

  const dataRows = rows.slice(headerRowIdx + 1).filter(r => r[0] !== "" && r[0] !== undefined);

  let inserted = 0;
  let skipped = 0;
  let firstBalance: number | null = null;
  let firstMonth: string | null = null;

  for (const row of dataRows) {
    let operationDate: string, valueDate: string | null, concept: string, amount: number, balance: number | null;

    if (isSantander) {
      if (!row[0] || !row[2]) continue;
      operationDate = toDate(row[0]);
      valueDate = row[1] ? toDate(row[1]) : null;
      concept = String(row[2]).trim();
      amount = toAmount(row[3]);
      balance = row[4] !== "" ? toAmount(row[4]) : null;
    } else if (isSabadell) {
      if (!row[0] || !row[1]) continue;
      operationDate = toDate(row[0]);
      concept = String(row[1]).trim();
      valueDate = row[2] ? toDate(row[2]) : null;
      amount = toAmount(row[3]);
      balance = row[4] !== "" ? toAmount(row[4]) : null;
    } else {
      continue;
    }

    if (!operationDate || !concept || isNaN(amount)) continue;

    const month = toMonth(operationDate);
    if (!firstMonth) firstMonth = month;
    if (firstBalance === null && balance !== null) firstBalance = balance;

    // Dedup check
    const [existing] = await db.select({ id: accountTransactionsTable.id })
      .from(accountTransactionsTable)
      .where(
        and(
          eq(accountTransactionsTable.accountId, id),
          eq(accountTransactionsTable.operationDate, operationDate),
          eq(accountTransactionsTable.concept, concept),
          eq(accountTransactionsTable.amount, String(amount)),
        )
      )
      .limit(1);

    if (existing) { skipped++; continue; }

    await db.insert(accountTransactionsTable).values({
      accountId: id,
      operationDate,
      valueDate: valueDate ?? undefined,
      concept,
      amount: String(amount),
      balance: balance !== null ? String(balance) : undefined,
      type: amount > 0 ? "ingreso" : "gasto",
      category: undefined,
      needsReview: true,
      month,
    });
    inserted++;
  }

  // Update account balance with first row's balance
  if (firstBalance !== null) {
    await db.update(accountsTable)
      .set({ currentBalance: String(firstBalance) })
      .where(eq(accountsTable.id, id));
  }

  res.json({ inserted, skipped, month: firstMonth ?? "" });
});

// ─── PATCH /api/account-transactions/:id ────────────────────────────────────
router.patch("/account-transactions/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const { category, needsReview } = req.body as { category?: string; needsReview?: boolean };

  const updates: Partial<{ category: string; needsReview: boolean }> = {};
  if (category !== undefined) updates.category = category;
  if (needsReview !== undefined) updates.needsReview = needsReview;

  const [tx] = await db.update(accountTransactionsTable)
    .set(updates)
    .where(eq(accountTransactionsTable.id, id))
    .returning();

  if (!tx) { res.status(404).json({ error: "Not found" }); return; }
  res.json(serializeTx(tx));
});

// ─── GET /api/account-transactions/summary ───────────────────────────────────
router.get("/account-transactions/summary", async (req, res): Promise<void> => {
  const { month, account_id } = req.query as { month?: string; account_id?: string };
  const currentMonth = month ?? new Date().toISOString().slice(0, 7);

  const baseWhere = and(
    eq(accountTransactionsTable.month, currentMonth),
    ...(account_id ? [eq(accountTransactionsTable.accountId, Number(account_id))] : []),
  );

  const [[ingresos], [gastos], byCategory] = await Promise.all([
    db.select({ total: sql<number>`COALESCE(SUM(${accountTransactionsTable.amount}::numeric), 0)` })
      .from(accountTransactionsTable)
      .where(and(baseWhere, eq(accountTransactionsTable.type, "ingreso"))),
    db.select({ total: sql<number>`COALESCE(SUM(ABS(${accountTransactionsTable.amount}::numeric)), 0)` })
      .from(accountTransactionsTable)
      .where(and(baseWhere, eq(accountTransactionsTable.type, "gasto"))),
    db.select({
      category: accountTransactionsTable.category,
      type: accountTransactionsTable.type,
      total: sql<number>`SUM(ABS(${accountTransactionsTable.amount}::numeric))`,
    })
      .from(accountTransactionsTable)
      .where(baseWhere)
      .groupBy(accountTransactionsTable.category, accountTransactionsTable.type)
      .orderBy(sql`SUM(ABS(${accountTransactionsTable.amount}::numeric)) DESC`),
  ]);

  const totalIngreso = Number(ingresos?.total ?? 0);
  const totalGasto = Number(gastos?.total ?? 0);

  // Join with categories to get group names
  const cats = await db.select().from(transactionCategoriesTable);
  const catMap = new Map(cats.map(c => [c.category, c.groupName]));

  res.json({
    month: currentMonth,
    totalIngreso,
    totalGasto,
    balance: totalIngreso - totalGasto,
    byCategory: byCategory.map(r => ({
      category: r.category ?? null,
      groupName: r.category ? (catMap.get(r.category) ?? null) : null,
      total: Number(r.total),
      type: r.type ?? "gasto",
    })),
  });
});

// ─── GET /api/account-transactions/pending-review ────────────────────────────
router.get("/account-transactions/pending-review", async (_req, res): Promise<void> => {
  const txs = await db.select().from(accountTransactionsTable)
    .where(eq(accountTransactionsTable.needsReview, true))
    .orderBy(desc(accountTransactionsTable.operationDate));
  res.json(txs.map(serializeTx));
});

// ─── GET /api/transaction-categories ─────────────────────────────────────────
router.get("/transaction-categories", async (_req, res): Promise<void> => {
  const cats = await db.select().from(transactionCategoriesTable).orderBy(transactionCategoriesTable.groupName, transactionCategoriesTable.category);
  const grouped = new Map<string, string[]>();
  for (const c of cats) {
    if (!grouped.has(c.groupName)) grouped.set(c.groupName, []);
    grouped.get(c.groupName)!.push(c.category);
  }
  res.json([...grouped.entries()].map(([groupName, categories]) => ({ groupName, categories })));
});

export default router;
