# Folio • Etsy listing studio

Next.js bulk and individual listing studio for Etsy sellers. Each seller has an independent login, an active Etsy connection, templates and a private listing workspace. Sharing a shop across studio accounts is blocked even after disconnect.

## Bulk studio

After sign-in the studio opens on the batch sheet. Single listings keeps the earlier jewellery editor, sample data tools, analytics and JSON importer separate. The optional anonymous browser preview only demonstrates the earlier editor.

To inspect files locally, check **Preview only · no upload** before selecting a ZIP or folder. Browse products with Previous and Next. The preview reads optional price and facts from product.json in each folder. A master price takes priority. No drafts are created. Uncheck the box and reselect the files to import using master settings.

1. Choose New batch and Master settings. Set the price, stock per combination, maker and production date. Choose an Etsy category, shipping profile and processing profile from your connected shop. You can prepare unconnected drafts and explicitly move them to a connected shop later. Moving clears prices and approvals. Recheck the shop currency.
2. Save a reusable template or start from Jewelry, Apparel, Personalized gifts, Home decor, Digital products or Art and accessories. Shared settings apply to subsequent imports. Use Apply master to overwrite shared fields on selected rows. Copy settings uses the first eligible row in batch order. Keep product-specific facts out of shared settings.
3. Select the parent folder or drag multiple folders or a ZIP onto the drop zone. For example, put main.jpg and 02.jpg in each of Launch/Ring A and Launch/Ring B. One containing folder becomes one row. Main, front, hero, cover and primary get priority, followed by natural filename order. ZIPs should have one subfolder per product. Avoid unrelated files. The browser can report empty folders only when the input provides them.
4. Every import accepts up to 500 product folders. Each accepts 1–10 JPG, PNG or WebP images, up to 8 MiB per file, 40 megapixels per image and 31 MiB combined. A digital listing also requires one PDF in the same folder. PDFs are stored in MongoDB, even with Cloudinary enabled for photos. ZIP limits are 512 MiB compressed and expanded, with up to 5,000 file entries. Use folders or split archives for larger batches.
5. Keep the tab open during file transfer. To resume after interruption, select the same batch and same folder paths. Already saved products are skipped. Fix missing or invalid images and select the folders again. To replace saved photos, remove the editable draft and upload again. Image checks cover resolution, contrast and repeated normalized pixels, with no guarantee of perceptual matching.
6. With GEMINI_API_KEY configured, the worker sends resized photos and product fields to Gemini. Check rights and seller consent before enabling AI. Without a key, manual editing works. Review all AI copy and suggestions. Common unsupported specifications are screened, but the checks cannot establish truth. Confirm colors, materials, sizes and availability with the seller. Attributes are included through the description template using {attributes}. Native category-specific Etsy properties are not automatically written.
7. Edit cells directly, search, sort or select rows. Enter and arrow keys move vertically. Ctrl with left or right moves across columns. Export selected editable rows, edit the CSV and import it back with IDs and revisions unchanged. CSV updates existing products. Changes invalidate approval. Open the thumbnail to inspect all images, choose a cover, correct fields, review warnings and inspect history. The completeness score is a checklist, not an Etsy ranking prediction.
8. Select Ready products, approve after review, then select Approved products and confirm publishing separately. ETSY_LIVE=false simulates the final step locally. The live queue records the destination and Etsy listing ID, and rechecks the owner before writing. Two custom variation axes are supported with common price and stock per combination. For physical products, personalization supports one required text question. Digital publishing supports one instant-download PDF, without variations. Check Etsy policies and fees before enabling paid actions.

### Background work and recovery

Use a long-running Node service such as Render. Next instrumentation starts three AI consumers and one publishing consumer per running Node process. No new credentials are required. Sleeping services and serverless functions cannot process jobs continuously. Use one always-on replica for predictable concurrency. Monitor provider quotas, storage and memory before scaling. Processing time depends on photo sizes, seller bandwidth and provider limits.

MongoDB persists batch rows, pending jobs, attempts, history, templates and revision checks. Expired AI and preflight leases can resume. Transient AI and preflight failures have bounded retries. Etsy writes are paced and HTTP 429 responses use Retry-After. An uncertain write is locked for manual reconciliation in Etsy Shop Manager. Never create a second copy to work around that lock. Confirmed queued jobs can continue after closing the tab.

