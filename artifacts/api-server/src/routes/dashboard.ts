import { Router, type IRouter } from "express";
import { db, modulesTable, documentsTable, debtorsTable, debtMovementsTable, moneyToPayTable, bankTransactionsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { GetDashboardSummaryResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/dashboard/summary", async (_req, res): Promise<void> => {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const [[debtTotal], [debtorCount], [moneyToPaySummary], [ingreso], [gasto], [docCount], [modCount]] = await Promise.all([
    db.select({
      total: sql<number>`COALESCE(SUM(CASE WHEN ${debtMovementsTable.type} = 'prestamo' THEN ${debtMovementsTable.amount}::numeric ELSE -(${debtMovementsTable.amount}::numeric) END), 0)`,
    }).from(debtMovementsTable),
    db.select({ count: sql<number>`COUNT(*)` }).from(debtorsTable),
    db.select({
      total: sql<number>`COALESCE(SUM(${moneyToPayTable.amount}::numeric), 0)`,
      count: sql<number>`COUNT(*)`,
    }).from(moneyToPayTable),
    db.select({ total: sql<number>`COALESCE(SUM(${bankTransactionsTable.amount}::numeric), 0)` })
      .from(bankTransactionsTable)
      .where(sql`${bankTransactionsTable.month} = ${currentMonth} AND ${bankTransactionsTable.type} = 'ingreso'`),
    db.select({ total: sql<number>`COALESCE(SUM(${bankTransactionsTable.amount}::numeric), 0)` })
      .from(bankTransactionsTable)
      .where(sql`${bankTransactionsTable.month} = ${currentMonth} AND ${bankTransactionsTable.type} = 'gasto'`),
    db.select({ count: sql<number>`COUNT(*)` }).from(documentsTable),
    db.select({ count: sql<number>`COUNT(*)` }).from(modulesTable),
  ]);

  res.json(GetDashboardSummaryResponse.parse({
    totalDebts: Number(debtTotal?.total ?? 0),
    totalMoneyToPay: Number(moneyToPaySummary?.total ?? 0),
    currentMonthBalance: Number(ingreso?.total ?? 0) - Number(gasto?.total ?? 0),
    documentCount: Number(docCount?.count ?? 0),
    moduleCount: Number(modCount?.count ?? 0),
    debtCount: Number(debtorCount?.count ?? 0),
    moneyToPayCount: Number(moneyToPaySummary?.count ?? 0),
  }));
});

export default router;
