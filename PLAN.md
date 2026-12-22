# Troop 61 Trip Tracker — Project Plan

A simple, phone-friendly website for Troop 61 (Stony Point, NY) that tracks
troop trips and events: who is going, who has paid, and the trip details.

**Web address:** `trips.troop61stonypointny.com` (see §8)

---

## 1. Goals

1. **Adult leaders** create events with all the details, including the cost per scout. Some events are free.
2. **Parents** get a link to the event (sent from Scoutbook), sign up their scout, and say they paid and how. They don't need an account or login.
3. **Scouts** can sign themselves up at a troop meeting using the same link, for example from a QR code.
4. **Only leaders** can confirm that a payment arrived.
5. **Easy enough for anyone.** Big buttons, few screens, no app store, and no passwords to remember.
6. **Works on any phone** (iPhone or Android) and on computers.

### Assumptions (from your answers)
| Topic | Decision |
|---|---|
| Troop size | About 35 scouts, so free hosting tiers are more than enough |
| Who goes on trips | Scouts sign up through the event link and pay. Adults sign up in the leader section, choosing which parts of the trip they can attend. Adults don't pay through the site. |
| Cost | Set per event as a single price per scout. It can be **$0**, and free events skip the payment step. |
| Payment accounts | One troop Venmo and one troop Zelle account, entered once in Settings |
| Logins | **Leaders only.** Parents and scouts use the event link. |
| How links are shared | A leader copies the event link into a Scoutbook message or event |
| Domain | troop61stonypointny.com. Nothing is hosted there yet. It is registered through Google, now Squarespace Domains. |
| Account owner | GitHub: the project lead's personal account for now, transferred if they leave. Supabase and Vercel: the troop committee Gmail. |
| Leaders | About 10 leader logins |
| Parent contact on sign-up | Optional |
| Withdrawals and refunds | Handled outside the site by a leader, who removes the sign-up |

### Out of scope for version 1
- Taking payments inside the site. Venmo and Zelle have no public way for a small group to check payments automatically, so a leader confirms each one by hand. The site makes that quick.
- Permission slips, medical forms, carpools, and gear checklists. These are possible later additions (see Phase 3).

---

## 2. Who can do what

| Action | Leader (logged in) | Parent or scout (with event link) |
|---|:-:|:-:|
| See event details | ✅ | ✅ |
| Create, edit, close, or cancel an event | ✅ | — |
| Sign up a scout | ✅ | ✅ |
| Report "I paid", with the method | ✅ | ✅ |
| **Confirm a payment / mark it not received** | ✅ | — |
| See the full roster and payment status | ✅ | — (sees only a head count, e.g. "18 scouts going") |
| Remove a sign-up | ✅ | — (asks a leader) |
| Manage the scout list | ✅ | — |
| **Admin area:** approve accounts, reset passwords, delete archived trips | Admins only | — |
| **Record a scout's payment and method** (cash, check, Venmo, Zelle) | ✅ | — |
| **Sign up as an adult, choosing which parts of the trip** | ✅ | — |
| **Print the roster** (or save it as a PDF) | ✅ | — |
| Export to a spreadsheet | ✅ | — |

### Keeping it safe without parent logins
- **Event links are hard to guess.** For example: `trips.troop61stonypointny.com/e/k7Qm2xPa`. Only people who received the link from Scoutbook can open it. There is no public list of events.
- **No scout names are shown on the public page.** It shows only a head count, so the link reveals nothing about who is going.
- **The worst a stranger could do** with the link is add a fake sign-up or mark a payment as "reported." Leaders see every change, can remove anything, and are the only ones who can mark a payment **confirmed**. The site can also limit how fast one device can submit.
- Leaders can **turn sign-ups off** for an event, either at the deadline or by hand.
- **Links stop working once an event is over.** The day after an event ends, it is **archived** automatically and its link shows only "This event has ended," with no trip details or names. See §4a.

---

## 3. Screens (mobile-first)