### Bulk checks

Run npm test. Use a clean disposable local MongoDB database with a folio_test_ prefix, a fresh APP_KEY and loopback APP_ORIGIN for integration tests. Disable external credentials and live mode. Build and start the server in the same environment. Run node tests/multi.integration.mjs and node tests/bulk.browser.mjs with CHROME pointing to a local Chromium executable. Run node tests/bulk.worker.mjs against a separate disposable loopback database. It mocks both providers and checks rate limiting, approval, ID recording and ambiguous writes. These tests do not verify real seller credentials or paid listings.

## Install

After pulling updates, stop the development server and run npm ci from the folder containing package-lock.json, then npm run dev. In Windows PowerShell you can use npm.cmd ci and npm.cmd run dev. Bulk imports require fflate for ZIP files and papaparse for CSV files. Both are runtime dependencies included in the lockfile.

Use Node.js 24 and a dedicated MongoDB database. Copy .env.example to .env.local in the project root. Never commit that file or paste credentials into product data.

    npm ci
    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Save that output privately as APP_KEY. Keep the same key on every instance and back it up securely. Losing it prevents decryption of authenticator secrets and Etsy tokens. Enter MONGODB_URI with the database name, for example mongodb://127.0.0.1:27017/folio for local development. Set APP_ORIGIN to the exact origin, without a trailing slash. For local testing use http://127.0.0.1:3000.

    npm run build
    npm start

## Deploy on Render

Create a Blueprint from this repository using render.yaml. Supply MONGODB_URI and APP_KEY (64 random hex characters). Keep these values in Render Environment. Reuse the current APP_KEY on upgrades. The Blueprint listens on 0.0.0.0 and Render's PORT. Use the same start command for a manually created web service. APP_ORIGIN defaults to RENDER_EXTERNAL_URL on Render. Override it for a custom HTTPS domain and use only that domain.

The health endpoint /api/health is a process check. The app checks /api/startup separately for missing settings, host and database connectivity. Missing settings show Setup required. A database outage leaves access closed with a retry button. No demo session is created.

Signup is open to anyone who can access the studio. Restrict network access for a private installation. Email is an unverified sign-in identifier. Never use it to authorize shop access, establish identity or approve recovery. Monitor storage and API quotas and apply edge rate limits. Add ETSY_KEY and ETSY_SECRET to enable shop connections. Add GEMINI_API_KEY for generated copy. Publishing starts off.

## Seller onboarding

1. Choose Create account and enter your email and a 12–128 character password. No mail service is needed.
2. Scan the QR code with an authenticator app or enter the setup secret manually. Save the separate recovery key in a password manager. Enter the six-digit TOTP within five minutes to create the account. Future logins require your password and a fresh app code. Sessions last eight hours.
3. Choose Connect Etsy, authorize on Etsy and verify the shop before saving defaults. Each seller connects their own shop.
4. Forgot password requires your recovery key and existing authenticator. Save the replacement key before confirming. Successful reset revokes earlier sessions and the old key. Accounts created before recovery keys were introduced, or sellers who lose a key or phone, need independent identity verification by the operator.

## Optional operator tools

Normal registration requires no CLI. The operator can issue a private 24-hour setup invitation, disable access, or recover a lost authenticator. Verify identity independently before recovery. Reset clears existing credentials and can restore disabled users. Protect invitation URLs like credentials.

    npm run seller -- invite seller@example.com
    npm run seller -- disable seller@example.com
    npm run seller -- reset seller@example.com

## Single listings · try a sample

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

### Private shop connection

The wizard is for the owner of a registered shop on a trusted HTTPS installation. Restrict access to your deployment. Never enter shop credentials into a studio operated by someone you do not trust. Keep request bodies, authorization headers and callback query strings out of logging and monitoring systems. The OAuth client ID is public. Never paste the shared secret in that field.

Folio uses APP_KEY to encrypt pending credentials and the PKCE verifier for a single ten-minute OAuth attempt. Abandoned records expire via MongoDB TTL. After shop verification, the encrypted account contains the app credentials and OAuth tokens. Existing sessions verify the linked shop and refresh expiring access tokens on use. Revoked access requires reconnecting. Disconnect deletes the current account record and pending attempts. It does not remove server environment variables or revoke the grant at Etsy.

