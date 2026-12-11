import { jsonError, requireMaterialSession } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/request-security";
import { runtimeEnv } from "@/lib/runtime";
import { isAudioMaterial } from "@/lib/material-audio";
import { streamMaterial } from "@/lib/stream-material";
import { materialPdfFirstPage } from "@/lib/material-pdf-first-page";
import { publishedExamMaterial } from "@/lib/published-exam-materials";

function contentType(format: string) {
  if (format === "PDF") return "application/pdf";
  if (format === "音频") return "audio/mpeg";
  if (format === "图片") return "image/*";
  if (format === "Word") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return "application/octet-stream";
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  try {
    const { id } = await context.params;
    if (!publishedExamMaterial(id)) return Response.json({ error: "资料已下架或不存在" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const { userId, material } = await requireMaterialSession(request, id);
    if (!material || !publishedExamMaterial(id, material.sourcePath)) return Response.json({ error: "资料不存在" }, { status: 404 });
    const authorizedAt = performance.now();
    const audio = isAudioMaterial(material);
    const query = new URL(request.url).searchParams;
    const preview = material.format === "PDF" && query.get("preview") === "first-page";
    // A player sends additional requests when seeking; do not count each as a download.
    const rateKey = audio ? "material-audio" : preview ? "material-preview" : "material-download";
    await enforceRateLimit(request, `${rateKey}:${userId}`, { limit: audio ? 600 : preview ? 120 : 60, windowSeconds: 600 });
    if (!material.r2Key) return Response.json({ error: "该资料正在排队上传" }, { status: 409 });
    const bucket = runtimeEnv().FILES;
    if (!bucket) throw new Error("R2 资料库尚未绑定");
    const storageStartedAt = performance.now();
    const response = preview ? await materialPdfFirstPage(request, bucket, material.id, material.sourcePath) : await streamMaterial(request, bucket, material.r2Key, {
      title: material.title,
      contentType: audio ? "audio/mpeg" : contentType(material.format),
      audio,
      attachment: !audio && query.get("download") === "1",
    });
    response.headers.set("Cache-Control", "private, no-cache, must-revalidate");
    if (material.format === "PDF") {
      const respondedAt = performance.now();
      response.headers.set("Server-Timing", `app;dur=${Math.round(respondedAt - startedAt)}, session;dur=${Math.round(authorizedAt - startedAt)}, limit;dur=${Math.round(storageStartedAt - authorizedAt)}, storage;dur=${Math.round(respondedAt - storageStartedAt)}`);
    }
    return response;
  } catch (error) {
    const response = jsonError(error);
    response.headers.set("Server-Timing", `app;dur=${Math.round(performance.now() - startedAt)}`);
    return response;
  }
}

export const HEAD = GET;