### Public: the event page (what parents and scouts see)
1. **Event details.** Title, dates, location, meeting place and time, cost per scout (or "Free"), sign-up deadline, what to bring, and the leader to contact.
2. **Sign up.** The form has three fields:
   - **Scout's name.** Chosen from the troop's scout list (type to search), so names stay consistent. A "My scout isn't listed" option lets them type a name, which a leader then reviews.
   - **Parent name and phone or email.** Optional, so leaders can reach someone. A meeting sign-up can skip it.
   - **Sign up** button.
3. **Pay (paid events only).** This appears right after sign-up:
   - **Pay with Venmo.** Opens the Venmo app with the troop account, the amount, and a note such as "Fall Campout – Alex R." already filled in.
   - **Pay with Zelle.** The troop's Zelle email or phone number with a **Copy** button, the amount, and the note to use.
   - **"I've paid"** with a choice of Venmo / Zelle / Cash or Check.
   - The status then shows **"Payment reported — a leader will confirm."**
4. **Report a payment later.** A link on the event page ("Already signed up? Report your payment"). The parent picks their scout from the scouts signed up for that event, then picks the method.

### For scouts at a meeting
5. **QR code.** Every event has a **Show QR code** button for leaders. They can put it on the projector or hold up a phone, and scouts scan it and use the same sign-up form. Leaders can also sign scouts up directly from the roster: tap **+ Add scout**, then tap a name.

### For leaders (login required)
6. **Events list.** **Upcoming** and **Past** tabs. Each card shows how many are going and how many payments still need confirming. Past events are archived, and their cards are grayed out and flag anything still unpaid.
7. **Create/Edit event.** One form: title, dates, location, meeting place and time, **cost per scout ($0 = free)**, deadline, maximum number of scouts (optional), what to bring, leader in charge. A **Copy** button makes a new event from an old one.
   - After saving, a **Copy link for Scoutbook** button copies the event link, ready to paste into a Scoutbook message.
8. **Roster.** It has two tabs, **Scouts** and **Adults**.
   - **Scouts:** every scout signed up, with a payment badge (Unpaid / Reported (Venmo) / Paid ✓). Filters show "Unpaid" or "Needs confirming", and totals show Expected, Reported, and Confirmed.
   - **Record a payment:** a leader taps any scout and chooses **Venmo / Zelle / Cash / Check**, with an optional note such as a check number, then taps **Mark as paid**. It counts as confirmed straight away, because a leader entered it. A leader can also set it back to unpaid, and every change offers **Undo**.
   - **Adults:** each adult going and which parts of the trip they will be there for, plus a **coverage strip** that shows how many adults are present in each part. Any part with fewer than 2 adults is flagged amber, following the two-deep leadership rule.
   - **Print roster:** a print-ready page with the event details, a scout table (number, name, patrol, payment, parent contact, and a "Here" checkbox for head counts) and an adult table (who is there for each part). It uses the phone's own print screen, which can also save a PDF to share or email.
9. **Adult sign-up ("I'm going").** A leader opens an event and taps **I'm going**. A sheet lists the **parts of the trip**, which the site generates from the event's dates (for a Friday–Sunday trip: Friday night · Saturday day · Saturday night · Sunday morning). They tap **All weekend** or pick individual parts, and can change it later or tap "I can't make it."
   - The leader can rename or adjust the parts when creating the event (for example, "Saturday day" becomes "Saturday until 4 PM"). A one-day event has a single part, so it's just "I'm going."
10. **Confirm payments.** A list of payments parents have reported. The leader checks the troop Venmo or Zelle app, then taps **Confirm ✓** or **Not received**.
11. **Scouts.** Add, edit, or deactivate scouts (about 35). The site can import them from a Scoutbook roster export (CSV).
12. **Settings.** Troop Venmo username, Zelle email or phone, adding or removing leaders, the **family calendar link**, and **Help**.
13. **Treasurer view** (Payments → Treasurer).
    - **Collected** and **Still owed** for the scouting year (Sep–Aug).
    - **Totals by payment method** (Venmo · Zelle · Cash · Check), with bars, for matching against the Venmo, Zelle, and bank statements.
    - **Per-event totals:** collected versus expected, and how many are unconfirmed or unpaid.
    - **Download spreadsheet:** every payment in the year (date, event, scout, amount, method, note, who confirmed it), ready for Excel or Google Sheets. A spreadsheet can also be downloaded for a single event.
