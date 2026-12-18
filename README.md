# Folio • Etsy listing studio

Next.js studio for multiple jewellery sellers. Each seller has an independent login, an active Etsy connection, templates and a private listing workspace. Sharing a shop across studio accounts is blocked even after disconnect.

## Install

Use Node.js 24 and a dedicated MongoDB database. Copy .env.example to .env.local in the project root. Never commit that file or paste credentials into product data.

    npm ci
    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Save that output privately as APP_KEY. Keep the same key on every instance and back it up securely. Losing it prevents decryption of authenticator secrets and Etsy tokens. Enter MONGODB_URI with the database name, for example mongodb://127.0.0.1:27017/folio for local development. Set APP_ORIGIN to the exact origin, without a trailing slash. For local testing use http://127.0.0.1:3000.

    npm run build
    npm start

## Deploy on Render

Create a Blueprint from this repository using render.yaml. Supply MONGODB_URI, APP_KEY (64 random hex characters), RESEND_API_KEY and EMAIL_FROM (a sender on your verified Resend domain). Keep these values in Render Environment. Reuse the current APP_KEY on upgrades. The Blueprint listens on 0.0.0.0 and Render's PORT. Use the same start command for a manually created web service. APP_ORIGIN defaults to RENDER_EXTERNAL_URL on Render. Override it for a custom HTTPS domain and use only that domain.

The health endpoint /api/health is a process check. The app checks /api/startup separately for missing settings, host and database connectivity. Missing settings show Setup required. A database outage leaves access closed with a retry button. No demo session is created. When email settings are absent, existing accounts can still sign in and self-service enrollment and recovery are unavailable.

Configuring mail opens registration to anyone who can verify an email address. Enable it only when ready for public signup. Apply rate limits at the edge and monitor email usage, database storage and shared API quotas. For a private install leave email settings unset and use operator invitations. Add ETSY_KEY and ETSY_SECRET to enable shop connections. Add GEMINI_API_KEY for generated copy. Publishing starts off.

## Seller onboarding

1. Choose Create account, enter your email and request a code. Enter the eight-digit code and a password of 12–128 characters. The latest code expires after ten minutes or five attempts. If setup is interrupted, request another code.
2. Scan the QR code in your authenticator app, or use manual setup. Enter the six-digit app code to activate the account. Use email, password and a fresh app code on future visits. Sessions last eight hours.
3. Choose Connect Etsy, authorize on Etsy and verify the shop before saving defaults. Each seller connects their own shop.
4. Forgot password requires the email code and your existing authenticator. A successful reset revokes previous sessions. Contact the operator if you lose your phone.

## Optional operator tools

Normal registration requires no CLI. The operator can issue a private 24-hour setup invitation, disable access, or recover a lost authenticator. Verify identity independently before recovery. Reset clears existing credentials and can restore disabled users. Protect invitation URLs like credentials.

    npm run seller -- invite seller@example.com
    npm run seller -- disable seller@example.com
    npm run seller -- reset seller@example.com

## Try a sample

With ETSY_LIVE=false and Etsy disconnected, choose Try sample batch to load three illustrated prints.

1. Open Preview, check every photo, price, stock, tags and production details.
2. Edit details and save. Switching products or cancelling discards unsaved edits.
3. Approve listing. A saved edit resets approval. A second confirmation is required for publishing.
4. In demo mode select Simulate publish. The simulation only updates local status. No Etsy listing is created.
5. To test folder import instead, select the included samples folder. Remove the corresponding demo items first if already loaded.

## Your batch

Select an extracted folder. Each product's files must be together in one directory.

    Products/
      Green Vase/
        product.json
        01.jpg
        02.png
      Ceramic Bowl/
        product.json
        01.webp

Copy public/product.json into each folder. Replace every example value with accurate details. Save as UTF-8 JSON with numbers for price, quantity and taxonomy_id. The file is deliberately marked demo. For real imports set demo to false and configure live mode before uploading. Previously imported demo records always remain simulations.

