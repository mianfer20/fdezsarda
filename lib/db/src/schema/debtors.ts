import { pgTable, serial, varchar, text, numeric, integer, date, timestamp, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const debtorsTable = pgTable("debtors", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const debtMovementsTable = pgTable("debt_movements", {
  id: serial("id").primaryKey(),
  debtorId: integer("debtor_id").references(() => debtorsTable.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 10 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  description: text("description"),
  date: date("date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDebtorSchema = createInsertSchema(debtorsTable).omit({ id: true, createdAt: true });
export type InsertDebtor = z.infer<typeof insertDebtorSchema>;
export type Debtor = typeof debtorsTable.$inferSelect;

export const insertDebtMovementSchema = createInsertSchema(debtMovementsTable).omit({ id: true, createdAt: true });
export type InsertDebtMovement = z.infer<typeof insertDebtMovementSchema>;
export type DebtMovement = typeof debtMovementsTable.$inferSelect;
