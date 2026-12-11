import "server-only";

import nodemailer from "nodemailer";
import { z } from "zod";

export type EmailConfigurationStatus = {
  configured: boolean;
  provider: "none" | "smtp";
  message: string;
};

type SmtpConfiguration = {
  host: string;
  port: number;
  username: string;
  password: string;
  from: string;
};

function getSmtpConfiguration():
  | { configuration: SmtpConfiguration; error?: never }
  | { configuration?: never; error: string } {
  const host = process.env.SMTP_HOST?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const username = process.env.SMTP_USERNAME?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim();
  const port = Number(portValue);
  const parsedFrom = z.email().safeParse(from);

  if (
    !host ||
    /[\r\n]/.test(host) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !username ||
    !password ||
    !parsedFrom.success
  ) {
    return {
      error:
        "SMTP settings are incomplete or invalid. Configure the Zoho EU server, mailbox, app password and verified sender on the server.",
    };
  }

  return {
    configuration: { host, port, username, password, from: parsedFrom.data },
  };
}

export function getEmailConfigurationStatus(): EmailConfigurationStatus {
  const result = getSmtpConfiguration();
  if (!result.configuration) {
    const hasAnySmtpSetting = Boolean(
      process.env.SMTP_HOST ||
        process.env.SMTP_PORT ||
        process.env.SMTP_USERNAME ||
        process.env.SMTP_PASSWORD ||
        process.env.SMTP_FROM
    );
    return {
      configured: false,
      provider: hasAnySmtpSetting ? "smtp" : "none",
      message: hasAnySmtpSetting
        ? result.error
        : "Email is not configured. No email was sent.",
    };
  }

  return {
    configured: true,
    provider: "smtp",
    message:
      "SMTP settings are present. Send a test email to verify delivery before enabling notifications.",
  };
}

export async function sendWorkspaceTestEmail(recipientEmail: string) {
  const result = getSmtpConfiguration();
  if (!result.configuration) {
    throw new Error(result.error);
  }

  const { host, port, username, password, from } = result.configuration;
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user: username, pass: password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    tls: { minVersion: "TLSv1.2" },
  });

  await transporter.sendMail({
    from,
    to: recipientEmail,
    subject: "Quozira Workspace test email",
    text: "This is a test email from Quozira Workspace. Email delivery is working.",
  });
}

export function getSmtpErrorCode(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^[A-Z0-9_]{1,48}$/i.test(error.code)
  ) {
    return error.code.toUpperCase();
  }

  return "SMTP_SEND_FAILED";
}
