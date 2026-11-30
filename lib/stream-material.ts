type ByteRange = { offset: number; length: number };

// Ignore unsupported/malformed ranges; valid but unsatisfiable ranges get 416.
export function parseByteRange(value: string | null, size: number): ByteRange | null | "unsatisfiable" {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : null;
  const end = match[2] ? Number(match[2]) : null;
  if ((start !== null && !Number.isSafeInteger(start)) || (end !== null && !Number.isSafeInteger(end))) return null;
  if (!size) return "unsatisfiable";
  if (start === null) {
    if (!end) return "unsatisfiable";
    const length = Math.min(end, size);
    return { offset: size - length, length };
  }
  if (start >= size || (end !== null && end < start)) return "unsatisfiable";
  return { offset: start, length: Math.min(end ?? size - 1, size - 1) - start + 1 };
}

type MaterialStreamOptions = {
  title: string;
  contentType: string;
  audio: boolean;
  attachment: boolean;
};

const audioTypes: Record<string, string> = { mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac" };

export async function streamMaterial(request: Request, bucket: R2Bucket, key: string, options: MaterialStreamOptions): Promise<Response> {
  const { title, contentType, audio, attachment } = options;
  const missing = audio ? "听力文件暂不可用，请稍后重试" : "资料文件不存在";
  const rangeHeader = request.method === "GET" ? request.headers.get("range") : null;
  const fullGet = !audio && !rangeHeader && request.method === "GET";
  const fullObject = fullGet ? await bucket.get(key) : null;
  const metadata = fullGet ? fullObject : await bucket.head(key);
  if (!metadata) return Response.json({ error: missing }, { status: 404 });
  const headers = new Headers();
  metadata.writeHttpMetadata(headers);
  const storedType = headers.get("content-type");
  const extension = key.split(".").pop()?.toLowerCase() ?? "";
  const type = audio ? audioTypes[extension] ?? (storedType?.startsWith("audio/") ? storedType : contentType) : storedType || contentType;
  headers.set("content-type", type);
  const filename = encodeURIComponent(title).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  headers.set("content-disposition", `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${filename}`);
  headers.set("accept-ranges", "bytes");
  headers.set("etag", metadata.httpEtag);
  headers.set("last-modified", metadata.uploaded.toUTCString());
  headers.set("cache-control", audio ? "private, max-age=0, must-revalidate" : "private, max-age=86400");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-length", String(metadata.size));
  // HEAD must not fetch a body. Range is defined for GET only.
  if (request.method === "HEAD") return new Response(null, { headers });
  if (fullObject) return new Response(fullObject.body, { headers });
  const ifRange = request.headers.get("if-range");
  const ifRangeMatches = !ifRange || ifRange === metadata.httpEtag || (!ifRange.startsWith('"') && !ifRange.startsWith("W/") && Date.parse(ifRange) >= Math.floor(metadata.uploaded.getTime() / 1000) * 1000);
  const range = parseByteRange(ifRangeMatches ? rangeHeader : null, metadata.size);
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${metadata.size}`);
    headers.set("content-length", "0");
    return new Response(null, { status: 416, headers });
  }
  const object = await bucket.get(key, { onlyIf: { etagMatches: metadata.etag }, ...(range ? { range } : {}) });
  if (!object) return Response.json({ error: missing }, { status: 404 });
  if (!("body" in object)) return Response.json({ error: audio ? "听力文件已更新，请重新播放" : "资料文件已更新，请重试" }, { status: 412 });
  if (range) {
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${metadata.size}`);
    headers.set("content-length", String(range.length));
  }
  return new Response(object.body, { status: range ? 206 : 200, headers });
}
