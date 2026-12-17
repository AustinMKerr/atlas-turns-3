"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const QRCode = require("qrcode");
const { wishlistUrl } = require("./config");
const { createStoreFromEnv } = require("./store");
const {
  renderHome,
  renderLogin,
  renderAdmin,
  renderMessage,
  toCsv,
} = require("./page");

const COOKIE = "atlas_host";

function safeHttpUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

function collapse(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function cleanNote(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim();
}

function parseCount(value, label) {
  const text = collapse(first(value));
  if (text === "") return { value: 0 };
  if (!/^\d+$/.test(text)) {
    return { error: `Please enter a whole number of ${label}.` };
  }
  const count = Number(text);
  if (count > 20) {
    return { error: `Please keep ${label} to 20 or fewer, or text Austin.` };
  }
  return { value: count };
}

function formValues(body) {
  return {
    familyName: collapse(first(body.familyName)),
    attending: first(body.attending) === "yes" || first(body.attending) === "no"
      ? first(body.attending)
      : "",
    adults: collapse(first(body.adults)),
    kids: collapse(first(body.kids)),
    kidsNames: collapse(first(body.kidsNames)),
    contact: collapse(first(body.contact)),
    note: cleanNote(first(body.note)),
  };
}

function parseRsvp(body) {
  const values = formValues(body || {});
  if (collapse(first(body.company_website))) return { honeypot: true, values };
  if (!values.familyName) {
    return { error: "Please tell us your family name.", values };
  }
  if (values.familyName.length > 80) {
    return { error: "That name is a bit long. Please shorten it.", values };
  }
  if (values.attending !== "yes" && values.attending !== "no") {
    return { error: "Please choose whether your family will be there.", values };
  }
  const adults = parseCount(values.adults, "adults");
  if (adults.error) return { error: adults.error, values };
  const kids = parseCount(values.kids, "kids");
  if (kids.error) return { error: kids.error, values };
  if (values.kidsNames.length > 300) {
    return { error: "Please shorten the kids' names.", values };
  }
  if (values.contact.length > 120) {
    return { error: "Please shorten the phone or email.", values };
  }
  if (values.note.length > 500) {
    return { error: "Please shorten the note.", values };
  }
  return {
    values,
    value: {
      nameKey: values.familyName.toLowerCase(),
      familyName: values.familyName,
      attending: values.attending === "yes",
      adults: adults.value,
      kids: kids.value,
      kidsNames: values.kidsNames,
      contact: values.contact,
      note: values.note,
    },
  };
}

function passwordMatches(input, expected) {
  if (!expected) return false;
  const given = Buffer.from(String(input));
  const actual = Buffer.from(String(expected));
  if (given.length !== actual.length) return false;
  return crypto.timingSafeEqual(given, actual);
}

function signSession(expiresAt, password) {
  const body = `v1.${expiresAt}`;
  const mac = crypto.createHmac("sha256", password).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function sessionValid(token, password) {
  if (!token || !password) return false;
  const parts = String(token).split(".");
  if (parts.length !== 3) return false;
  const [version, exp, mac] = parts;
  if (version !== "v1") return false;
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = crypto
    .createHmac("sha256", password)
    .update(`${version}.${exp}`)
    .digest("base64url");
  const given = Buffer.from(mac);
  const actual = Buffer.from(expected);
  if (given.length !== actual.length) return false;
  return crypto.timingSafeEqual(given, actual);
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const text = part.trim();
    const eq = text.indexOf("=");
    if (eq === -1) continue;
    if (text.slice(0, eq) === name) {
      return decodeURIComponent(text.slice(eq + 1));
    }
  }
  return "";
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: req.protocol === "https",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

function publicOrigin(req) {
  const configured = safeHttpUrl(process.env.PUBLIC_URL || "");
  if (configured) return configured;
  return `${req.protocol}://${req.get("host")}`;
}

function sendHtml(res, status, html) {
  res.status(status);
  res.set("Cache-Control", "no-store");
  res.type("html").send(html);
}

function thanksMessage(code) {
  if (code === "yes") return "You're on the list. We can't wait to save the day with you!";
  if (code === "no") return "Thanks for letting us know. We'll miss you.";
  if (code === "updated-yes") return "We updated your RSVP. See you there!";
  if (code === "updated-no") return "We updated your RSVP. Thanks for telling us.";
  return "";
}

function ensureInvitationImage() {
  const jpg = path.join(__dirname, "public", "invitation.jpg");
  if (fs.existsSync(jpg)) return;
  const encoded = fs.readFileSync(path.join(__dirname, "public", "invitation.b64"), "utf8");
  fs.writeFileSync(jpg, Buffer.from(encoded.replace(/\s+/g, ""), "base64"));
}

function createApp(options = {}) {
  ensureInvitationImage();
  const store = options.store || createStoreFromEnv();
  const adminPassword = options.adminPassword !== undefined
    ? options.adminPassword
    : process.env.ADMIN_PASSWORD || "";
  const listUrl = options.wishlistUrl !== undefined
    ? options.wishlistUrl
    : wishlistUrl();
  const safeWishlist = safeHttpUrl(listUrl);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.urlencoded({ extended: false, limit: "32kb" }));
  app.use(express.json({ limit: "32kb" }));
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.set("X-Frame-Options", "DENY");
    res.set("X-Robots-Tag", "noindex");
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'"
    );
    next();
  });
  app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));

  function isAdmin(req) {
    return sessionValid(readCookie(req, COOKIE), adminPassword);
  }

  function homeOptions(req, extra) {
    return {
      origin: publicOrigin(req),
      wishlistUrl: safeWishlist,
      ...extra,
    };
  }

  app.get("/healthz", async (req, res) => {
    try {
      await store.ping();
      res.status(200).type("text/plain").send("ok");
    } catch (err) {
      console.error("health check failed", err.message);
      res.status(503).type("text/plain").send("unavailable");
    }
  });

  app.get("/robots.txt", (req, res) => {
    res.type("text/plain").send("User-agent: *\nDisallow: /\n");
  });

  app.get("/", (req, res) => {
    const thanks = thanksMessage(String(req.query.thanks || ""));
    sendHtml(res, 200, renderHome(homeOptions(req, { thanks })));
  });

  app.post("/rsvp", async (req, res) => {
    const parsed = parseRsvp(req.body || {});
    if (parsed.honeypot) return res.redirect(303, "/?thanks=yes");
    if (parsed.error) {
      return sendHtml(res, 400, renderHome(homeOptions(req, {
        error: parsed.error,
        values: parsed.values,
      })));
    }
    try {
      const result = await store.upsert(parsed.value);
      const code = `${result.updated ? "updated-" : ""}${parsed.value.attending ? "yes" : "no"}`;
      return res.redirect(303, `/?thanks=${code}`);
    } catch (err) {
      console.error("rsvp save failed", err.message);
      return sendHtml(res, 500, renderHome(homeOptions(req, {
        error: "We couldn't save that just now. Please text Austin and try again.",
        values: parsed.values,
      })));
    }
  });

  app.get("/admin", async (req, res, next) => {
    if (!isAdmin(req)) {
      return sendHtml(res, 200, renderLogin({ origin: publicOrigin(req) }));
    }
    try {
      const rsvps = await store.list();
      return sendHtml(res, 200, renderAdmin({ origin: publicOrigin(req), rsvps }));
    } catch (err) {
      return next(err);
    }
  });

  app.post("/admin/login", (req, res) => {
    const password = String(first(req.body.password) ?? "");
    if (!passwordMatches(password, adminPassword)) {
      return sendHtml(res, 401, renderLogin({
        origin: publicOrigin(req),
        error: "That password didn't match.",
      }));
    }
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    res.cookie(COOKIE, signSession(expiresAt, adminPassword), cookieOptions(req));
    return res.redirect(303, "/admin");
  });

  app.post("/admin/logout", (req, res) => {
    res.clearCookie(COOKIE, { path: "/", sameSite: "lax", secure: req.protocol === "https" });
    return res.redirect(303, "/admin");
  });

  app.get("/admin/rsvps.csv", async (req, res, next) => {
    if (!isAdmin(req)) {
      return sendHtml(res, 401, renderLogin({
        origin: publicOrigin(req),
        error: "Please enter the host password.",
      }));
    }
    try {
      const csv = toCsv(await store.list());
      res.status(200);
      res.set("Cache-Control", "no-store");
      res.set("Content-Type", "text/csv; charset=utf-8");
      res.set("Content-Disposition", "attachment; filename=\"atlas-rsvps.csv\"");
      return res.send(csv);
    } catch (err) {
      return next(err);
    }
  });

  app.get("/admin/qr.png", async (req, res, next) => {
    if (!isAdmin(req)) {
      return sendHtml(res, 401, renderLogin({
        origin: publicOrigin(req),
        error: "Please enter the host password.",
      }));
    }
    try {
      const buffer = await QRCode.toBuffer(publicOrigin(req), {
        type: "png",
        width: 640,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#1c1c1c", light: "#ffffff" },
      });
      res.status(200);
      res.set("Cache-Control", "no-store");
      res.type("png");
      if (req.query.download === "1") {
        res.set("Content-Disposition", "attachment; filename=\"atlas-party-qr.png\"");
      }
      return res.send(buffer);
    } catch (err) {
      return next(err);
    }
  });

  app.post("/admin/rsvps/:id/delete", async (req, res, next) => {
    if (!isAdmin(req)) {
      return sendHtml(res, 401, renderLogin({
        origin: publicOrigin(req),
        error: "Please enter the host password.",
      }));
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.redirect(303, "/admin");
    try {
      await store.remove(id);
      return res.redirect(303, "/admin");
    } catch (err) {
      return next(err);
    }
  });

  app.use((req, res) => {
    sendHtml(res, 404, renderMessage({
      origin: publicOrigin(req),
      title: "Page not found",
      message: "That page isn't part of the party site.",
    }));
  });

  app.use((err, req, res, next) => {
    console.error(err);
    if (res.headersSent) return next(err);
    sendHtml(res, 500, renderMessage({
      origin: publicOrigin(req),
      title: "Something went wrong",
      message: "Please text Austin and try again.",
    }));
  });

  return app;
}

async function initStore(store) {
  let lastError;
  for (let attempt = 1; attempt <= 15; attempt += 1) {
    try {
      await store.init();
      return;
    } catch (err) {
      lastError = err;
      console.error(`database not ready (${attempt}/15): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  throw lastError;
}

async function start() {
  if (process.env.NODE_ENV === "production") {
    if (!process.env.DATABASE_URL || !String(process.env.DATABASE_URL).trim()) {
      console.error("DATABASE_URL is required when NODE_ENV=production");
      process.exit(1);
    }
    if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 16) {
      console.error("ADMIN_PASSWORD must be a generated password of at least 16 characters");
      process.exit(1);
    }
  }
  const store = createStoreFromEnv();
  await initStore(store);
  const app = createApp({ store });
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`listening on ${port}`);
  });
  const shutdown = () => {
    server.close(() => {
      store.close().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  parseRsvp,
  safeHttpUrl,
};
