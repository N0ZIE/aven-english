// Sends a welcome email to new students after they register on avenenglish.com.
// Runs automatically on every Netlify form submission; only acts on the "signup" form.
// Stays switched off until RESEND_API_KEY is added in Netlify (Project configuration -> Environment variables).

const SITE = "https://avenenglish.com";
const NEXT_STEP = {
  "Everyday conversation": ["Conversation lessons", "/book.html"],
  "English for work": ["Business English lessons", "/book.html"],
  "IELTS exam": ["the 12-week IELTS course or IELTS lessons", "/programs.html"],
  "English for my child": ["Kids English lessons", "/book.html"],
  "School homework help": ["Homework Help lessons", "/book.html"],
};
const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

exports.handler = async (event) => {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { statusCode: 200, body: "Welcome email not set up yet" };

  let payload;
  try { payload = JSON.parse(event.body).payload; } catch { return { statusCode: 400, body: "Bad payload" }; }
  if (!payload || payload.form_name !== "signup") return { statusCode: 200, body: "Not a registration" };

  const d = payload.data || {};
  const to = (d.email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { statusCode: 200, body: "No valid email" };

  const first = esc((d.name || "").trim().split(/\s+/)[0] || "there");
  const isParent = d["registering-for-child"] === "yes" || d.goal === "English for my child";
  const [course, path] = NEXT_STEP[d.goal] || ["a lesson", "/book.html"];
  const who = isParent ? "your child" : "you";

  const text = `Hi ${first},

Welcome to Aven English, and thank you for registering! I'm Nozizwe, your teacher. I'm CELTA-qualified and I've been helping students speak English with confidence for 5 years.

Here's how to get started:
1. Book a trial lesson ($4.99): ${SITE}/book.html#trial-checkout
   We'll get to know each other, find ${who === "you" ? "your" : "your child's"} level and agree on a plan.
2. After the trial, I'll recommend the best next step. Based on your goal, that's likely ${course}: ${SITE}${path}

If you have any questions, just reply to this email or message me on WhatsApp: https://wa.me/27739653693

I'm looking forward to meeting ${who}!

Warm regards,
Nozizwe Khumalo
Aven English | ${SITE}`;

  const html = text
    .split("\n\n")
    .map((p) => "<p>" + p.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>") + "</p>")
    .join("");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.WELCOME_FROM || "Nozizwe at Aven English <nozizwe@avenenglish.com>",
      to: [to],
      reply_to: process.env.WELCOME_REPLY_TO || "nozizwe@avenenglish.com",
      subject: "Welcome to Aven English!",
      text,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0b1a3a;max-width:560px">${html}</div>`,
    }),
  });
  if (!res.ok) { console.error("Resend error", res.status, await res.text()); return { statusCode: 502, body: "Email failed" }; }
  return { statusCode: 200, body: "Welcome email sent" };
};