14. **Family calendar.**
    - **Add this trip:** every event page has a button that downloads a calendar entry with the dates, location, and meeting time.
    - **All troop events:** a subscription link that adds every troop event to the family's phone calendar (iPhone, Google, or Outlook) and keeps it up to date, including date changes and cancellations.
    - **What the calendar holds:** only event names, dates, places, and the event link. No scout names or payment information.
    - **Who gets the link:** the subscription link is secret, like the event links, and leaders share it once through Scoutbook. A leader can create a new link if the old one spreads too far.
15. **Help ("How do I…?").** It opens from the **?** button in the leader app header and from Settings.
    - A short tour video, about 5 minutes long.
    - Tap-to-expand answers with numbered steps: create an event, share the link in Scoutbook, confirm a payment, record cash or a check, sign up as an adult, print the roster, archive or reopen an event, and reset a password.
    - The answers are written in plain words with screenshots, and "Still stuck? Message an admin" at the bottom.

---

## 4. How payments flow

```
Scout signed up (paid event)          Free event → no payment step
        │
        ▼
   [ UNPAID ] ──parent taps "I've paid" + method──▶ [ REPORTED ]
                                                     │
                     leader checks Venmo/Zelle app   │
                   ┌─────────────────────────────────┤
                   ▼                                 ▼
            [ CONFIRMED ✓ ]                  [ NOT RECEIVED ] → back to UNPAID
```

- A **leader can also record a payment directly** for any scout, for example cash or a check handed over at a meeting, or a Venmo the parent never reported. This goes straight from UNPAID to CONFIRMED ✓, with the method and the leader's name.
- The site records **when** a payment was reported, the **method**, an optional note, and **which leader** confirmed it and when.
- If a leader changes an event's price later, the roster shows anyone whose payment no longer matches.

---

## 4a. Event lifecycle and archiving

```
 DRAFT ──publish──▶ OPEN ──deadline──▶ SIGN-UPS CLOSED ──day after end date──▶ ARCHIVED
   (link off)      (sign up & pay)     (link shows details,                   (link shows
                                        "sign-ups closed",                     "This event
                                        payments still reportable)             has ended")
```

- **Archiving is automatic.** At 12:01 AM the day after the event's end date, the event moves to **Past**. Leaders do nothing.
- **What the link does after archiving:** it shows a simple "This event has ended" page with the troop name, no trip details, no head count, and no forms. It suggests messaging the leaders through Scoutbook. Anyone holding an old link learns nothing about who went.
- **What leaders can still do:** view the roster, print it, export it, and **record late payments**, so families who pay after the trip can still be marked paid. Archived events are read-only otherwise.
- **Manual controls:** **Archive this event now**, for example when a trip is cancelled or ends early, and **Reopen event**, which turns the link back on if it was archived by mistake. Both offer Undo.
- **Cancelled events** are archived right away, and their link says the event was cancelled.
- **Suggested privacy clean-up (Phase 2):** 12 months after an event, parent phone numbers and emails typed on its sign-ups are erased automatically. Names, attendance, and payment records stay for the troop's books.

---

## 5. Accounts, passwords, and roles

