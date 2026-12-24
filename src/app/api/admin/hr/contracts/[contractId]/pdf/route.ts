import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireStaffProfile } from "@/lib/auth/guards";
import { canManageHr } from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ contractId: string }> }
) {
  const { contractId } = await params;
  const language =
    request.nextUrl.searchParams.get("lang") === "fr" ? "fr" : "en";
  const profile = await requireStaffProfile();
  if (!canManageHr(profile.role)) {
    return NextResponse.json({ message: "Contract access is restricted." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: contract, error } = await supabase
    .from("hr_stage_contracts")
    .select("*")
    .eq("id", contractId)
    .maybeSingle();
  if (error) throw error;
  if (!contract) return NextResponse.json({ message: "Contract not found." }, { status: 404 });
  if (profile.role === "manager" && contract.manager_id !== profile.id && contract.created_by !== profile.id) {
    return NextResponse.json({ message: "Contract access is restricted." }, { status: 403 });
  }

  const fields =
    typeof contract.fields === "object" && contract.fields !== null
      ? (contract.fields as Record<string, string>)
      : {};
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595.28, 841.89]);
  const margin = 48;
  const right = page.getWidth() - margin;

  try {
    const logoBytes = await readFile(path.join(process.cwd(), "public", "quozira-document.png"));
    const logo = await pdf.embedPng(logoBytes);
    const width = 150;
    const height = (logo.height / logo.width) * width;
    page.drawImage(logo, { x: right - width, y: page.getHeight() - margin - height, width, height });
  } catch {}

  page.drawText(contract.contract_type, { x: margin, y: page.getHeight() - 100, size: 18, font: bold });

  const labels =
    language === "fr"
      ? ["Nom", "Prénom", "Sexe", "Date et lieu de naissance", "Situation matrimoniale", "Nationalité", "CNI / Passeport", "Filiation", "Adresse", "Lieu de résidence", "Niveau d'étude", "Institution", "Fonction", "Période"]
      : ["Last name", "First name", "Sex", "Date and place of birth", "Marital status", "Nationality", "ID / Passport", "Filiation", "Address", "Home address", "Education level", "Institution", "Position", "Period"];
  const lines: [string, string][] = [
    [labels[0], contract.employee_name],
    [labels[1], fields.first_name || ""],
    [labels[2], fields.sex || ""],
    [labels[3], [fields.birth_date, fields.birth_place].filter(Boolean).join(" - ")],
    [labels[4], fields.marital_status || ""],
    [labels[5], fields.nationality || ""],
    [labels[6], fields.id_number || ""],
    [labels[7], fields.nationality_detail || ""],
    [labels[8], fields.address || ""],
    [labels[9], fields.residence || ""],
    [labels[10], fields.education_level || ""],
    [labels[11], fields.institution || ""],
    [labels[12], contract.position],
    [labels[13], `${contract.start_date}${language === "fr" ? " au " : " to "}${contract.end_date}`],
  ];

  let y = page.getHeight() - 145;
  for (const [label, value] of lines) {
    if (y < 70) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - margin;
    }
    page.drawText(`${label}:`, { x: margin, y, size: 9, font: bold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText(value, { x: 180, y, size: 10, font: regular, maxWidth: right - 180 });
    y -= 24;
  }

  const wrapText = (text: string, maxCharacters = 92) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > maxCharacters && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    return lines.length > 0 ? lines : [""];
  };

  page = pdf.addPage([595.28, 841.89]);
  y = page.getHeight() - margin;
  page.drawText(language === "fr" ? `${contract.contract_type} — FRANÇAIS` : `${contract.contract_type} — ENGLISH`, {
    x: margin,
    y,
    size: 16,
    font: bold,
  });
  y -= 36;
  for (let number = 1; number <= 12; number += 1) {
    const title = `ARTICLE ${number}`;
    const text = fields[`article_${number}_${language}`] || "";
    const lines = wrapText(text);
    if (y < 90 + lines.length * 12) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - margin;
    }
    page.drawText(title, { x: margin, y, size: 10, font: bold });
    y -= 16;
    for (const line of lines) {
      if (y < 70) {
        page = pdf.addPage([595.28, 841.89]);
        y = page.getHeight() - margin;
      }
      page.drawText(line, { x: margin, y, size: 9, font: regular, maxWidth: right - margin });
      y -= 12;
    }
    y -= 14;
  }

  page = pdf.addPage([595.28, 841.89]);
  page.drawText(language === "fr" ? "SIGNATURES" : "SIGNATURES", { x: margin, y: page.getHeight() - 70, size: 18, font: bold });
  page.drawText(
    language === "fr" ? "Fait en deux exemplaires à Dakar, le " : "Executed in two copies in Dakar on ",
    { x: margin, y: page.getHeight() - 105, size: 10, font: regular }
  );

  const signatureTop = page.getHeight() - 175;
  const columnWidth = 150;
  const columns = [
    { title: language === "fr" ? "Le stagiaire" : "The trainee", x: margin },
    { title: language === "fr" ? "L'inspecteur du travail" : "Labour inspector", x: margin + columnWidth + 24 },
    { title: language === "fr" ? "L'employeur" : "The employer", x: right - columnWidth },
  ];
  for (const column of columns) {
    page.drawText(column.title, { x: column.x, y: signatureTop, size: 9, font: bold });
    page.drawRectangle({
      x: column.x,
      y: signatureTop - 130,
      width: columnWidth,
      height: 105,
      borderColor: rgb(0.7, 0.73, 0.77),
      borderWidth: 0.7,
    });
    page.drawText(language === "fr" ? "Signature" : "Signature", { x: column.x, y: signatureTop - 145, size: 8, font: regular, color: rgb(0.34, 0.39, 0.46) });
  }

  const bytes = await pdf.save();
  const safeNumber = contract.contract_number.replace(/[^a-zA-Z0-9_-]+/g, "-");
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="stage-contract-${safeNumber}-${language}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
