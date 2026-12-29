import "server-only";

export function isClientProjectSpaceEnabled(): boolean {
  return process.env.CLIENT_PROJECT_SPACE_ENABLED === "true";
}
