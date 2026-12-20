import "server-only";

export function isConnectEnabled(): boolean {
  return process.env.CONNECT_ENABLED === "true";
}
