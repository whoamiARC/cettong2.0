import { createHash } from "node:crypto";
let bank: Promise<{ questionsJson: string; revision: string }> | undefined;

export async function GET(request: Request) {
  // Local development serves source changes before a deployment asset exists.
  const { questionsJson, revision } = await (bank ??= import("@/lib/approved-ai-practice").then(({ approvedAiQuestions }) => {
    const questionsJson = JSON.stringify(approvedAiQuestions);
    return { questionsJson, revision: createHash("sha256").update(questionsJson).digest("hex") };
  }));
  const headers = { "cache-control": "no-store, max-age=0", "content-type": "application/json; charset=utf-8" };
  if (new URL(request.url).searchParams.get("revision") === "1") return Response.json({ revision }, { headers });
  return new Response(`{"revision":"${revision}","questions":${questionsJson}}`, { headers });
}
