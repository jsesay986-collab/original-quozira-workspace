import "server-only";

export const projectSpaceFileBucket = "quozira-project-space-files";
export const projectSpaceFileLimit = 5 * 1024 * 1024;
export type ProjectSpaceFileType =
  | "application/pdf"
  | "image/jpeg"
  | "image/png";

export function isProjectSpaceFileType(value: string): value is ProjectSpaceFileType {
  return (
    value === "application/pdf" ||
    value === "image/jpeg" ||
    value === "image/png"
  );
}

export function matchesProjectSpaceFileBytes(
  contentType: ProjectSpaceFileType,
  bytes: Uint8Array
) {
  if (contentType === "application/pdf") {
    return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  }
  if (contentType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

export function safeProjectSpaceFilename(filename: string, contentType: ProjectSpaceFileType) {
  const extension =
    contentType === "application/pdf"
      ? ".pdf"
      : contentType === "image/jpeg"
        ? ".jpg"
        : ".png";
  const basename = filename.split(/[\\/]/).pop() ?? "file";
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim()
    .slice(0, 250);
  return `${cleaned.replace(/\.[^.]*$/, "").trim() || "file"}${extension}`;
}
