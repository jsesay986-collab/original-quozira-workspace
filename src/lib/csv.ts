import "server-only";

export type CsvValue = string | number | boolean | null | undefined;

function protectCsvText(value: string | null | undefined) {
  const text = value ?? "";
  return /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
}

function csvCell(value: CsvValue) {
  const text =
    typeof value === "string" || value == null
      ? protectCsvText(value)
      : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function excelSafeCsv(rows: CsvValue[][]) {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
