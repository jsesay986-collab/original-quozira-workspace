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

  page.drawText("CONTRAT DE STAGE", { x: margin, y: page.getHeight() - 100, size: 18, font: bold });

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

  const articles = [
    ["ARTICLE 1 : OBJET", "Définir les conditions et modalités du stage effectué au sein de l'entreprise."],
    ["ARTICLE 2 : DURÉE", `Le stage est prévu du ${contract.start_date} au ${contract.end_date}.`],
    ["ARTICLE 3 : LIEU D'EXECUTION", "Le stage est effectué dans les locaux et lieux désignés par l'entreprise."],
    ["ARTICLE 4 : ACCOMPAGNEMENT", "Le stagiaire est encadré par un superviseur pour l'accompagnement pédagogique."],
    ["ARTICLE 5 : DURÉE ET HORAIRE", "Les horaires sont modulables selon l'activité et la législation applicable."],
    ["ARTICLE 6 : STATUT ET INDEMNITE", contract.monthly_allowance ? `L'indemnité mensuelle prévue est ${contract.monthly_allowance} ${contract.currency}.` : "Les modalités d'indemnité sont à compléter."],
    ["ARTICLE 7 : RUPTURE", "Le contrat peut prendre fin avant terme selon les conditions convenues entre les parties."],
    ["ARTICLE 8 : CONFIDENTIALITÉ", "Le stagiaire respecte la confidentialité des données, documents et informations de l'entreprise."],
    ["ARTICLE 9 : EXCLUSIVITÉ", "Le stagiaire s'engage à exercer ses fonctions dans le respect des intérêts de l'entreprise."],
    ["ARTICLE 10 : RELATIONS EXTERIEURES", "Le stagiaire doit respecter les règles de bonne foi et d'impartialité."],
    ["ARTICLE 11 : TEXTES APPLICABLES", "Code du travail, conventions collectives et règlements internes applicables."],
    ["ARTICLE 12 : LITIGES", "Les parties tentent de résoudre tout litige à l'amiable avant toute autre procédure."],
  ];

  y -= 12;
  for (const [title, text] of articles) {
    if (y < 90) {
      page = pdf.addPage([595.28, 841.89]);
      y = page.getHeight() - margin;
    }
    page.drawText(title, { x: margin, y, size: 10, font: bold });
    y -= 16;
    page.drawText(text, { x: margin, y, size: 9, font: regular, maxWidth: right - margin, lineHeight: 11 });
    y -= 38;
  }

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