For a multi-seller rollout, obtain [Etsy Commercial Access](https://developers.etsy.com/documentation/) before connecting other sellers. Register your app at https://www.etsy.com/developers . Review https://developers.etsy.com/documentation/essentials/authentication/ and https://developers.etsy.com/documentation/tutorials/listings/ .

1. Keep ETSY_LIVE=false during setup. Leave ETSY_KEY and ETSY_SECRET blank to use the signed-in setup wizard. Existing server credentials still work as a fallback. Gemini settings are optional. Remove legacy shop and profile variables from your private environment. They are no longer used.
2. Set APP_ORIGIN without a trailing slash. Register the exact APP_ORIGIN followed by /api/callback in Etsy. For HTTPS use a trusted local TLS reverse proxy to 127.0.0.1:3000 that preserves Host and Origin. For example use Caddy with a locally trusted certificate and the following Caddyfile, APP_ORIGIN=https://localhost and callback https://localhost/api/callback. Keep access private.

       https://localhost {
           bind 127.0.0.1
           tls internal
           reverse_proxy 127.0.0.1:3000
       }

3. Restart, open the configured origin, then sign in with the studio credentials and click Connect Etsy. Copy the HTTPS callback into the Etsy app once. Enter its keystring and shared secret in their separate fields and select Continue to Etsy. Sign in on Etsy and allow access. Existing users should reconnect once for shop permissions. The app uses OAuth PKCE and listings_r / listings_w / transactions_r / shops_r. Confirm the automatically detected owner, shop and currency. Select shipping, processing, a return policy where required, and an optional default jewellery category. Click Save as default. Choices are saved in the seller workspace. Manage account → Refresh reloads Etsy options. If a profile is missing, create it in Etsy Shop Manager. Saving changes resets approval for affected editable drafts in this currency and preserves explicit categories. Published listings are untouched. Use new credentials to rotate a secret for the same shop. Disconnect before switching shops.
4. When ready for paid listings, set ETSY_LIVE=true and restart. Import a new product with demo false. Review the shop, currency, shipping, processing, facts, category and price before approval and again before confirming. A live confirmation creates an Etsy draft, uploads the images, then requests activation. Standard Etsy listing fees apply. Check https://www.etsy.com/legal/fees/ for current charges.
5. If Check Etsy or Publishing persists after interruption, inspect Etsy Shop Manager, including drafts, before doing anything else. The app deliberately locks uncertain records. Finish or reconcile the draft directly on Etsy. Never blindly retry or delete the database to bypass this lock.

## Scope and data protection

Use HTTPS for production. Run the Node server behind a trusted reverse proxy that preserves Host and Origin, enforces request size and rate limits and redacts cookies, authorization data and OAuth query strings from logs. Keep database access limited to the application network and use TLS, least-privilege credentials and protected backups. Use a dedicated database for each environment. Never expose the development server.

The server uses Mongoose's MongoDB connection and native collection operations. Passwords use salted scrypt. Authenticator secrets and Etsy credentials use AES-256-GCM with per-account context. Session cookies are HTTP-only, SameSite=Lax and Secure on HTTPS. Sessions, challenges, OAuth state and rate limits expire. Activity events expire after 90 days. Failed confirmations can leave a locked record pending manual Etsy review.

Photos use private MongoDB documents by default. For authenticated Cloudinary storage provide all three CLOUDINARY variables together and keep them configured for existing uploads. The server checks ownership before delivering a photo. Storage operations span services, so reconcile orphaned assets after interrupted uploads or deletes.

SQLite files are left untouched and are never assigned to new sellers. Back up any existing workspace before upgrading. Reconnect Etsy and import your source folders into the correct account. Check previously published products in Shop Manager to avoid relisting them. Browser-local templates from older releases are not imported.

The preview approximates the buyer layout. Etsy controls final rendering, category rules, availability and charges. The single listing editor supports physical products only. The bulk editor also supports one PDF. Neither editor manages custom production partners or ongoing inventory synchronization. The app uses is_supply=false. Check eligibility and additional seller disclosures before publishing. Do not use the live flow if your product needs fields the editor cannot supply.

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
