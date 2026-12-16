import "server-only";

import { isChatIntegrationConfigured } from "./chat";

export function isPhase5Enabled(): boolean {
  return process.env.PHASE5_ENABLED !== "false";
}

export function areTicketAttachmentsEnabled(): boolean {
  return (
    isPhase5Enabled() && process.env.PHASE5_ATTACHMENTS_ENABLED === "true"
  );
}

export function isChatMessagesEnabled(): boolean {
  return (
    isPhase5Enabled() &&
    process.env.PHASE5_MESSAGES_ENABLED === "true" &&
    isChatIntegrationConfigured()
  );
}
