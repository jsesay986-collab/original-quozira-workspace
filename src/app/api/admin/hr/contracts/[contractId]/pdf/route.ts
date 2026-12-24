import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireStaffProfile } from "@/lib/auth/guards";
import { canManageHr } from "@/lib/hr/lifecycle";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ contractId: string }> }
) {
  const { contractId } = await params;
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

  const lines: [string, string][] = [
    ["Nom", contract.employee_name],
    ["Prénom", fields.first_name || ""],
    ["Sexe", fields.sex || ""],
    ["Date et lieu de naissance", [fields.birth_date, fields.birth_place].filter(Boolean).join(" - ")],
    ["Situation matrimoniale", fields.marital_status || ""],
    ["Nationalité", fields.nationality || ""],
    ["CNI / Passeport", fields.id_number || ""],
    ["Filiation", fields.nationality_detail || ""],
    ["Adresse", fields.address || ""],
    ["Lieu de résidence", fields.residence || ""],
    ["Niveau d'étude", fields.education_level || ""],
    ["Institution", fields.institution || ""],
    ["Fonction", contract.position],
    ["Période", `${contract.start_date} au ${contract.end_date}`],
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

  const drawArticles = (language: "fr" | "en") => {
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
      const title =
        language === "fr"
          ? `ARTICLE ${number}`
          : `ARTICLE ${number}`;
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
  };

  drawArticles("fr");
  drawArticles("en");

  page = pdf.addPage([595.28, 841.89]);
  page.drawText("SIGNATURES", { x: margin, y: page.getHeight() - 70, size: 18, font: bold });
  page.drawText(
    "Fait en deux exemplaires à Dakar, le ",
    { x: margin, y: page.getHeight() - 105, size: 10, font: regular }
  );

  const signatureTop = page.getHeight() - 175;
  const columnWidth = 150;
  const columns = [
    { title: "Le stagiaire", x: margin },
    { title: "L'inspecteur du travail", x: margin + columnWidth + 24 },
    { title: "L'employeur", x: right - columnWidth },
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
    page.drawText("Signature", { x: column.x, y: signatureTop - 145, size: 8, font: regular, color: rgb(0.34, 0.39, 0.46) });
  }

  const bytes = await pdf.save();
  const safeNumber = contract.contract_number.replace(/[^a-zA-Z0-9_-]+/g, "-");
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="stage-contract-${safeNumber}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
