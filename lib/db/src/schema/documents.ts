import { pgTable, serial, varchar, integer, timestamp, customType } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

const bytea = customType<{ data: Buffer; notNull: false; default: false }>({
  dataType() {
    return "bytea";
  },
});

export const documentsTable = pgTable("documents", {
  id: serial("id").primaryKey(),
  folderId: integer("folder_id"),
  moduleSlug: varchar("module_slug", { length: 50 }),
  name: varchar("name", { length: 300 }).notNull(),
  originalFilename: varchar("original_filename", { length: 300 }),
  mimetype: varchar("mimetype", { length: 100 }),
  filesize: integer("filesize"),
  filedata: bytea("filedata").notNull(),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertDocumentSchema = createInsertSchema(documentsTable).omit({ id: true, uploadedAt: true });
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documentsTable.$inferSelect;
