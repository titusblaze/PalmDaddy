# Palm Daddy storefront and Sheet API

The Vite storefront uses a Node API, which securely proxies requests to an Apps Script Web App bound to the separate PalmDaddy Google Sheet. Apps Script manages the sheet; no service-account JSON is needed.

## Google Sheet setup

1. Open the PalmDaddy sheet and choose **Extensions → Apps Script**.
2. Replace the editor contents with `google-apps-script/Code.gs` and save.
3. In Apps Script **Project Settings → Script Properties**, add `API_KEY` with a long random secret.
4. Deploy as a Web App, executing as the sheet owner. The endpoint requires that private API key for every write/read operation.
5. Copy the deployed `/exec` URL into `GOOGLE_APPS_SCRIPT_URL` in `.env`; put the same secret into `APPS_SCRIPT_API_KEY`. Set `ADMIN_API_KEY` to a separate owner-only secret.
6. Run `npm run api` and `npm run dev` in separate terminals. Sign in at `/admin` and select **Initialize Sheets** to create all tabs and seed the catalog/settings.

## Tabs created

- **Site Settings** — editable homepage copy, logo and section images, contact links, WhatsApp number, location/map, opening hours, and footer text. Owner edits here flow through `/api/settings` to the storefront.
- **Products** — category, image URL, description, ingredients, price, featured-item fields, and active state. Add Pathaneer, Fresh Juice, or any new category from the owner dashboard.
- **Orders** — one row per ordered product, with the shared order ID, customer and fulfilment details, quantity, line total, order total, status, and amount received.
- **Reports** — daily/monthly order count, cancellations, sales, received amount, units, and average order value. Apps Script refreshes this after orders and staff updates.
- **Staff Access** — staff names, hashed keys, active status, and last-used time. The owner generates one-time keys in `/admin`; the raw key is never saved in the sheet.

## Portals and checkout

- `/login` is the staff login; `/staff` lists and updates orders, payment received, completion, and cancellations.
- `/admin` is owner-only and contains reports, website settings, product management, staff keys, and sheet setup.
- Checkout saves to the Sheet before opening a prefilled WhatsApp message to `+91 90422 10988`. WhatsApp still requires the user to press Send. No payment gateway is connected.