### Registering and signing in
- **Only registered adult leaders use the site, and only they can go on trips.** Parents who aren't registered leaders can't chaperone, so there is no separate parent or volunteer account.
- **Leaders register themselves** at the leader sign-in page with their name, email, optional phone, **Scouting America member ID**, and **a password they choose**.
- **Password rules:** at least 10 characters, with letters plus a number or symbol. A live strength bar and checklist show as they type, and there's a Show/Hide toggle. Passwords are stored only as secure hashes by Supabase Auth. Nobody, including admins, can ever see one.
- **New accounts wait for an admin to approve them.** The admin checks in Scoutbook that the person is a registered Troop 61 leader. This also stops strangers who find the sign-in page. The person gets an email once approved.
- They **stay signed in** on their phone for 30 days. After 5 wrong passwords in a row, sign-in pauses for 15 minutes.
- **Forgot password?** The person enters their email and gets a one-time reset link that expires in 24 hours. Admins can also send one (below).

### Roles
| Role | Can do |
|---|---|
| **Leader** | Everything in §2: events, payments, scouts, printing, and adult sign-up |
| **Admin** | Everything a leader can do, plus the **Admin area** (§5a). We suggest 2 admins, so there's a backup. |

### Add to Home Screen
The site will be a "Progressive Web App." On iPhone (Safari → Share → Add to Home Screen) or Android (Chrome → Install app), it then gets an icon and opens like a normal app. No app store is involved, and updates happen automatically.

## 5a. Admin area (password protected)

- **How it's protected:** only accounts with the Admin role see it. Opening it asks the admin to **enter their password again**, even when already signed in, and it **locks itself after 15 minutes** without use. A **Lock** button locks it right away.
- **People**
  - **Approve or decline** new accounts, and change someone's role between Leader and Admin.
  - **Reset someone's password:** creates a **new one-time link** for that adult. Their old password stops working at once. The link expires in 24 hours. The admin either taps **Email it to them** or **Copy link** to send by text. The person opens it and chooses a new password. The admin never sees or sets the password itself.
  - **Turn off an account**, for example when a leader leaves the troop. Their history stays in the records.
- **Old trips** (archived trips)
  - **Delete one trip:** tick it in the list.
  - **Delete by date range:** pick From and To dates, then **Select trips in this range**. You can still untick any before deleting.
  - **Only archived trips can be deleted.** Open and upcoming events never appear in this list.
  - **Safety steps:**
    - A warning shows if any selected trip still has an unpaid scout.
    - A **Download a copy first (spreadsheet)** button is offered.
    - The admin must **type DELETE** to confirm.
  - **What deleting does:** it permanently removes the trip's roster, payments, adult sign-ups, and parent contact info. The activity log keeps only a one-line note ("Fall Camporee, Oct 2026, deleted by Mr. Lee on …").
- **Backups**
  - **Status:** shows that the site is awake and when the last backup went out.
  - **Send a backup now** and **Download everything (spreadsheet)** buttons.
- **Every admin action is recorded** in the activity log.

---

## 6. Recommended technology

| Part | Choice | Why |
|---|---|---|
| Website / app | **Next.js** (React), mobile-first, installable PWA | Widely used and well documented. One codebase covers phones and computers. |
| Database + leader login | **Supabase** (Postgres + email/password sign-in with reset links) | Free tier is plenty for 35 scouts. Its security rules enforce "only leaders can confirm payments" in the database itself. |
| Hosting | **Vercel** | Free. Each push to GitHub deploys automatically, and it supports custom domains. |
| Domain | `trips.troop61stonypointny.com` | Add a CNAME record at Squarespace Domains |

**Estimated cost:** $0 per month (you already own the domain).

### Keeping the free plan awake, plus backups
- **The problem:** Supabase pauses a free project after about a week with no activity. Between trips, that would make the site look broken when a family opens a new link.
- **Keep-awake:** a **daily scheduled job** (Vercel Cron, which is free) runs a tiny database query every morning, so the project never goes idle.
- **Weekly backup:** every Sunday at 3 AM, the scheduled job exports every table (events, scouts, sign-ups, payments, adult sign-ups, and accounts without passwords) to a spreadsheet. It emails the file to the **troop committee Gmail** through Resend, which is free at this volume. Gmail keeps a running history of backups at no cost.
- **Failure alert:** if the daily check or the backup ever fails, every admin gets an email.
- **Manual controls:** admins can also send a backup on demand or download everything from the Admin area.

