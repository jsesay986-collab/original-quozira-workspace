import "server-only";

export function areProfileFeaturesEnabled() {
  return process.env.PROFILES_ENABLED !== "false";
}
