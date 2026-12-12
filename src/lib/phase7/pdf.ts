import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type FinancialDocumentPdfInput = {
  label: "Invoice" | "Quotation";
  number: string;
  clientName: string;
  clientEmail?: string | null;
  clientAddress?: string | null;
  clientCountry?: string | null;
  issueDate: string;
  endDate: string;
  endLabel: "Due" | "Expires";
  status: string;
  currency: string;
  notes: string | null;
  issuerName?: string | null;
  issuerLegalName?: string | null;
  issuerEmail?: string | null;
  issuerPhone?: string | null;
  issuerAddress?: string | null;
  subtotal: number;
  taxTotal: number;
  total: number;
  amountPaid?: number;
  balanceDue?: number;
  items: {
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
};

const pageSize: [number, number] = [595.28, 841.89];
const margin = 48;
const bodyColor = rgb(0.06, 0.1, 0.16);
const mutedColor = rgb(0.34, 0.39, 0.46);
const borderColor = rgb(0.85, 0.88, 0.92);

function pdfText(value: string): string {
  return value
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[\u00a0\u2022]/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "?");
}

function wrapText(
  value: string,
  maxWidth: number,
  font: PDFFont,
  size: number
): string[] {
  const words = pdfText(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

export async function renderFinancialDocumentPdf(
  document: FinancialDocumentPdfInput
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo;
  try {
    const logoBytes = await readFile(path.join(process.cwd(), "public", "quozira-logo-full.png"));
    logo = await pdf.embedPng(logoBytes);
  } catch {
    logo = undefined;
  }
  const pages: PDFPage[] = [];
  let page = pdf.addPage(pageSize);
  pages.push(page);
  let cursor = page.getHeight() - margin;

  const addPage = () => {
    page = pdf.addPage(pageSize);
    pages.push(page);
    cursor = page.getHeight() - margin;
    drawTableHeader();
  };
  const writeLine = (
    text: string,
    x: number,
    size: number,
    font = regular,
    color = bodyColor
  ) => {
    page.drawText(pdfText(text), { x, y: cursor - size, size, font, color });
  };
  const drawTableHeader = () => {
    cursor -= 14;
    writeLine("Description", margin, 9, bold, mutedColor);
    writeLine("Qty", 342, 9, bold, mutedColor);
    writeLine("Unit price", 394, 9, bold, mutedColor);
    writeLine("Amount", 492, 9, bold, mutedColor);
    cursor -= 7;
    page.drawLine({
      start: { x: margin, y: cursor },
      end: { x: page.getWidth() - margin, y: cursor },
      thickness: 1,
      color: borderColor,
    });
    cursor -= 12;
  };

  writeLine(document.label, margin, 24, bold);
  if (logo) {
    const logoWidth = 180;
    const logoHeight = 68;
    page.drawImage(logo, {
      x: pageSize[0] - margin - logoWidth,
      y: cursor - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });
  }
  cursor -= 30;
  writeLine(`${document.label} number`, margin, 9, regular, mutedColor);
  writeLine(document.number, 150, 10, bold);
  cursor -= 15;
  writeLine("Date of issue", margin, 9, regular, mutedColor);
  writeLine(document.issueDate, 150, 10, regular);
  cursor -= 15;
  writeLine(document.endLabel === "Due" ? "Date due" : "Expires", margin, 9, regular, mutedColor);
  writeLine(document.endDate, 150, 10, regular);
  cursor -= 15;
  writeLine("Status", margin, 9, regular, mutedColor);
  writeLine(document.status, 150, 10, regular);

  cursor -= 24;
  writeLine(document.issuerName || "Quozira", margin, 11, bold);
  let issuerCursor = cursor - 14;
  for (const line of [
    document.issuerLegalName,
    document.issuerAddress,
    document.issuerPhone,
    document.issuerEmail,
  ].filter((value): value is string => Boolean(value?.trim()))) {
    page.drawText(pdfText(line), {
      x: margin,
      y: issuerCursor,
      size: 9,
      font: regular,
      color: bodyColor,
    });
    issuerCursor -= 12;
  }

  const billToX = 340;
  page.drawText("Bill to", {
    x: billToX,
    y: cursor,
    size: 10,
    font: bold,
  });
  let billCursor = cursor - 14;
  for (const line of [
    document.clientName,
    document.clientAddress,
    document.clientCountry,
    document.clientEmail,
  ].filter((value): value is string => Boolean(value?.trim()))) {
    page.drawText(pdfText(line), {
      x: billToX,
      y: billCursor,
      size: 9,
      font: line === document.clientName ? bold : regular,
      color: bodyColor,
    });
    billCursor -= 12;
  }
  cursor = Math.min(issuerCursor, billCursor) - 18;
  if (document.label === "Invoice") {
    writeLine(`${document.currency} ${document.total.toFixed(2)} total`, margin, 15, bold);
    cursor -= 24;
  }
  drawTableHeader();

  for (const item of document.items) {
    const descriptionLines = wrapText(item.description, 280, regular, 9);
    const rowHeight = Math.max(14, descriptionLines.length * 12);
    if (cursor - rowHeight < margin + 105) addPage();

    descriptionLines.forEach((line, index) => {
      page.drawText(line, {
        x: margin,
        y: cursor - 9 - index * 12,
        size: 9,
        font: regular,
        color: bodyColor,
      });
    });
    page.drawText(pdfText(String(item.quantity)), {
      x: 342,
      y: cursor - 9,
      size: 9,
      font: regular,
      color: bodyColor,
    });
    page.drawText(`${document.currency} ${item.unitPrice.toFixed(2)}`, {
      x: 394,
      y: cursor - 9,
      size: 8,
      font: regular,
      color: bodyColor,
    });
    page.drawText(`${document.currency} ${item.lineTotal.toFixed(2)}`, {
      x: 492,
      y: cursor - 9,
      size: 8,
      font: regular,
      color: bodyColor,
    });
    cursor -= rowHeight;
    page.drawLine({
      start: { x: margin, y: cursor },
      end: { x: page.getWidth() - margin, y: cursor },
      thickness: 0.5,
      color: borderColor,
    });
    cursor -= 12;
  }

  if (cursor < margin + 100) addPage();
  cursor -= 5;
  const totals = [
    ["Subtotal", document.subtotal],
    ["Tax", document.taxTotal],
    ["Total", document.total],
    ...(document.amountPaid !== undefined && document.balanceDue !== undefined
      ? [
          ["Paid", document.amountPaid] as const,
          ["Balance due", document.balanceDue] as const,
        ]
      : []),
  ] as const;
  for (const [label, amount] of totals) {
    const font = label === "Total" ? bold : regular;
    writeLine(label, 360, 10, font);
    writeLine(`${document.currency} ${amount.toFixed(2)}`, 460, 10, font);
    cursor -= 16;
  }

  if (document.notes?.trim()) {
    const noteLines = wrapText(document.notes, pageSize[0] - margin * 2, regular, 9);
    if (cursor - noteLines.length * 12 < margin + 30) {
      page = pdf.addPage(pageSize);
      pages.push(page);
      cursor = page.getHeight() - margin;
    }
    writeLine("Notes", margin, 10, bold);
    cursor -= 15;
    for (const line of noteLines) {
      writeLine(line, margin, 9);
      cursor -= 12;
    }
  }

  pages.forEach((currentPage, index) => {
    currentPage.drawText(`Page ${index + 1} of ${pages.length}`, {
      x: pageSize[0] - margin - 80,
      y: 24,
      size: 8,
      font: regular,
      color: mutedColor,
    });
  });

  return pdf.save();
}
