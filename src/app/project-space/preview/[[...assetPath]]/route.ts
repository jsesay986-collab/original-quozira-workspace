import { NextRequest, NextResponse } from "next/server";
import { isClientProjectSpaceEnabled } from "@/lib/project-space/availability";
import { getConfiguredPreviewOrigin, getProjectSpaceSession } from "@/lib/project-space/security";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const gatewayPrefix = "/project-space/preview";
const maxPreviewHtmlBytes = 2 * 1024 * 1024;
const previewSecurityHeaders = {
  "cache-control": "no-store",
  "content-security-policy":
    "default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' https: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
};

async function readHtmlLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxPreviewHtmlBytes) {
      await reader.cancel();
      throw new Error("The project preview HTML exceeds the allowed response size.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function rewritePreviewHtml(html: string, upstreamOrigin: string) {
  const rewritten = html.replace(
    /(\b(?:src|href|action|poster)\s*=\s*)(["'])(.*?)\2/gi,
    (attribute, prefix: string, quote: string, rawValue: string) => {
      const value = rawValue.trim();
      if (!value || value.startsWith("#") || value.startsWith("data:")) {
        return attribute;
      }

      let path: string | null = null;
      if (value.startsWith("/")) {
        path = value.startsWith("//") ? null : value;
      } else {
        try {
          const parsed = new URL(value);
          if (parsed.origin === upstreamOrigin) path = parsed.pathname + parsed.search;
        } catch {
          return attribute;
        }
      }
      if (path === null) return attribute;
      return `${prefix}${quote}${gatewayPrefix}${path}${quote}`;
    }
  );
  return rewritten.replace(
    /<head(\s[^>]*)?>/i,
    (head) => `${head}<base href="${gatewayPrefix}/">`
  );
}

async function proxyPreview(
  request: NextRequest,
  context: { params: Promise<{ assetPath?: string[] }> }
) {
  if (!isClientProjectSpaceEnabled()) {
    return new NextResponse("Project spaces are not enabled.", {
      status: 404,
      headers: previewSecurityHeaders,
    });
  }
  const session = await getProjectSpaceSession();
  if (!session) {
    return new NextResponse("Project preview not found.", {
      status: 404,
      headers: previewSecurityHeaders,
    });
  }

  const adminClient = createSupabaseAdminClient();
  const { data: details, error } = await adminClient
    .from("project_space_details")
    .select("enabled, preview_path")
    .eq("project_id", session.projectId)
    .maybeSingle();
  if (error) throw error;
  if (!details?.enabled || !details.preview_path) {
    return new NextResponse("Project preview not found.", {
      status: 404,
      headers: previewSecurityHeaders,
    });
  }

  const configured = getConfiguredPreviewOrigin();
  if (!configured) {
    return new NextResponse("Protected preview is not configured.", {
      status: 503,
      headers: previewSecurityHeaders,
    });
  }

  const { assetPath = [] } = await context.params;
  if (
    assetPath.some(
      (part) =>
        !part ||
        part === "." ||
        part === ".." ||
        part.includes("/") ||
        part.includes("\\") ||
        part.includes("\0")
    )
  ) {
    return new NextResponse("Project preview not found.", {
      status: 404,
      headers: previewSecurityHeaders,
    });
  }

  const projectPath = details.preview_path.replace(/\/+$/, "");
  const requestedPath = assetPath.map(encodeURIComponent).join("/");
  const target = new URL(
    `${projectPath}/${requestedPath}`,
    configured.origin
  );
  const requestHeaders = new Headers();
  requestHeaders.set("authorization", `Bearer ${configured.previewToken}`);
  const range = request.headers.get("range");
  if (range) requestHeaders.set("range", range);
  const accept = request.headers.get("accept");
  if (accept) requestHeaders.set("accept", accept);

  const upstream = await fetch(target, {
    method: request.method,
    headers: requestHeaders,
    cache: "no-store",
    redirect: "manual",
    signal: request.signal,
  });
  if (upstream.status < 200 || upstream.status >= 300) {
    return new NextResponse("Project preview not found.", {
      status: 404,
      headers: previewSecurityHeaders,
    });
  }

  const headers = new Headers(previewSecurityHeaders);
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("content-range", contentRange);
  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) headers.set("accept-ranges", acceptRanges);

  if (contentType?.toLowerCase().includes("text/html")) {
    const html = await readHtmlLimited(upstream);
    return new NextResponse(
      rewritePreviewHtml(html, configured.origin.origin),
      { status: upstream.status, headers }
    );
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetPath?: string[] }> }
) {
  return proxyPreview(request, context);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ assetPath?: string[] }> }
) {
  return proxyPreview(request, context);
}
