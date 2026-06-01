import { pgTable, serial, varchar, numeric, date, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const moneyToPayTable = pgTable("moneytopay", {
  id: serial("id").primaryKey(),
  description: varchar("description", { length: 300 }).notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  date: date("date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertMoneyToPaySchema = createInsertSchema(moneyToPayTable).omit({ id: true, createdAt: true });
export type InsertMoneyToPay = z.infer<typeof insertMoneyToPaySchema>;
export type MoneyToPay = typeof moneyToPayTable.$inferSelect;
