# Sri Shivani Silks · ஸ்ரீ சிவானி சில்க்ஸ்

Next.js App Router, TypeScript, Tailwind, Lucide, Supabase and Razorpay. This is a development build with a working local catalogue. Treat service integrations as unverified until you run the staging checks below.

## Open in VS Code

Extract the archive, open the silks folder containing package.json and use Node 24 with npm in Terminal → New Terminal.

    npm ci
    npm run dev

Visit http://localhost:3000. With no environment file, seven demonstration styles load locally. Guest favourites and bag use browser storage. Account, newsletter, payments and admin operations require configuration. The supplied images are generated examples. Replace them with photos of your actual stock. No brand asset was supplied.

## Supabase

1. Use a fresh staging project at https://supabase.com/dashboard. Run supabase/001.sql once in SQL Editor as the project owner. It includes the seed rows. Do not rerun the seed or apply this initial migration over an existing store. Verify that Storage shows the public silks bucket with a 5 MB object limit, restricted to JPEG, PNG and WebP. Only admins can insert. Never put private documents in this bucket.
2. Make a copy of .env.example called .env.local in the project root. In Windows PowerShell use Copy-Item .env.example .env.local. Never share this file.
3. From the project Connect dialog copy Project URL into NEXT_PUBLIC_SUPABASE_URL. Under Project Settings → API Keys put the publishable key in NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. For SUPABASE_SERVICE_ROLE_KEY use the server-only service_role key under Legacy API Keys or the equivalent server secret key. Never prefix it with NEXT_PUBLIC_. See https://supabase.com/docs/guides/getting-started/api-keys.
4. Enable email/password and email confirmation under Authentication. In URL Configuration set Site URL to the current store origin, and add http://localhost:3000/ and the exact staging HTTPS root URL to allowed redirects. NEXT_PUBLIC_SITE_URL must be the store origin without a trailing slash. Configure a production SMTP provider before opening registration.
5. Restart Next.js. Register via the person icon, confirm by email and sign in. Verify the email and copy the correct user's UUID from Authentication → Users. Only the database owner should run this grant in SQL Editor.

       insert into public.user_roles(id,role) values ('REPLACE-WITH-VERIFIED-UUID','admin');

6. Visit /admin. Verify with a separate normal account that the dashboard and other users' orders are inaccessible. Admin UI visibility is checked in the browser. Actual access is enforced by database policies and server-side role checks. Review policies against https://supabase.com/docs/guides/database/postgres/row-level-security.

## Manage the store

- Add a category with no parent, then a subcategory with its parent's exact name. Category names are unique. Add a product with a lowercase hyphenated slug and exact category. Use a JSON array for tags, e.g. ["New Arrivals","Festival"]. Add product_images using its numeric product_id and choose one or more files. Add product_variants with a unique SKU, size and whole-rupee price and MRP. Finally add inventory for each SKU. A product needs an image and a variant to appear. Disable active to retire ordered items.
- Store settings data is a JSON editor. Preserve its structure. Edit announcement, contact, whatsapp (country code and digits only), returns and sections. Uploading a logo replaces the text mark. Set each banner filter to a searchable tag. Collections map a display name to an existing tag. Add that display name to sections to show it. Approved reviews appear publicly.
- Shipping uses whole rupees. Default fee ₹99, free from ₹2,000 before coupon, COD off. Replace sample terms and configure serviceable PIN codes as a JSON string array. An empty list permits any syntactically valid Indian PIN. This is a local allowlist. Coupon names should be uppercase, expires should be an ISO UTC timestamp. Newsletter signups are stored only.
- Orders show newest first. Ship confirmed orders with a tracking number and then mark delivered. COD revenue assumes collection at delivery. Handle return decisions under return_requests. Full online refunds are separately initiated under orders. Confirm gateway settlement before dispatch. Reports count saved profiles and use UTC dates.

## Razorpay staging

Use https://dashboard.razorpay.com in Test Mode. Under Account & Settings → API Keys generate a test pair. Set both RAZORPAY_KEY_ID and NEXT_PUBLIC_RAZORPAY_KEY_ID to the same rzp_test_ ID. Only RAZORPAY_KEY_SECRET receives the private key secret. Enable automatic capture. Payment options depend on account eligibility.

Set up a webhook for https://YOUR-STAGING-HOST/api under Webhooks. Choose a new random secret and put the same value in RAZORPAY_WEBHOOK_SECRET. Subscribe to payment.captured, payment.failed and refund.processed. The endpoint must be reachable from Razorpay. Use an authorized HTTPS tunnel for local testing or a staging deployment. See https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ and https://razorpay.com/docs/webhooks/validate-test/.

Totals and inventory are calculated inside PostgreSQL. The server verifies callback signatures and fetches the captured payment, or processes a signed capture webhook. Failed and dismissed checkouts stay pending for retry from Account. Review pending orders daily. Reservations have no automatic expiry. Confirm there is no payment in flight before cancelling. If gateway creation times out, reconcile the receipt UUID in Razorpay before cancelling or retrying. Investigate late captures, refunding states and failed webhook deliveries manually. Never retry an uncertain refund blindly. Returned delivered items require manual stock adjustment.

## Verification and deployment

    npm run lint
    npm test
    npm run build
    npx tsc --noEmit
    npm start

In a second terminal with CHROME set to your Chromium executable, run node smoke.mjs against the unconfigured preview at 127.0.0.1:3000. The browser test uses a local headless test process. The database suite runs PGlite with substitute auth and storage schemas. It cannot prove hosted permissions or gateway behavior.

Before live use, verify email signup, confirmation, reset, two-user isolation, cart persistence, admin uploads and moderation, stock contention, wrong PIN, expired coupon, COD, UPI and card test payments, failure, dismissal and retry, duplicate webhook, refund, tracking and returns. Review security, tax, shipping, privacy and store policies. Replace sample copy, pricing and images. Complete Tamil translations for account, checkout, filters, admin and catalogue content. Plan server pagination beyond the Supabase row limit. Add stale order reconciliation, monitoring, rate-limit row cleanup and backup procedures. Check the configured IP forwarding header on your host. The current API uses a per-minute request counter. No courier, outbound marketing, invoicing or automatic return processing is included.

After authorization, create an empty private repository in GitHub. From the extracted folder run these commands after checking that .env.local is ignored.

    git init
    git add .
    git status
    git commit -m "Initial store"
    git branch -M main
    git remote add origin YOUR_PRIVATE_GITHUB_REPO_URL
    git push -u origin main

Import the repo in Vercel as Next.js. Set every variable above for the intended environment under Project Settings → Environment Variables. Keep staging and production databases, secrets and webhooks separate. Deploy and run the staging checks. Under Settings → Domains add your domain, apply the DNS records Vercel displays at your registrar, verify HTTPS and update site URL, redirects and webhook URL. Redeploy after environment changes. See https://vercel.com/docs/domains/working-with-domains/add-a-domain.

Only after successful tests, merchant activation and approval, generate live keys, swap both IDs and the secret, create a separate live webhook and secret, and set the additional server variable ALLOW_LIVE=yes in production only. Redeploy. Verify one authorized low-value transaction, settlement and refund. Keep checkout closed to customers until reconciliation succeeds.
#   s r i  
 