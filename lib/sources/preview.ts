import "server-only";
import mammoth from "mammoth";
import { fileKind, sanitizeDocumentHtml, type FileKind } from "@/lib/sources/html";

export type DocumentPreview =
  | { kind: "html"; html: string }
  | { kind: "text"; text: string }
  | { kind: "pdf" }
  | { kind: "download"; reason: string };

export async function previewDocument(fileName: string, mimeType: string, bytes: Buffer): Promise<DocumentPreview> {
  const kind: FileKind = fileKind(fileName, mimeType);
  if (kind === "pdf") return { kind: "pdf" };
  if (kind === "text") return { kind: "text", text: bytes.toString("utf8") };
  if (kind === "download") {
    return {
      kind: "download",
      reason: "This older Word file cannot be shown on the page. Use Download, then open it in Word.",
    };
  }
  const result = await mammoth.convertToHtml({ buffer: bytes }, { convertImage: mammoth.images.dataUri });
  const html = sanitizeDocumentHtml(result.value).trim();
  if (!html) return { kind: "text", text: "The document saved, and it has no text to show." };
  return { kind: "html", html };
}
