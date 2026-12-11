import { and, count, desc, eq, inArray, like, or } from "drizzle-orm";
import { getDb } from "@/db";
import { materials } from "@/db/schema";
import { jsonError } from "@/lib/auth";

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 60;

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const exam = url.searchParams.get("exam");
    const category = url.searchParams.get("category");
    const group = url.searchParams.get("group");
    const format = url.searchParams.get("format");
    const query = url.searchParams.get("q")?.trim();
    const requestedPage = Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1)));
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(url.searchParams.get("pageSize")) || DEFAULT_PAGE_SIZE)));
    const conditions = [];
    if (exam === "CET-4" || exam === "CET-6") conditions.push(eq(materials.exam, exam));
    if (category) conditions.push(eq(materials.category, category));
    if (group === "reading") conditions.push(inArray(materials.category, ["阅读", "仔细阅读", "选词填空", "长篇阅读"]));
    if (group === "output") conditions.push(inArray(materials.category, ["写作", "翻译"]));
    if (format) conditions.push(eq(materials.format, format));
    if (query) conditions.push(or(like(materials.title, `%${query}%`), like(materials.sourcePath, `%${query}%`))!);
    const where = conditions.length ? and(...conditions) : undefined;
    const db = getDb();
    const selectPage = (page: number) => db.select({
      id: materials.id,
      exam: materials.exam,
      category: materials.category,
      title: materials.title,
      year: materials.year,
      format: materials.format,
      previewPath: materials.previewPath,
      sizeBytes: materials.sizeBytes,
      questionCount: materials.questionCount,
      status: materials.status,
    }).from(materials).where(where)
      .orderBy(desc(materials.year), desc(materials.id)).limit(pageSize)
      .offset(Math.min(Number.MAX_SAFE_INTEGER, (page - 1) * pageSize));
    const [[summary], requestedRows] = await db.batch([
      db.select({ total: count() }).from(materials).where(where),
      selectPage(requestedPage),
    ]);
    const total = summary?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const rows = total && page !== requestedPage ? await selectPage(page) : requestedRows;
    return Response.json(
      { materials: rows, total, page, pageSize, totalPages, hasMore: page < totalPages },
      { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
