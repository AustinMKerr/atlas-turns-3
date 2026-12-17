"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { wishlistUrl, DEFAULT_WISHLIST_URL, directionsUrl } = require("../config");
const { createFileStore } = require("../store");
const { createApp } = require("../server");

const AMAZON = "https://www.amazon.com/registries/gl/guest-view/1QIT1BAMZ3S49";
const WAIVER = "https://waiver.smartwaiver.com/w/fnv1owrtaj4vngcco1kqcc/web/";

async function withServer(t, options, fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-rsvp-"));
  const store = createFileStore(path.join(dir, "rsvps.json"));
  await store.init();
  const app = createApp({ store, adminPassword: "test-password-not-for-production", ...options });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    await store.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  await fn(base);
}

function cookieFrom(res) {
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return list.map((entry) => entry.split(";")[0]).join("; ");
}

async function postForm(url, fields, cookie) {
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  if (cookie) headers.cookie = cookie;
  return fetch(url, {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
}

test("wish list defaults to the Amazon registry and can be overridden", () => {
  assert.equal(wishlistUrl({}), AMAZON);
  assert.equal(DEFAULT_WISHLIST_URL, AMAZON);
  assert.equal(wishlistUrl({ WISHLIST_URL: "https://example.com/list" }), "https://example.com/list");
  assert.equal(wishlistUrl({ WISHLIST_URL: "  " }), "");
  assert.equal(wishlistUrl({ WISHLIST_URL: "hide" }), "");
});

test("directions link includes the venue", () => {
  const url = directionsUrl();
  assert.match(url, /^https:\/\/www\.google\.com\/maps\/dir\/\?/);
  assert.match(url, /Munchkin\+Town|Munchkin%20Town/);
  assert.match(url, /Suite\+130|Suite%20130/);
});

test("public page shows the invite, waiver, details, and default wish list", async (t) => {
  await withServer(t, {}, async (base) => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /Atlas's 3rd Birthday/);
    assert.match(html, /invitation\.jpg/);
    assert.match(html, /Sound the alarm/);
    assert.match(html, /Let's save the day!/);
    assert.match(html, /Sunday, January 17, 2027/);
    assert.match(html, /10:00 AM to 12:00 PM/);
    assert.match(html, /9:30 AM/);
    assert.match(html, /Munchkin Town/);
    assert.match(html, /14100 US Hwy 19 N, Suite 130/);
    assert.match(html, /Clearwater, FL 33764/);
    assert.match(html, /727-385-7483/);
    assert.match(html, new RegExp(WAIVER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /See Atlas's wish list/);
    assert.match(html, new RegExp(AMAZON.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /Every child attending needs a one-time waiver/);
    assert.doesNotMatch(html, /\/admin/);
    const image = await fetch(`${base}/invitation.jpg`);
    assert.equal(image.status, 200);
    assert.match(image.headers.get("content-type"), /image\/jpeg/);
  });
});

test("wish list section hides or uses an override", async (t) => {
  await withServer(t, { wishlistUrl: "" }, async (base) => {
    const html = await (await fetch(`${base}/`)).text();
    assert.doesNotMatch(html, /See Atlas's wish list/);
    assert.doesNotMatch(html, /amazon\.com/);
  });
  await withServer(t, { wishlistUrl: "https://example.com/gifts" }, async (base) => {
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /See Atlas's wish list/);
    assert.match(html, /https:\/\/example\.com\/gifts/);
    assert.doesNotMatch(html, /1QIT1BAMZ3S49/);
  });
  await withServer(t, { wishlistUrl: "javascript:alert(1)" }, async (base) => {
    const html = await (await fetch(`${base}/`)).text();
    assert.doesNotMatch(html, /javascript:/);
    assert.doesNotMatch(html, /See Atlas's wish list/);
  });
});

test("RSVP saves, updates the same family, and stays off the public page", async (t) => {
  await withServer(t, {}, async (base) => {
    const missing = await postForm(`${base}/rsvp`, { familyName: "   " });
    assert.equal(missing.status, 400);
    assert.match(await missing.text(), /Please tell us your family name/);

    const created = await postForm(`${base}/rsvp`, {
      familyName: "Rivera Family",
      attending: "yes",
      adults: "2",
      kids: "1",
      kidsNames: "Luz",
      contact: "727-555-0100",
      note: "Nuts allergy",
    });
    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), "/?thanks=yes");
    const thanks = await (await fetch(`${base}/?thanks=yes`)).text();
    assert.match(thanks, /You're on the list/);
    assert.doesNotMatch(thanks, /Rivera/);

    const updated = await postForm(`${base}/rsvp`, {
      familyName: "rivera family",
      attending: "yes",
      adults: "1",
      kids: "2",
      kidsNames: "Luz, Nico",
    });
    assert.equal(updated.status, 303);
    assert.equal(updated.headers.get("location"), "/?thanks=updated-yes");

    await postForm(`${base}/rsvp`, {
      familyName: "No Family",
      attending: "no",
      adults: "4",
      kids: "4",
    });

    const honeypot = await postForm(`${base}/rsvp`, {
      familyName: "Bot Family",
      attending: "yes",
      adults: "9",
      kids: "9",
      company_website: "https://spam.example",
    });
    assert.equal(honeypot.status, 303);

    const login = await fetch(`${base}/admin`);
    const loginHtml = await login.text();
    assert.equal(login.status, 200);
    assert.doesNotMatch(loginHtml, /Rivera/);
    assert.match(loginHtml, /Host guest list/);

    const denied = await postForm(`${base}/admin/login`, { password: "nope" });
    assert.equal(denied.status, 401);
    assert.doesNotMatch(await denied.text(), /Rivera/);

    const authed = await postForm(`${base}/admin/login`, { password: "test-password-not-for-production" });
    assert.equal(authed.status, 303);
    const cookie = cookieFrom(authed);
    assert.match(cookie, /atlas_host=/);

    const admin = await fetch(`${base}/admin`, { headers: { cookie } });
    const adminHtml = await admin.text();
    assert.match(adminHtml, /Families yes: 1\. Families no: 1\. Total adults: 1\. Total kids: 2\./);
    assert.match(adminHtml, /rivera family/);
    assert.match(adminHtml, /Luz, Nico/);
    assert.doesNotMatch(adminHtml, /Nuts allergy/);
    assert.doesNotMatch(adminHtml, /Bot Family/);
    const guests = adminHtml.match(/class="guest"/g) || [];
    assert.equal(guests.length, 2);

    const csvRes = await fetch(`${base}/admin/rsvps.csv`, { headers: { cookie } });
    assert.match(csvRes.headers.get("content-type"), /text\/csv/);
    const csv = await csvRes.text();
    assert.match(csv, /rivera family,yes,1,2,"Luz, Nico",,/);
    assert.match(csv, /No Family,no,4,4/);
    assert.doesNotMatch(csv, /Bot Family/);

    const lockedCsv = await fetch(`${base}/admin/rsvps.csv`);
    assert.equal(lockedCsv.status, 401);
    assert.doesNotMatch(await lockedCsv.text(), /Rivera|rivera/);

    const qr = await fetch(`${base}/admin/qr.png`, { headers: { cookie } });
    assert.equal(qr.status, 200);
    assert.match(qr.headers.get("content-type"), /image\/png/);
    const bytes = Buffer.from(await qr.arrayBuffer());
    assert.equal(bytes.subarray(0, 4).toString("hex"), "89504e47");
    assert.match(adminHtml, new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    const lockedQr = await fetch(`${base}/admin/qr.png`);
    assert.equal(lockedQr.status, 401);

    const home = await (await fetch(`${base}/`)).text();
    assert.doesNotMatch(home, /Rivera|No Family|Luz/);
  });
});

test("removing an RSVP drops it from the guest list", async (t) => {
  await withServer(t, {}, async (base) => {
    await postForm(`${base}/rsvp`, { familyName: "Temporary Family", attending: "yes", adults: "1", kids: "0" });
    const authed = await postForm(`${base}/admin/login`, { password: "test-password-not-for-production" });
    const cookie = cookieFrom(authed);
    const adminHtml = await (await fetch(`${base}/admin`, { headers: { cookie } })).text();
    const id = adminHtml.match(/\/admin\/rsvps\/(\d+)\/delete/)[1];
    const removed = await postForm(`${base}/admin/rsvps/${id}/delete`, {}, cookie);
    assert.equal(removed.status, 303);
    const after = await (await fetch(`${base}/admin`, { headers: { cookie } })).text();
    assert.match(after, /No RSVPs yet/);
    assert.doesNotMatch(after, /Temporary Family/);
  });
});
