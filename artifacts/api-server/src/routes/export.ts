import { Router, type IRouter } from "express";
import { db, accountsTable, accountTransactionsTable, transactionCategoriesTable, debtorsTable, debtMovementsTable, moneyToPayTable, foldersTable, documentsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/export", async (_req, res): Promise<void> => {
  const [
    accounts,
    transactions,
    categories,
    debtors,
    debtMovements,
    moneytopay,
    folders,
    documents,
  ] = await Promise.all([
    db.select().from(accountsTable),
    db.select().from(accountTransactionsTable),
    db.select().from(transactionCategoriesTable),
    db.select().from(debtorsTable),
    db.select().from(debtMovementsTable),
    db.select().from(moneyToPayTable),
    db.select().from(foldersTable),
    // Exclude filedata — select all columns except it
    db.select({
      id: documentsTable.id,
      folderId: documentsTable.folderId,
      moduleSlug: documentsTable.moduleSlug,
      name: documentsTable.name,
      originalFilename: documentsTable.originalFilename,
      mimetype: documentsTable.mimetype,
      filesize: documentsTable.filesize,
      uploadedAt: documentsTable.uploadedAt,
    }).from(documentsTable),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    accounts: accounts.map(r => ({ ...r, currentBalance: Number(r.currentBalance ?? 0) })),
    transactions: transactions.map(r => ({ ...r, amount: Number(r.amount), balance: r.balance !== null ? Number(r.balance) : null })),
    debtors,
    debt_movements: debtMovements.map(r => ({ ...r, amount: Number(r.amount) })),
    moneytopay: moneytopay.map(r => ({ ...r, amount: Number(r.amount) })),
    folders,
    documents_metadata: documents,
    transaction_categories: categories,
  };

  res.setHeader("Content-Type", "application/json");
  res.json(payload);
});

export default router;
