export type ExportSource = {
  title: string;
  author: string;
  url: string;
  markdown: string;
};

/** The one document that copy, download, and LLM hand-off all share. */
export function buildExportDocument({ title, author, url, markdown }: ExportSource): string {
  return [
    `# ${title}`,
    "",
    ...(author ? [`- 저자: ${author}`] : []),
    `- 원문: ${url}`,
    "",
    markdown,
  ].join("\n");
}

export function withPrompt(prompt: string, document: string): string {
  const trimmed = prompt.trim();
  return trimmed ? `${trimmed}\n\n${document}` : document;
}

export function downloadFileName(title: string, url: string): string {
  const base = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return `${base || new URL(url).hostname}.md`;
}
