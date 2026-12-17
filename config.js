"use strict";

// Amazon wish list used when WISHLIST_URL is not set.
// Set WISHLIST_URL to another http(s) link to replace it.
// Set WISHLIST_URL to "hide", or leave it blank, to remove the section.
const DEFAULT_WISHLIST_URL =
  "https://www.amazon.com/registries/gl/guest-view/1QIT1BAMZ3S49";

const event = {
  title: "Atlas's 3rd Birthday",
  dateLabel: "Sunday, January 17, 2027",
  timeLabel: "10:00 AM to 12:00 PM",
  arriveLabel: "Please arrive by 9:30 AM",
  venue: "Munchkin Town",
  addressLine: "14100 US Hwy 19 N, Suite 130",
  cityLine: "Clearwater, FL 33764",
  host: "Austin",
  phoneDisplay: "727-385-7483",
  phoneTel: "+17273857483",
  waiverUrl:
    "https://waiver.smartwaiver.com/w/fnv1owrtaj4vngcco1kqcc/web/",
};

function wishlistUrl(env = process.env) {
  if (env.WISHLIST_URL === undefined || env.WISHLIST_URL === null) {
    return DEFAULT_WISHLIST_URL;
  }
  const trimmed = String(env.WISHLIST_URL).trim();
  if (trimmed === "" || trimmed.toLowerCase() === "hide") return "";
  return trimmed;
}

function directionsUrl() {
  const destination = `${event.venue}, ${event.addressLine}, ${event.cityLine}`;
  const params = new URLSearchParams({ api: "1", destination });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

module.exports = {
  DEFAULT_WISHLIST_URL,
  event,
  wishlistUrl,
  directionsUrl,
};
