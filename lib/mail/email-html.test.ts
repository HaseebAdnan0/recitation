import { expect, it } from "vitest";
import { emailHtml } from "@/lib/mail/email-html";

it("escapes everything put into an email", () => {
  const nasty = `"><script>alert('&')</script>`;
  const html = emailHtml({ heading: nasty, body: nasty, button: nasty, url: nasty, note: nasty });
  expect(html).not.toContain("<script>");
  expect(html).not.toContain(nasty);
  expect(html).toContain("&quot;&gt;&lt;script&gt;alert(&#39;&amp;&#39;)&lt;/script&gt;");
});