Public sign-up and payment reports go through the site's own server code, not straight to the database. That lets the site check the input, enforce sign-up deadlines and capacity, and limit spam.

---

## 7. Data model (first draft)

```
settings         troop_name, venmo_username, zelle_contact, calendar_token

backup_log       id, ran_at, kind (keepalive | weekly | manual), ok, message

account          id, name, email, phone, role (leader | admin), member_id,
                 status (pending | active | disabled), approved_by, approved_at
                 (passwords are held by Supabase Auth, never in our tables)

scout            id, first_name, last_name, patrol, active

event            id, public_code (random, used in the link), title, description,
                 location, start_at, end_at, meet_location, meet_time,
                 cost_per_scout (0 = free), signup_deadline, max_scouts,
                 what_to_bring, leader_in_charge_id,
                 status (draft | open | closed | archived | cancelled),
                 archived_at, archived_by (leader_id, or "auto")

registration     id, event_id, scout_id (or typed_name if "not listed"),
                 parent_name, parent_contact,
                 source (link | leader), status (going | withdrawn),
                 created_at

payment          id, registration_id, amount, method (venmo | zelle | cash | check),
                 note, status (reported | confirmed | not_received),
                 entered_by (parent | leader), reported_at,
                 confirmed_by (leader_id), confirmed_at

event_part       id, event_id, label ("Friday night"), starts_at, ends_at, sort
                 (generated from the event dates, editable by leaders)

adult_signup     id, event_id, leader_id, note, created_at
adult_signup_part   adult_signup_id, event_part_id     (which parts they attend)

activity_log     id, who (leader_id or "public link"), action, details, at
```

### Rules
- The public can only **create** registrations and **report** payments, and only for events that are open and before the deadline.
- Only leaders and admins can read contact information and payments record payments, change a payment to `confirmed` or `not_received`, sign up as adults, and edit events, scouts, or settings.
- Every change is recorded in `activity_log`.

---

## 8. Domain setup

The site uses the subdomain `trips.troop61stonypointny.com`, so the main address stays free for a troop website. Parents see links like `trips.troop61stonypointny.com/e/k7Qm2xPa`. Until there is a main website, `troop61stonypointny.com` and `www` redirect to `trips.troop61stonypointny.com`.

Google Domains was sold to **Squarespace** in 2023, so the domain is now managed at **domains.squarespace.com**. You sign in there with the same Google account. The steps are:
1. Add the domain to the project in Vercel. Vercel then shows the exact DNS values to use.
2. In Squarespace Domains → DNS, add an **A record** for `@` and a **CNAME record** for `www` with those values.
3. Wait from a few minutes to a few hours. Vercel turns on HTTPS (the padlock) automatically and for free.

Check that the domain is set to **auto-renew**.

### Account ownership
- **GitHub (code):** the project lead's personal GitHub account for now. If they step away, they transfer the repository to another leader or to a troop account (GitHub → Settings → Transfer ownership). This takes a few minutes, and the site keeps running.
- **Supabase (data) and Vercel (hosting):** the **troop committee Gmail account**, so the troop's data and website don't depend on any one person. Vercel connects to the GitHub repository and redeploys automatically after a transfer once it is reconnected.

## 9. Build phases

