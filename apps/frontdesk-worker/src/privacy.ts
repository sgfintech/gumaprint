// Privacy policy for the AI Front Desk.
//
// Meta will not publish an app without a public privacy policy URL, and an
// unpublished app receives no real messages at all. Serving the page from
// the Worker itself means no extra hosting and no extra DNS: it lives at
// https://frontdesk.guma.one/privacy next to the webhook it describes.
//
// Plain HTML on purpose. It has to be readable by a Meta reviewer and by a
// customer on a phone, and it must say only what the system actually does.

export const PRIVACY_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy Policy - GumaPrint Front Desk</title>
<style>
  body { font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1a1a1a; background: #fff; margin: 0; padding: 24px 16px 64px; }
  main { max-width: 720px; margin: 0 auto; }
  h1 { font-size: 1.6rem; margin: 0 0 4px; }
  h2 { font-size: 1.1rem; margin: 28px 0 8px; }
  p, li { margin: 0 0 10px; }
  .meta { color: #666; font-size: 0.9rem; margin-bottom: 24px; }
</style>
</head>
<body>
<main>
<h1>Privacy Policy</h1>
<p class="meta">GumaPrint Front Desk &middot; operating the "Direct2Consumer Printing Services" Facebook Page &middot; effective 25 September 2026</p>

<p>GumaPrint (formerly Direct2Consumer Printing Services) is a printing business in the Philippines. This policy explains what happens to your information when you message our Facebook Page. Our Page is answered by an automated assistant, the "Front Desk", with a person reviewing anything that involves a price or an order. The Page is operated by this same business; there is no separate seller behind it.</p>

<h2>What we collect</h2>
<ul>
  <li>The messages you send to our Page, including any photos or files you attach (for example, your artwork).</li>
  <li>Your name as shown on Facebook Messenger, and the Page-scoped ID Meta assigns to your conversation with us.</li>
  <li>The details of what you ask for: product, size, quantity, material, finishes and similar specifications.</li>
</ul>
<p>We do not ask for, and do not want, your password, government ID numbers or payment card numbers through Messenger.</p>

<h2>Why we collect it</h2>
<ul>
  <li>To answer your inquiry and prepare a quotation.</li>
  <li>To keep a record of what was asked and what we replied, so an order can be produced correctly.</li>
  <li>To improve how the Front Desk answers common questions.</li>
</ul>

<h2>How it is stored</h2>
<p>Conversations are processed on Cloudflare (our hosting provider) and stored in a database hosted by Neon. Messages reach us through Meta Platforms, whose own privacy policy governs Facebook and Messenger. When a message needs the owner's approval &mdash; anything that involves a price or an order &mdash; a short summary is sent to him through Telegram, a messaging service used only by GumaPrint staff: your message excerpt, what you asked for, and the draft reply. We do not sell your information and we do not share it with anyone other than these service providers and, where a job is produced, the people producing it.</p>

<h2>How long we keep it</h2>
<p>We keep inquiry and order records for as long as needed to serve you and to meet our record-keeping obligations. You can ask us to delete your conversation at any time (see below).</p>

<h2>Your rights</h2>
<p>Under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173) you may ask what information we hold about you, ask us to correct it, or ask us to delete it. To do any of these, send a message to our Facebook Page, "Direct2Consumer Printing Services", and say what you would like done. We will act on it within a reasonable time and confirm when it is complete.</p>

<h2>Data deletion</h2>
<p>To have your conversation and related records deleted, message the Page with the words "delete my data". We will remove your messages and inquiry details from our systems, except for any record we are legally required to keep for a completed order.</p>

<h2>Changes</h2>
<p>If this policy changes, the new version will be published at this address with an updated effective date.</p>
</main>
</body>
</html>
`;
