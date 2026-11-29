import { describe, expect, it } from "vitest";
import { fileKind, sanitizeDocumentHtml } from "@/lib/sources/html";

describe("document html", () => {
  it("recognises the files the library accepts", () => {
    expect(fileKind("notes.docx", "application/octet-stream")).toBe("docx");
    expect(fileKind("notes.pdf", "application/pdf")).toBe("pdf");
    expect(fileKind("notes.md", "text/markdown")).toBe("text");
    expect(fileKind("notes.doc", "application/msword")).toBe("download");
  });

  it("keeps document text and drops scripts", () => {
    const html = sanitizeDocumentHtml(
      `<p>নদী</p><script>alert(1)</script><a href="https://example.com" onclick="x">link</a><img src="https://evil.test/a.png"><img src="data:image/png;base64,aaa" alt="map">`,
    );
    expect(html).toContain("<p>নদী</p>");
    expect(html).toContain('href="https://example.com"');
    expect(html).not.toContain("script");
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("evil.test");
    expect(html).toContain("data:image/png;base64,aaa");
  });
});
