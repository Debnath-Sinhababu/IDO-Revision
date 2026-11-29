const ALLOWED_TAGS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "a",
  "br",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "blockquote",
  "span",
  "sup",
  "sub",
  "img",
  "pre",
  "code",
]);

export type FileKind = "docx" | "pdf" | "text" | "download";

export function fileKind(fileName: string, mimeType: string): FileKind {
  const extension = fileName.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (extension === ".docx" || mimeType.includes("wordprocessingml")) return "docx";
  if (extension === ".pdf" || mimeType === "application/pdf") return "pdf";
  if (extension === ".txt" || extension === ".md" || mimeType.startsWith("text/")) return "text";
  return "download";
}

export function sanitizeDocumentHtml(html: string): string {
  const withoutScripts = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  return withoutScripts.replace(/<\/?([a-z0-9]+)(\s[^>]*)?>/gi, (match, rawTag: string, rawAttrs = "") => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    const closing = match.startsWith("</");
    if (closing) return `</${tag}>`;
    if (tag === "br") return "<br>";
    if (tag === "a") {
      const href = attribute(rawAttrs, "href");
      if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) return "<a>";
      return `<a href="${escapeAttribute(href)}" target="_blank" rel="noreferrer">`;
    }
    if (tag === "img") {
      const src = attribute(rawAttrs, "src");
      if (!src.startsWith("data:image/")) return "";
      const alt = attribute(rawAttrs, "alt");
      return `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}">`;
    }
    return `<${tag}>`;
  });
}

function attribute(source: string, name: string): string {
  const match = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(source);
  return match?.[1] ?? match?.[2] ?? "";
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
