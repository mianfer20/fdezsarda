import { pgTable, serial, varchar, text, numeric, boolean, integer, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const accountsTable = pgTable("accounts", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  bank: varchar("bank", { length: 100 }),
  iban: varchar("iban", { length: 34 }),
  holder: varchar("holder", { length: 200 }),
  manual: boolean("manual").default(false),
  currentBalance: numeric("current_balance", { precision: 14, scale: 2 }).default("0"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const accountTransactionsTable = pgTable("account_transactions", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id").references(() => accountsTable.id, { onDelete: "cascade" }),
  operationDate: date("operation_date").notNull(),
  valueDate: date("value_date"),
  concept: text("concept").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  balance: numeric("balance", { precision: 14, scale: 2 }),
  type: varchar("type", { length: 10 }),
  category: varchar("category", { length: 100 }),
  needsReview: boolean("needs_review").default(false),
  month: varchar("month", { length: 7 }),
  reference1: varchar("reference1", { length: 200 }),
  reference2: varchar("reference2", { length: 200 }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const transactionCategoriesTable = pgTable("transaction_categories", {
  id: serial("id").primaryKey(),
  groupName: varchar("group_name", { length: 100 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(),
});

export const insertAccountSchema = createInsertSchema(accountsTable).omit({ id: true, createdAt: true });
export type InsertAccount = z.infer<typeof insertAccountSchema>;
export type Account = typeof accountsTable.$inferSelect;

export const insertAccountTransactionSchema = createInsertSchema(accountTransactionsTable).omit({ id: true, createdAt: true });
export type InsertAccountTransaction = z.infer<typeof insertAccountTransactionSchema>;
export type AccountTransaction = typeof accountTransactionsTable.$inferSelect;

export const insertTransactionCategorySchema = createInsertSchema(transactionCategoriesTable).omit({ id: true });
export type TransactionCategory = typeof transactionCategoriesTable.$inferSelect;
