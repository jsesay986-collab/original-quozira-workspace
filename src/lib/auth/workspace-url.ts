import "server-only";

export function getWorkspaceUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercelProductionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const resolvedUrl = configuredUrl ||
    (vercelProductionUrl
      ? vercelProductionUrl.startsWith("http")
        ? vercelProductionUrl
        : `https://${vercelProductionUrl}`
      : process.env.VERCEL
        ? "https://original-quozira-workspace.vercel.app"
        : "http://localhost:3000");

  let url: URL;

  try {
    url = new URL(resolvedUrl);
  } catch {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must be an absolute HTTP or HTTPS URL."
    );
  }

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    !url.hostname ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must be an absolute HTTP or HTTPS URL."
    );
  }

  return url.origin;
}
