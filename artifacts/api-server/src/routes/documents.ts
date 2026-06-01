import { Router, type IRouter } from "express";
import multer from "multer";
import { db, documentsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  ListDocumentsQueryParams,
  ListDocumentsResponse,
  GetDocumentParams,
  GetDocumentResponse,
  DeleteDocumentParams,
} from "@workspace/api-zod";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const router: IRouter = Router();

router.get("/documents", async (req, res): Promise<void> => {
  const query = ListDocumentsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  const conditions = [];
  if (query.data.folderId != null) conditions.push(eq(documentsTable.folderId, query.data.folderId));
  if (query.data.moduleSlug) conditions.push(eq(documentsTable.moduleSlug, query.data.moduleSlug));

  const docs = conditions.length > 0
    ? await db.select({
        id: documentsTable.id,
        folderId: documentsTable.folderId,
        moduleSlug: documentsTable.moduleSlug,
        name: documentsTable.name,
        originalFilename: documentsTable.originalFilename,
        mimetype: documentsTable.mimetype,
        filesize: documentsTable.filesize,
        uploadedAt: documentsTable.uploadedAt,
      }).from(documentsTable).where(and(...conditions)).orderBy(documentsTable.uploadedAt)
    : await db.select({
        id: documentsTable.id,
        folderId: documentsTable.folderId,
        moduleSlug: documentsTable.moduleSlug,
        name: documentsTable.name,
        originalFilename: documentsTable.originalFilename,
        mimetype: documentsTable.mimetype,
        filesize: documentsTable.filesize,
        uploadedAt: documentsTable.uploadedAt,
      }).from(documentsTable).orderBy(documentsTable.uploadedAt);

  res.json(ListDocumentsResponse.parse(docs));
});

router.post("/documents/upload", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }
  const { name, folderId, moduleSlug } = req.body as {
    name?: string;
    folderId?: string;
    moduleSlug?: string;
  };
  if (!name) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  const [doc] = await db.insert(documentsTable).values({
    name,
    folderId: folderId ? parseInt(folderId, 10) : null,
    moduleSlug: moduleSlug ?? null,
    originalFilename: req.file.originalname,
    mimetype: req.file.mimetype,
    filesize: req.file.size,
    filedata: req.file.buffer,
  }).returning({
    id: documentsTable.id,
    folderId: documentsTable.folderId,
    moduleSlug: documentsTable.moduleSlug,
    name: documentsTable.name,
    originalFilename: documentsTable.originalFilename,
    mimetype: documentsTable.mimetype,
    filesize: documentsTable.filesize,
    uploadedAt: documentsTable.uploadedAt,
  });
  res.status(201).json(GetDocumentResponse.parse(doc));
});

router.get("/documents/:id", async (req, res): Promise<void> => {
  const params = GetDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [doc] = await db.select({
    id: documentsTable.id,
    folderId: documentsTable.folderId,
    moduleSlug: documentsTable.moduleSlug,
    name: documentsTable.name,
    originalFilename: documentsTable.originalFilename,
    mimetype: documentsTable.mimetype,
    filesize: documentsTable.filesize,
    uploadedAt: documentsTable.uploadedAt,
  }).from(documentsTable).where(eq(documentsTable.id, params.data.id));
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.json(GetDocumentResponse.parse(doc));
});

router.get("/documents/:id/download", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [doc] = await db.select().from(documentsTable).where(eq(documentsTable.id, id));
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.setHeader("Content-Type", doc.mimetype ?? "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${doc.originalFilename ?? doc.name}"`);
  res.send(doc.filedata);
});

router.delete("/documents/:id", async (req, res): Promise<void> => {
  const params = DeleteDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [doc] = await db.delete(documentsTable).where(eq(documentsTable.id, params.data.id)).returning();
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