- name and facts supply the fallback title and description. Include actual materials, dimensions, contents and exclusions. Use a different description for each product. Exact duplicate descriptions ignoring ASCII case and surrounding spaces block approval. Review generated text for accuracy, originality and rights.
- Price uses the shop currency. The connected shop supplies the currency. No exchange rate conversion. Quantity 1–999.
- who_made accepts i_did, someone_else or collective. Use a valid Etsy when_made value such as made_to_order only when accurate. Use a valid seller taxonomy ID. Omit taxonomy_id to use your saved default category. Zero is for testing only.
- 1–10 JPG, PNG or WebP photos, max 8 MB and 40 megapixels each, under 32 MB per product including form overhead. Number files in display order. Images are normalized to JPEG, white background, max 2600 px and metadata stripped. Keep original files. Identical normalized image sets are blocked within this workspace.
- Imports run sequentially. Keep the tab open. An invalid folder reports an error without cancelling other folders.

## Optional Gemini

Set GEMINI_API_KEY and an available multimodal GEMINI_MODEL. Restart npm start and sign in. A real folder import now sends its first image, name and facts to Google even in demo mode. Only import data you have permission to share. The built-in sample button skips AI. A failed generation keeps your supplied details and shows a warning. Check provider billing before use.

## Connect your Etsy shop

For a multi-seller rollout, obtain [Etsy Commercial Access](https://developers.etsy.com/documentation/) before connecting other sellers. Register your app at https://www.etsy.com/developers . Review https://developers.etsy.com/documentation/essentials/authentication/ and https://developers.etsy.com/documentation/tutorials/listings/ .

1. Keep ETSY_LIVE=false during setup. Set ETSY_KEY (keystring) and ETSY_SECRET. Gemini settings are optional. Remove legacy shop and profile variables from your private environment. They are no longer used.
2. Set APP_ORIGIN without a trailing slash. Register the exact APP_ORIGIN followed by /api/callback in Etsy. For HTTPS use a trusted local TLS reverse proxy to 127.0.0.1:3000 that preserves Host and Origin. For example use Caddy with a locally trusted certificate and the following Caddyfile, APP_ORIGIN=https://localhost and callback https://localhost/api/callback. Keep access private.

       https://localhost {
           bind 127.0.0.1
           tls internal
           reverse_proxy 127.0.0.1:3000
       }

3. Restart, open the configured origin, then sign in with the studio credentials and click Connect Etsy. Sign in on Etsy and allow access. Existing users should reconnect once for shop permissions. The app uses OAuth PKCE and listings_r / listings_w / transactions_r / shops_r. Confirm the automatically detected owner, shop and currency. Select shipping, processing, a return policy where required, and an optional default jewellery category. Click Save as default. Choices are saved in the seller workspace. Manage account → Refresh reloads Etsy options. If a profile is missing, create it in Etsy Shop Manager. Saving changes resets approval for affected editable drafts in this currency and preserves explicit categories. Published listings are untouched. Reconnect if you rotate the Etsy secret or change shops.
4. When ready for paid listings, set ETSY_LIVE=true and restart. Import a new product with demo false. Review the shop, currency, shipping, processing, facts, category and price before approval and again before confirming. A live confirmation creates an Etsy draft, uploads the images, then requests activation. Standard Etsy listing fees apply. Check https://www.etsy.com/legal/fees/ for current charges.
5. If Check Etsy or Publishing persists after interruption, inspect Etsy Shop Manager, including drafts, before doing anything else. The app deliberately locks uncertain records. Finish or reconcile the draft directly on Etsy. Never blindly retry or delete the database to bypass this lock.

## Scope and data protection

Use HTTPS for production. Run the Node server behind a trusted reverse proxy that preserves Host and Origin, enforces request size and rate limits and redacts cookies, authorization data and OAuth query strings from logs. Keep database access limited to the application network and use TLS, least-privilege credentials and protected backups. Use a dedicated database for each environment. Never expose the development server.

The server uses Mongoose's MongoDB connection and native collection operations. Passwords use salted scrypt. Authenticator secrets and Etsy credentials use AES-256-GCM with per-account context. Session cookies are HTTP-only, SameSite=Lax and Secure on HTTPS. Sessions, challenges, OAuth state and rate limits expire. Activity events expire after 90 days. Failed confirmations can leave a locked record pending manual Etsy review.

Photos use private MongoDB documents by default. For authenticated Cloudinary storage provide all three CLOUDINARY variables together and keep them configured for existing uploads. The server checks ownership before delivering a photo. Storage operations span services, so reconcile orphaned assets after interrupted uploads or deletes.

