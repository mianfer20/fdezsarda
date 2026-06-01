import { Router, type IRouter } from "express";
import { db, debtorsTable, debtMovementsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  ListDebtorsResponse,
  ListDebtorsResponseItem,
  CreateDebtorBody,
  ListDebtMovementsResponse,
  ListDebtMovementsResponseItem,
  CreateDebtMovementBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Helper: compute saldo_vivo for a debtor
async function getSaldoVivo(debtorId: number): Promise<number> {
  const [row] = await db
    .select({
      saldo: sql<string>`COALESCE(SUM(CASE WHEN ${debtMovementsTable.type} = 'prestamo' THEN ${debtMovementsTable.amount}::numeric ELSE -(${debtMovementsTable.amount}::numeric) END), 0)`,
    })
    .from(debtMovementsTable)
    .where(eq(debtMovementsTable.debtorId, debtorId));
  return Number(row?.saldo ?? 0);
}

// GET /api/debtors
router.get("/debtors", async (_req, res): Promise<void> => {
  const debtors = await db.select().from(debtorsTable).orderBy(debtorsTable.name);

  const withBalances = await Promise.all(
    debtors.map(async (d) => ({
      id: d.id,
      name: d.name,
      notes: d.notes ?? null,
      saldoVivo: await getSaldoVivo(d.id),
      createdAt: d.createdAt?.toISOString() ?? new Date().toISOString(),
    }))
  );

  res.json(ListDebtorsResponse.parse(withBalances));
});

// POST /api/debtors
router.post("/debtors", async (req, res): Promise<void> => {
  const body = CreateDebtorBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Invalid input", details: body.error.issues });
    return;
  }
  const [debtor] = await db.insert(debtorsTable).values({
    name: body.data.name,
    notes: body.data.notes ?? null,
  }).returning();

  res.status(201).json(ListDebtorsResponseItem.parse({
    id: debtor.id,
    name: debtor.name,
    notes: debtor.notes ?? null,
    saldoVivo: 0,
    createdAt: debtor.createdAt?.toISOString() ?? new Date().toISOString(),
  }));
});

// DELETE /api/debtors/:id
router.delete("/debtors/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const existing = await db.select().from(debtorsTable).where(eq(debtorsTable.id, id));
  if (!existing.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  await db.delete(debtorsTable).where(eq(debtorsTable.id, id));
  res.status(204).send();
});

// GET /api/debtors/:id/movements
router.get("/debtors/:id/movements", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const existing = await db.select().from(debtorsTable).where(eq(debtorsTable.id, id));
  if (!existing.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const movements = await db
    .select()
    .from(debtMovementsTable)
    .where(eq(debtMovementsTable.debtorId, id))
    .orderBy(debtMovementsTable.date);

  res.json(ListDebtMovementsResponse.parse(
    movements.map((m) => ({
      id: m.id,
      debtorId: m.debtorId!,
      type: m.type,
      amount: Number(m.amount),
      description: m.description ?? null,
      date: typeof m.date === "string" ? m.date : (m.date as unknown as Date).toISOString?.().slice(0, 10) ?? m.date,
      createdAt: m.createdAt?.toISOString() ?? new Date().toISOString(),
    }))
  ));
});

// POST /api/debtors/:id/movements
router.post("/debtors/:id/movements", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const existing = await db.select().from(debtorsTable).where(eq(debtorsTable.id, id));
  if (!existing.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  const body = CreateDebtMovementBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Invalid input", details: body.error.issues });
    return;
  }

  const [movement] = await db.insert(debtMovementsTable).values({
    debtorId: id,
    type: body.data.type,
    amount: String(body.data.amount),
    description: body.data.description ?? null,
    date: typeof body.data.date === "string" ? body.data.date : (body.data.date as Date).toISOString().slice(0, 10),
  }).returning();

  res.status(201).json(ListDebtMovementsResponseItem.parse({
    id: movement.id,
    debtorId: movement.debtorId!,
    type: movement.type,
    amount: Number(movement.amount),
    description: movement.description ?? null,
    date: typeof movement.date === "string" ? movement.date : (movement.date as unknown as Date).toISOString?.().slice(0, 10) ?? movement.date,
    createdAt: movement.createdAt?.toISOString() ?? new Date().toISOString(),
  }));
});

export default router;