### Phase 1 — MVP
- [ ] Project setup: Next.js + Supabase + Vercel, with auto-deploy from GitHub *(code: done; accounts and deploy: see SETUP.md)*
- [x] Self-registration with email and password, admin approval, and roles (leader / admin), with the member ID checked against Scoutbook
- [x] Forgot-password email link
- [x] Admin area: re-enter password and 15-minute auto-lock
- [x] Admin: approve or decline accounts, change roles, send a one-time reset link, turn off an account
- [x] Admin: delete archived trips one by one or by date range, with a spreadsheet download and DELETE confirmation
- [x] Settings: Venmo and Zelle details
- [x] Scouts list (add / edit / import from a Scoutbook CSV)
- [x] Leader: create, edit, copy, close, and cancel events, with cost per scout (free supported)
- [x] "Copy link for Scoutbook" and QR code
- [x] Public event page and sign-up form (scout picker plus "not listed")
- [x] Venmo payment button, Zelle copy button, and "I've paid" with the method
- [x] "Report payment later" on the event page
- [x] Leader roster with payment badges, filters, and totals
- [x] Leader one-tap Confirm / Not received
- [x] Leader: record a scout's payment and method directly (Venmo / Zelle / Cash / Check)
- [ ] Event parts generated from dates (Fri night, Sat day, …), editable *(generated: done; editing by hand: not yet)*
- [x] Adult sign-up in the leader section with "All weekend" or per-part choices
- [x] Adult coverage strip with two-deep leadership warning
- [x] Print-ready roster (scouts + adults), print or save as PDF from the phone
- [x] Auto-archive the day after an event ends. The archived link shows "This event has ended."
- [x] Upcoming / Past tabs, Archive now / Reopen, and late payments on archived events
- [ ] Installable on the home screen (PWA) and connected to the troop domain *(installable: done; domain: see SETUP.md)*
- [ ] Help page ("How do I…?") with tap-to-expand steps, screenshots, and a short tour video *(steps: done; screenshots and video: not yet)*
- [x] Treasurer view: totals by method and by event, plus a yearly and per-event spreadsheet download
- [x] Family calendar: an "Add this trip" button and a secret subscription link for all events
- [x] Daily keep-awake job, a weekly backup emailed to the troop Gmail, and failure alerts to admins

### Phase 2 — Make leaders' lives easier
- [ ] Email to the parent after sign-up or confirmation (if they gave an email)
- [ ] Waitlist when an event is full
- [ ] Partial payments, refunds, and scholarships or discounts
- [ ] Erase parent contact details 12 months after an event

### Phase 3 — Nice to have
- [ ] Permission slip / medical form checklist
- [ ] Carpool / driver sign-up and gear list

---

## 10. Decisions log

| Question | Answer |
|---|---|
| Troop size | About 35 scouts and about 10 leaders |
| Adults on trips | Sign up in the leader section, choosing which parts of the trip they attend. Adults don't pay through the site. |
| Accounts | Only registered adult leaders, who register with their own password and member ID. An admin approves them. Parents who aren't leaders can't chaperone, so they have no account. |
| Treasurer, calendar, help, backups | Added to Phase 1: a treasurer view with downloads, a family calendar subscription, a Help page, and a daily keep-awake job with weekly emailed backups |
| Admin area | Password-protected (asks again, auto-locks). It resets passwords with a one-time link and deletes archived trips one by one or by date range. |
| Leader-recorded payments | Leaders can mark any scout paid with the method. This counts as confirmed. |
| After an event | Auto-archived the day after it ends. The link stops working, and leaders keep the records. |
| Printing | Print-ready roster from the phone, or save it as a PDF |
| Cost | Set per event per scout, and can be free |
| Payment accounts | One troop Venmo and one troop Zelle account |
| Parent logins | None. Leaders share event links through Scoutbook. |
| Parent contact on sign-up | Optional |
| Withdrawals and refunds | A leader handles them outside the site |
| Domain | trips.troop61stonypointny.com (the main address redirects there for now), managed at Squarespace Domains (formerly Google) |
| Account owner | GitHub: project lead (transfer if they leave). Supabase and Vercel: troop committee Gmail. |

## 11. Next steps

1. **Code (Claude):** build Phase 1 in this repository. It can be tried out locally and on a free Vercel preview address before going live.
2. **Accounts (troop committee Gmail):** sign up for free **Supabase** and **Vercel** accounts, and connect Vercel to this GitHub repository.
3. **Go live:** add the DNS records at Squarespace, enter the Venmo and Zelle details, add the leaders, import the scouts, and create the first event.
4. **Leader walkthrough:** a 15-minute demo at a committee meeting, using the one-page guide.
