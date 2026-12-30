# Putting the site online

This takes about an hour, once. Sign in to Supabase, Vercel and Resend with the **troop committee Gmail**, so the troop owns them. The code stays on GitHub.

Everything here is free for a troop our size: Supabase Free, Vercel Hobby and Resend Free.

Order matters. Do the steps top to bottom.

---

## 1. Supabase (database and sign-in)

1. Go to [supabase.com](https://supabase.com) and sign in with the troop Gmail.
2. Create a new project:
   - **Name:** `troop61-trips`
   - **Region:** East US
   - **Database password:** generate one and save it in the troop's password manager.
3. Load the database. Use either way:
   - **With the command line:**
     ```bash
     npx supabase login
     npx supabase link --project-ref YOUR-PROJECT-REF
     npx supabase db push
     ```
   - **By hand:** open **SQL Editor**. Paste and run each file in `supabase/migrations`, oldest first.
4. **Authentication → Sign In / Providers → Email:**
   - Turn on **Confirm email**.
   - Set **Minimum password length** to `10` and **Password requirements** to *letters and digits*.
   - Set **Email OTP expiration** to `86400` seconds (24 hours), so reset links work for a day.
5. **Authentication → URL Configuration:**
   - **Site URL:** `https://app.troop61stonypointny.com`
   - **Redirect URLs:** add `https://app.troop61stonypointny.com/**` and `https://trips.troop61stonypointny.com/**` (email links sent before the move)
6. **Authentication → Emails → Templates.** Paste these from `supabase/templates/`:
   - **Confirm signup:** subject `Confirm your Troop 61 leader account`, body from `confirmation.html`.
   - **Reset password:** subject `Choose a new Troop 61 password`, body from `recovery.html`.
7. **Project Settings → API:** copy the **Project URL**, the **anon** key and the **service_role** key for step 3.

> Keep the service_role key secret. It can read and change everything.

## 2. Resend (email)

Supabase's built-in email sends only a few messages an hour. Resend sends the real ones.

1. Sign up at [resend.com](https://resend.com) with the troop Gmail.
2. **Domains → Add domain:** `troop61stonypointny.com`. Resend lists a few DNS records (MX, TXT, DKIM).
3. Add those records at Squarespace (see step 4, "Add records"). Back in Resend, click **Verify**.
4. **API Keys → Create:** name it `troop61-site` and copy it.
5. In Supabase, go to **Authentication → Emails → SMTP Settings** and turn on **custom SMTP**:
   - **Host:** `smtp.resend.com` · **Port:** `465`
   - **Username:** `resend` · **Password:** the Resend API key
   - **Sender email:** `noreply@troop61stonypointny.com` · **Sender name:** `Troop 61`

## 3. Vercel (the website)

1. Sign up at [vercel.com](https://vercel.com) with the troop Gmail. Choose the **Hobby** plan.
2. **Add New → Project → Import Git Repository.** Connect GitHub and pick `troop61-events-tracker`.
   - The repo is on the project lead's personal GitHub. They approve Vercel's access to that one repo.
3. Before the first deploy, add these under **Environment Variables**. The values come from steps 1 and 2; `.env.example` lists them all.

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |
   | `NEXT_PUBLIC_SITE_URL` | `https://app.troop61stonypointny.com` |
   | `CRON_SECRET` | a long random string (for example, from a password generator) |
   | `RESEND_API_KEY` | Resend API key |
   | `BACKUP_EMAIL_TO` | the troop committee Gmail |
   | `EMAIL_FROM` | `Troop 61 <noreply@troop61stonypointny.com>` |

4. Click **Deploy**. Every push to the main branch redeploys the site.
5. The daily job (in `vercel.json`) starts by itself. It runs around 5–6 AM Eastern and does three things:
   - keeps the free Supabase project from pausing;
   - archives finished trips;
   - emails a backup every Sunday, and on any other day that something changed.

## 4. Squarespace Domains (the address)

The site lives at `app.troop61stonypointny.com`, so the main address stays free for a troop website.

It used to live at `trips.troop61stonypointny.com`. Keep that domain on the Vercel project and its `trips` CNAME at Squarespace: the old address forwards every page to app. (`next.config.ts`), and calendar feeds that phones already subscribe to keep answering there. Links in the old short form (`/e/`, `/f/`, `/c/`) forward to `/trip/`, `/fee/` and `/camp/`.

After the move, leaders sign in once more on the new address (sign-ins are kept per address). A home-screen icon added from the old address opens through the forward, in a browser view: delete it and add it again from `app.troop61stonypointny.com/leader`.

1. In Vercel, open the project, then **Settings → Domains**. Add `app.troop61stonypointny.com`. Vercel shows the record it needs: a **CNAME** for `app` pointing to a `…vercel-dns…` name.
   - Until the troop has a main website, you can also add `troop61stonypointny.com` and `www.troop61stonypointny.com` and set both to **redirect** to `app.troop61stonypointny.com`. They need the A and CNAME records Vercel shows. Remove those when a main website takes over.
2. Sign in at [account.squarespace.com/domains](https://account.squarespace.com/domains). Open `troop61stonypointny.com`, then **DNS → DNS Settings**.
3. Remove any Squarespace default records that conflict with what you add (for example, an existing `app` record).
4. **Add records:** enter exactly what Vercel shows. Then add the Resend records from step 2.
5. Wait. DNS can take a few minutes to a few hours. Vercel turns on HTTPS by itself once it sees the records.

## 5. First sign-in (do this right away)

**The first account registered becomes the admin.** Register before sharing the site with anyone.

1. Open `https://app.troop61stonypointny.com/register` and register yourself. Confirm the email.
2. **Settings:** enter the troop Venmo username and Zelle email or phone.
3. **Scouts:** tap **Paste a list** and paste the roster (First, Last, Patrol).
4. **Settings → Family calendar link:** copy it and share it once in Scoutbook.
5. Tell the other leaders to register at `/register`. Approve each one in **Settings → Admin → People** after checking their member ID.
6. Make a second admin, so there's a backup if you're away.
7. In **Admin → Backups**, tap **Send a backup now** and check that the email arrives at the troop Gmail.

## 6. Before the first real trip

- Do a test trip with a free event. Sign up from your phone as a "parent".
- On a paid test trip, tap **Venmo** on an iPhone and an Android phone. Check that the Venmo app opens with the troop account, the amount and the note filled in. The link format hasn't been tested on real phones yet.
- On each leader's phone, open the site and **Add to Home Screen**. It then opens like an app.

## Security settings

- **Supabase → Authentication:**
  - email links expire after 1 hour (`mailer_otp_exp` 3600);
  - "Require reauthentication to change password" is on;
  - leaked-password protection is on where the plan allows it.
- **GitHub → Settings → Code security:** Dependabot alerts and Dependabot security updates are on, so new CVEs in packages are flagged.
- **The main page (`landing/`)** allows its one inline script by hash in `landing/vercel.json`. If you change that script, recompute the hash and update the `script-src` value, or the upcoming-trips list stops loading. To recompute it:
  - `python3 -c "import re,hashlib,base64;h=open('landing/index.html').read();print(base64.b64encode(hashlib.sha256(re.search(r'<script>(.*?)</script>',h,re.S).group(1).encode()).digest()).decode())"`
- **Five wrong passwords** for one email from one internet address block that email there for 15 minutes (other places still work), and one address gets at most 30 tries in 15 minutes. A password reset signs the leader in and clears the block.

## Official emblem

Download the official Scouting America emblem from the Brand Center (a registered leader can sign in there). Save it as `public/brand/emblem.svg`, then set `HAS_OFFICIAL_EMBLEM = true` in `src/lib/brand.ts`. Don't redraw or recolor it.

## If something goes wrong

- **Can't sign in:** use **Forgot your password?**, or ask an admin for a reset link (**Admin → People → Manage**).
- **Site says it can't reach the database:** the Supabase project may have paused. Open Supabase and click **Restore**. The daily job should prevent this; check **Admin → Backups** to see whether it's running.
- **Weekly backup failed:** admins get an email. Check the Resend API key and `BACKUP_EMAIL_TO` in Vercel.
- **Restore from a backup:** each backup email has a `.json` file with every table, and a `.csv` file for spreadsheets. To put the site back the way it was on that day:
  1. Save the `.json` file from the email.
  2. Run `node scripts/restore-backup.mjs troop61-backup-YYYY-MM-DD.json > restore.sql`.
  3. Open Supabase → **SQL Editor**, paste in `restore.sql`, and click **Run**. Or ask Claude to run it.
  4. It runs as one step. If the file is damaged or incomplete, it stops with a message and nothing changes. At the end it shows how many rows each table has.

  This replaces everything changed since that backup, so use the newest good one. Leader logins aren't in the backup, so restore into the same Supabase project; a leader whose login was removed after the backup stays removed. Restoring into a new project needs a developer.

  Supabase's own backups (daily, kept 7 days) come with the Pro plan, $25 a month. The email backups work on the free plan.