SQLite files are left untouched and are never assigned to new sellers. Back up any existing workspace before upgrading. Reconnect Etsy and import your source folders into the correct account. Check previously published products in Shop Manager to avoid relisting them. Browser-local templates from older releases are not imported.

The preview approximates the buyer layout. Etsy controls final rendering, category rules, availability and charges. Physical products only, no digital downloads, custom production partner setup or inventory synchronization. The app uses is_supply=false. Check eligibility and additional seller disclosures before publishing. Do not use the live flow if your product needs fields the editor cannot supply.

## Checks

Run npm test for unit tests. For the HTTP integration suite use an isolated build with a fresh local test database, APP_ORIGIN=http://127.0.0.1:3000, MONGODB_URI=mongodb://127.0.0.1:27017/folio_test_local, a disposable APP_KEY, ETSY_LIVE=false and no external service keys. Start the app, then run node --env-file=.env.local tests/multi.integration.mjs in a second terminal with the same environment. This creates disposable accounts and mock records. Never point these tests at real data.

## Dashboard and Etsy identity

Seller login unlocks the studio. Etsy authorization is separate. Open Shop setup to check keys, shop ID, currency, profiles and callback. Etsy requires HTTPS for OAuth, even if the local demo runs over HTTP. The registered callback must match the displayed URL exactly.

The dashboard checks the Etsy shop owner against the numeric member ID from the OAuth token. It shows Etsy's shop name, shop ID and seller ID without exposing credentials. Recheck with Manage account → Verify again. A mismatched or unavailable shop blocks publishing. Confirmation displays the target and the server verifies it again immediately before creating the draft. Disconnect removes the local token. Revoke app access separately in Etsy if needed.

Listing counts reflect visible local records for this shop. Published counts confirmed activations from this workspace, not a live sync of your entire Etsy shop. Estimated fees include approved non-demo records for the configured shop at $0.20 each before taxes. They are not a bill. Click a count to filter the queue or search titles, names and tags. Activity lists current warnings and the last 60 events from this tab. Session events reset on reload. Folder progress tracks completed folders and server-reported processing stages.


## Jewellery

Select New jewellery for a photo upload without JSON. Choose the maker and production date accurately. Use made_to_order only for products made to order. Select an Etsy jewellery category or use the configured default. Manual IDs are under Advanced category. Review generated copy against actual materials and stones. No purity or certification can be determined from a photo.

For a single item, leave options empty. For selectable choices, tap at least two choices per option or enter comma-separated values under Custom sizes & colours. Use an explicit size system such as Ring size (US) or Ring size (India). An option with only one value belongs in the description. Example values are illustrative. Save template stores the type, labels, choices and price adjustments in MongoDB for this seller and shop. Saving with the same name replaces that template. Use the same currency when reusing it. The template does not include stock, photos or buyer data.

Enter the base price and stock per combination. Check prices & stock builds the grid automatically. Use Build combinations in the existing listing editor. Rebuilding replaces any row overrides, so finish individual prices and stock last. Zero stock disables that combination. The stock count is independent per combination, not pooled stock across sizes. The editor allows 30 choices per option, at most 200 combinations, and total sellable stock of 1–999. Changes reset approval. Check the summary before confirming. Review the description again after changing options. Folder imports can also be configured after import via Add jewellery options.

Live publishing uses two Etsy custom variation slots at most. Etsy category restrictions still apply. All variations share the listing gallery and processing profile. Variations are not linked to specific photos. A failed inventory verification leaves activation paused for manual inspection in Etsy Shop Manager. Test with demo mode before using a live shop.

## Shop performance

Reconnect Etsy once to authorize reading orders. Shop verification checks the owner before requesting receipts. Turning on live publishing is separate. Connecting hides sample listings and disconnected practice drafts without deleting them. Sales charts use verified shop data only.

Sales use up to 1,000 recent paid receipts in the last 90 UTC days, including today. The dashboard flags truncated results and excluded receipts with incomplete or mismatched currency data. Item sales use price times quantity, excluding cancelled orders and shipping, before refunds and fees. Average order divides item sales by qualifying orders. Best sellers rank by units. Only daily aggregates and product summaries reach the UI. Buyer addresses and contact details are never persisted by this report.
