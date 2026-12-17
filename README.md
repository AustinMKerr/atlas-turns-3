# Atlas's 3rd Birthday

Mobile-first page for Atlas's party on Sunday, January 17, 2027, 10:00 AM to 12:00 PM at Munchkin Town in Clearwater. Guests can RSVP, open the waiver, get directions, and see the wish list. The public page does not show anyone else's RSVP.

## Run locally

```bash
npm install
ADMIN_PASSWORD="$(openssl rand -hex 24)" npm start
```

Open http://localhost:3000. The host guest list is at http://localhost:3000/admin. Without `DATABASE_URL`, RSVPs are stored in `data/rsvps.json` (that folder is only for local development; the hosted site uses Postgres).

## Wish list

The section is shown by default. The link is:

https://www.amazon.com/registries/gl/guest-view/1QIT1BAMZ3S49

To change it later, set the `WISHLIST_URL` environment variable and restart (on Render, open the web service, go to **Environment**, add or edit `WISHLIST_URL`, and save — saving redeploys).

- Leave `WISHLIST_URL` unset to keep the Amazon list above.
- Set `WISHLIST_URL` to a full `https://` link to replace it.
- Set `WISHLIST_URL` to `hide`, or save it as an empty value, to remove the section.

Example locally:

```bash
WISHLIST_URL="https://www.amazon.com/registries/gl/guest-view/1QIT1BAMZ3S49" npm start
```

## Other settings

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Host password for `/admin`. Generate one with `openssl rand -hex 24`. Do not commit it. |
| `DATABASE_URL` | Postgres connection string. Required when `NODE_ENV=production`. |
| `PUBLIC_URL` | Party page URL encoded in the admin QR code, such as `https://atlas-turns-3.onrender.com`. If unset, the QR uses the address the browser used. |
| `PORT` | Listen port. Render sets this. |

`/admin` lists every RSVP, totals for families yes/no and adults/kids who are coming, a CSV download, and a QR code for the party page. Signing in again with the same family name updates that RSVP.
