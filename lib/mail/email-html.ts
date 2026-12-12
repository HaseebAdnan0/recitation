const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

/** An email with one button. Takes plain text and escapes it. */
export function emailHtml(content: {
  heading: string;
  body: string;
  button: string;
  url: string;
  note: string;
}): string {
  const heading = escapeHtml(content.heading);
  const body = escapeHtml(content.body);
  const button = escapeHtml(content.button);
  const url = escapeHtml(content.url);
  const note = escapeHtml(content.note);
  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
      <h1 style="font-size:18px;margin:0 0 16px">${heading}</h1>
      <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${body}</p>
      <p style="margin:0 0 24px">
        <a href="${url}" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">
          ${button}
        </a>
      </p>
      <p style="font-size:12px;line-height:1.6;color:#64748b;margin:0">${note}</p>
    </div>`;
}
