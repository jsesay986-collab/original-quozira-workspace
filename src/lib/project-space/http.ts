import "server-only";

async function readBoundedBody(request: Request, maxBytes: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readBoundedProjectSpaceForm(
  request: Request,
  maxBytes: number
) {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/x-www-form-urlencoded")) return null;

  const body = await readBoundedBody(request, maxBytes);
  if (!body) return null;
  return new URLSearchParams(body.toString("utf8"));
}

export async function readBoundedProjectSpaceMultipart(
  request: Request,
  maxBytes: number
) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data; boundary=")) {
    return null;
  }

  const body = await readBoundedBody(request, maxBytes);
  if (!body) return null;
  return new Response(body, {
    headers: { "content-type": contentType },
  }).formData();
}
