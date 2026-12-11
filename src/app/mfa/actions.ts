"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAuthenticationEvent } from "@/lib/auth/audit";
import {
  getHomePathForRole,
  requireMfaProfile,
} from "@/lib/auth/guards";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const verificationSchema = z.object({
  factorId: z.uuid({ error: "Choose an authenticator." }),
  code: z.string().regex(/^\d{6}$/, {
    error: "Enter the 6-digit code from your authenticator.",
  }),
});

export type MfaSetupState = {
  message?: string;
  enrollment?: {
    factorId: string;
    qrCode: string;
    secret: string;
  };
};

export type MfaVerificationState = {
  message?: string;
};

function normalizeTotpQrCode(qrCode: string) {
  const dataUriPrefix = /^data:image\/svg\+xml(?:;[^,]*)?,/i.exec(qrCode);
  let svgMarkup = qrCode;

  if (dataUriPrefix) {
    if (/;base64,/i.test(dataUriPrefix[0])) {
      return qrCode;
    }

    const payload = qrCode.slice(dataUriPrefix[0].length);

    try {
      svgMarkup = decodeURIComponent(payload);
    } catch (error) {
      if (!(error instanceof URIError)) {
        throw error;
      }

      svgMarkup = payload;
    }
  }

  if (!/<svg(?:\s|>)/i.test(svgMarkup)) {
    throw new Error("Supabase Auth returned invalid TOTP QR code data.");
  }

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

async function clearUnverifiedTotpFactors(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<"ready" | "verified" | "unverified_remains"> {
  const { data: initialFactors, error: initialFactorsError } =
    await supabase.auth.mfa.listFactors();

  if (initialFactorsError) {
    throw initialFactorsError;
  }

  if (initialFactors.totp.length > 0) {
    return "verified";
  }

  for (const candidate of initialFactors.all) {
    if (
      candidate.factor_type !== "totp" ||
      candidate.status !== "unverified"
    ) {
      continue;
    }

    const { data: latestFactors, error: latestFactorsError } =
      await supabase.auth.mfa.listFactors();

    if (latestFactorsError) {
      throw latestFactorsError;
    }

    if (latestFactors.totp.length > 0) {
      return "verified";
    }

    const currentFactor = latestFactors.all.find(
      (factor) => factor.id === candidate.id
    );

    if (!currentFactor || currentFactor.factor_type !== "totp") {
      continue;
    }

    if (currentFactor.status === "verified") {
      return "verified";
    }

    if (currentFactor.status !== "unverified") {
      continue;
    }

    const { error: unenrollError } = await supabase.auth.mfa.unenroll({
      factorId: currentFactor.id,
    });

    if (unenrollError) {
      const { data: afterUnenroll, error: afterUnenrollError } =
        await supabase.auth.mfa.listFactors();

      if (afterUnenrollError) {
        throw afterUnenrollError;
      }

      if (afterUnenroll.totp.length > 0) {
        return "verified";
      }

      if (
        afterUnenroll.all.some(
          (factor) =>
            factor.id === currentFactor.id &&
            factor.factor_type === "totp" &&
            factor.status === "unverified"
        )
      ) {
        return "unverified_remains";
      }
    }
  }

  const { data: remainingFactors, error: remainingFactorsError } =
    await supabase.auth.mfa.listFactors();

  if (remainingFactorsError) {
    throw remainingFactorsError;
  }

  if (remainingFactors.totp.length > 0) {
    return "verified";
  }

  if (
    remainingFactors.all.some(
      (factor) =>
        factor.factor_type === "totp" && factor.status === "unverified"
    )
  ) {
    return "unverified_remains";
  }

  return "ready";
}

export async function beginTotpEnrollment(
  _previousState: MfaSetupState,
  _formData: FormData
): Promise<MfaSetupState> {
  void _previousState;
  void _formData;

  await requireMfaProfile();
  const supabase = await createSupabaseServerClient();
  const cleanupResult = await clearUnverifiedTotpFactors(supabase);

  if (cleanupResult === "verified") {
    redirect("/mfa/verify");
  }

  if (cleanupResult === "unverified_remains") {
    return {
      message:
        "An unfinished authenticator setup could not be safely removed. Please try again. Verified authenticators were not changed.",
    };
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Quozira Workspace",
    issuer: "Quozira Workspace",
  });

  if (error) {
    return {
      message: "Could not start authenticator setup. Please try again.",
    };
  }

  if (!data) {
    throw new Error("Supabase Auth returned no TOTP enrollment data.");
  }

  return {
    enrollment: {
      factorId: data.id,
      qrCode: normalizeTotpQrCode(data.totp.qr_code),
      secret: data.totp.secret,
    },
  };
}

export async function verifyTotpEnrollment(
  _previousState: MfaVerificationState,
  formData: FormData
): Promise<MfaVerificationState> {
  const parsed = verificationSchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code"),
  });

  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Enter a valid code." };
  }

  const profile = await requireMfaProfile();
  const supabase = await createSupabaseServerClient();
  const { data: factors, error: factorsError } =
    await supabase.auth.mfa.listFactors();

  if (factorsError) {
    throw factorsError;
  }

  const factor = factors.all.find(
    (candidate) =>
      candidate.id === parsed.data.factorId &&
      candidate.factor_type === "totp" &&
      candidate.status === "unverified"
  );

  if (!factor) {
    return {
      message: "This setup has expired. Start authenticator setup again.",
    };
  }

  const { data: challenge, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId: factor.id });

  if (challengeError) {
    return {
      message: "Could not verify the code. Start setup again and retry.",
    };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code: parsed.data.code,
  });

  if (verifyError) {
    return {
      message: "That code was not accepted. Check your authenticator and retry.",
    };
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    throw assuranceError;
  }

  if (assurance.currentLevel !== "aal2") {
    return {
      message: "Supabase did not confirm the second authentication factor.",
    };
  }

  await recordAuthenticationEvent(supabase, profile.id, "auth.mfa_enrolled");
  await recordAuthenticationEvent(supabase, profile.id, "auth.login");
  redirect(getHomePathForRole(profile.role));
}

export async function verifyTotpChallenge(
  _previousState: MfaVerificationState,
  formData: FormData
): Promise<MfaVerificationState> {
  const parsed = verificationSchema.safeParse({
    factorId: formData.get("factorId"),
    code: formData.get("code"),
  });

  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? "Enter a valid code." };
  }

  const profile = await requireMfaProfile();
  const supabase = await createSupabaseServerClient();
  const { data: factors, error: factorsError } =
    await supabase.auth.mfa.listFactors();

  if (factorsError) {
    throw factorsError;
  }

  const factor = factors.totp.find(
    (candidate) => candidate.id === parsed.data.factorId
  );

  if (!factor) {
    return { message: "Choose a verified authenticator and try again." };
  }

  const { error: verifyError } =
    await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: parsed.data.code,
    });

  if (verifyError) {
    return {
      message: "That code was not accepted. Check your authenticator and retry.",
    };
  }

  const { data: assurance, error: assuranceError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assuranceError) {
    throw assuranceError;
  }

  if (assurance.currentLevel !== "aal2") {
    return {
      message: "Supabase did not confirm the second authentication factor.",
    };
  }

  await recordAuthenticationEvent(supabase, profile.id, "auth.mfa_verified");
  await recordAuthenticationEvent(supabase, profile.id, "auth.login");
  redirect(getHomePathForRole(profile.role));
}
