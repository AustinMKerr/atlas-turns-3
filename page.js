"use strict";

const { event, directionsUrl } = require("./config");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function star(className) {
  return `<svg class="star ${className}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.7l2.8 6.7 7.2.6-5.5 4.6 1.7 7.1L12 16.9 6 20.7l1.7-7.1L2.2 9l7.2-.6z"/></svg>`;
}

function layout({ title, origin, body, script = "" }) {
  const image = `${origin}/invitation.jpg`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#e2232a">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lilita+One&amp;family=Nunito:wght@400;700;800&amp;family=Yellowtail&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<meta property="og:title" content="${escapeHtml(event.title)}">
<meta property="og:description" content="${escapeHtml(event.dateLabel)}, ${escapeHtml(event.timeLabel)} at ${escapeHtml(event.venue)} in Clearwater.">
<meta property="og:image" content="${escapeHtml(image)}">
</head>
<body>
${star("bg-star b1")}${star("bg-star b2")}${star("bg-star b3")}${star("bg-star b4")}
${body}
${script}
</body>
</html>`;
}

function checked(values, expected) {
  return values.attending === expected ? " checked" : "";
}

function renderHome({ origin, wishlistUrl, thanks, error, values }) {
  const form = values || {
    familyName: "",
    attending: "",
    adults: "",
    kids: "",
    kidsNames: "",
    contact: "",
    note: "",
  };
  const maps = directionsUrl();
  const thanksHtml = thanks
    ? `<div class="banner thanks" role="status"><p>${escapeHtml(thanks)}</p></div>`
    : "";
  const errorHtml = error
    ? `<div class="banner error" role="alert"><p>${escapeHtml(error)}</p></div>`
    : "";
  const wishlistHtml = wishlistUrl
    ? `<section class="ribbon" id="wishlist">
        <h2 class="script">A few wishes</h2>
        <p>If you'd like to bring a gift, Atlas has a list.</p>
        <a class="ribbon-button" href="${escapeHtml(wishlistUrl)}" target="_blank" rel="noopener noreferrer">See Atlas's wish list</a>
      </section>`
    : "";

  const body = `<a class="skip" href="#rsvp">Skip to RSVP</a>
<main class="wrap">
  <nav class="topbar" aria-label="Page">
    <a class="waiver-link" href="#waiver">Sign the waiver</a>
    <a class="rsvp-link" href="#rsvp">RSVP</a>
  </nav>
  <div class="hero">
    ${star("s1")}${star("s2")}${star("s3")}${star("s4")}${star("s5")}
    <img src="/invitation.jpg" width="1100" height="1540" alt="Invitation: Sound the alarm! Join us to celebrate Atlas's 3rd birthday, with a watercolor red fire truck and firefighter helmet.">
  </div>
  <section class="waiver" id="waiver">
    <h2>Every child needs a waiver</h2>
    <p>Every child attending needs a one-time waiver.</p>
    <a class="sign" href="${escapeHtml(event.waiverUrl)}" target="_blank" rel="noopener noreferrer">Sign the waiver</a>
  </section>
  <section class="card" id="details">
    <h1>${escapeHtml(event.title)}</h1>
    <p class="date">${escapeHtml(event.dateLabel)}</p>
    <p class="time">${escapeHtml(event.timeLabel)}</p>
    <p class="arrive">${escapeHtml(event.arriveLabel)}</p>
    <p class="venue">${escapeHtml(event.venue)}</p>
    <p class="address">${escapeHtml(event.addressLine)}<br>${escapeHtml(event.cityLine)}</p>
    <a class="directions" href="${escapeHtml(maps)}">Get directions</a>
    <p class="host">Hosted by ${escapeHtml(event.host)}.<br>Questions? <a href="tel:${escapeHtml(event.phoneTel)}">${escapeHtml(event.phoneDisplay)}</a></p>
  </section>
  ${wishlistHtml}
  <section class="card" id="rsvp">
    <h2 class="section-title">RSVP</h2>
    <p class="hint">Tell ${escapeHtml(event.host)} if your family can make it.</p>
    ${thanksHtml}
    ${errorHtml}
    <form method="post" action="/rsvp">
      <label class="field">
        <span>Guest or family name</span>
        <input name="familyName" required maxlength="80" autocomplete="name" value="${escapeHtml(form.familyName)}">
      </label>
      <fieldset>
        <legend>Will you be there?</legend>
        <div class="choices">
          <label class="choice"><input type="radio" name="attending" value="yes" required${checked(form, "yes")}> We'll be there</label>
          <label class="choice"><input type="radio" name="attending" value="no"${checked(form, "no")}> We can't make it</label>
        </div>
      </fieldset>
      <label class="field">
        <span>Number of adults</span>
        <input name="adults" type="number" inputmode="numeric" min="0" max="20" value="${escapeHtml(form.adults)}">
      </label>
      <label class="field">
        <span>Number of kids</span>
        <input name="kids" type="number" inputmode="numeric" min="0" max="20" value="${escapeHtml(form.kids)}">
      </label>
      <label class="field">
        <span>Kids' names (optional)</span>
        <input name="kidsNames" maxlength="300" autocomplete="off" value="${escapeHtml(form.kidsNames)}">
      </label>
      <label class="field">
        <span>Phone or email (optional)</span>
        <input name="contact" maxlength="120" autocomplete="on" value="${escapeHtml(form.contact)}">
      </label>
      <label class="field">
        <span>Note (optional)</span>
        <textarea name="note" maxlength="500">${escapeHtml(form.note)}</textarea>
      </label>
      <div class="hp" aria-hidden="true">
        <label for="company_website">Company website</label>
        <input id="company_website" name="company_website" tabindex="-1" autocomplete="off">
      </div>
      <button class="submit" type="submit">Send RSVP</button>
    </form>
    <p class="waiver-reminder">Every child attending needs a <a href="${escapeHtml(event.waiverUrl)}" target="_blank" rel="noopener noreferrer">one-time waiver</a>.</p>
  </section>
  <footer>
    <p class="script">Let's save the day!</p>
    <p class="footer-phone">Questions? <a href="tel:${escapeHtml(event.phoneTel)}">${escapeHtml(event.phoneDisplay)}</a></p>
  </footer>
</main>`;

  return layout({ title: event.title, origin, body });
}

function renderLogin({ origin, error }) {
  const errorHtml = error
    ? `<div class="banner error" role="alert"><p>${escapeHtml(error)}</p></div>`
    : "";
  const body = `<main class="login">
    <p class="script">Sound the alarm!</p>
    <h1>Host guest list</h1>
    <p class="hint">This page is only for the host.</p>
    ${errorHtml}
    <form method="post" action="/admin/login">
      <label class="field">
        <span>Password</span>
        <input name="password" type="password" autocomplete="current-password" required>
      </label>
      <button class="submit" type="submit">View RSVPs</button>
    </form>
  </main>`;
  return layout({ title: "Host guest list", origin, body });
}

function formatWhen(iso) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

function contactHtml(contact) {
  const value = String(contact || "").trim();
  if (!value) return "";
  if (/^[^\s@]+@[^\s@]+$/.test(value)) {
    return `<a href="mailto:${escapeHtml(value)}">${escapeHtml(value)}</a>`;
  }
  const digits = value.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length >= 7) {
    return `<a href="tel:${escapeHtml(digits)}">${escapeHtml(value)}</a>`;
  }
  return escapeHtml(value);
}

function summarize(rsvps) {
  const yes = rsvps.filter((row) => row.attending);
  const no = rsvps.filter((row) => !row.attending);
  return {
    familiesYes: yes.length,
    familiesNo: no.length,
    adults: yes.reduce((sum, row) => sum + row.adults, 0),
    kids: yes.reduce((sum, row) => sum + row.kids, 0),
  };
}

function renderAdmin({ origin, rsvps }) {
  const totals = summarize(rsvps);
  const sentence = `Families yes: ${totals.familiesYes}. Families no: ${totals.familiesNo}. Total adults: ${totals.adults}. Total kids: ${totals.kids}.`;
  const cards = rsvps.length
    ? rsvps.map((row) => {
        const kidsLine = row.kidsNames
          ? `<p>Kids' names: ${escapeHtml(row.kidsNames)}</p>`
          : "";
        const contact = contactHtml(row.contact);
        const contactLine = contact ? `<p>${contact}</p>` : "";
        const noteLine = row.note ? `<p>${escapeHtml(row.note)}</p>` : "";
        const when = row.updatedAt.slice(0, 19) !== row.createdAt.slice(0, 19)
          ? `Submitted ${formatWhen(row.createdAt)} · Updated ${formatWhen(row.updatedAt)}`
          : `Submitted ${formatWhen(row.createdAt)}`;
        return `<article class="guest">
          <header>
            <h2>${escapeHtml(row.familyName)}</h2>
            <span class="pill ${row.attending ? "yes" : "no"}">${row.attending ? "Coming" : "Not coming"}</span>
          </header>
          <p>${row.adults} adults · ${row.kids} kids</p>
          ${kidsLine}
          ${contactLine}
          ${noteLine}
          <p class="meta">${escapeHtml(when)}</p>
          <form class="remove" method="post" action="/admin/rsvps/${row.id}/delete" data-name="${escapeHtml(row.familyName)}">
            <button class="linkish" type="submit" aria-label="Remove ${escapeHtml(row.familyName)}">Remove</button>
          </form>
        </article>`;
      }).join("")
    : `<p class="hint">No RSVPs yet. When guests respond, they'll show up here.</p>`;

  const body = `<main class="wrap">
    <p class="script">Sound the alarm!</p>
    <h1>Guest list</h1>
    <p class="summary">${escapeHtml(sentence)}</p>
    <ul class="totals">
      <li><span class="num">${totals.familiesYes}</span><span>Families yes</span></li>
      <li><span class="num">${totals.familiesNo}</span><span>Families no</span></li>
      <li><span class="num">${totals.adults}</span><span>Total adults</span></li>
      <li><span class="num">${totals.kids}</span><span>Total kids</span></li>
    </ul>
    <p class="fine">Adult and kid totals count families who are coming.</p>
    <div class="actions">
      <a class="button" href="/admin/rsvps.csv">Download CSV</a>
      <a class="button" href="/admin/qr.png?download=1">Download QR code</a>
    </div>
    <img class="qr-preview" src="/admin/qr.png" alt="QR code that opens the party page">
    <p class="qr-note">This code opens ${escapeHtml(origin)}</p>
    <p class="fine"><a href="/">View the party page</a></p>
    ${cards}
    <form class="logout" method="post" action="/admin/logout">
      <button class="linkish" type="submit">Log out</button>
    </form>
  </main>`;

  return layout({
    title: "Guest list",
    origin,
    body,
    script: `<script src="/admin.js" defer></script>`,
  });
}

function renderMessage({ origin, title, message }) {
  const body = `<main class="login">
    <h1>${escapeHtml(title)}</h1>
    <p class="hint">${escapeHtml(message)}</p>
    <p class="hint"><a href="/">Back to the party</a></p>
  </main>`;
  return layout({ title, origin, body });
}

function toCsv(rsvps) {
  const headers = [
    "Family name",
    "Attending",
    "Adults",
    "Kids",
    "Kids' names",
    "Phone or email",
    "Note",
    "Submitted",
    "Updated",
  ];
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rsvps) {
    lines.push(
      [
        row.familyName,
        row.attending ? "yes" : "no",
        row.adults,
        row.kids,
        row.kidsNames,
        row.contact,
        row.note,
        row.createdAt,
        row.updatedAt,
      ].map(csvCell).join(",")
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[",\r\n]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

module.exports = {
  escapeHtml,
  renderHome,
  renderLogin,
  renderAdmin,
  renderMessage,
  summarize,
  toCsv,
};
