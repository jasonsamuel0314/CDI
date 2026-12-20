# Troop Trip Tracker — Project Plan

A simple, phone-friendly website for tracking troop campouts and outings:
who is going, who has paid, and the details of each trip.

---

## 1. Goals

1. **Adult leaders** create trips with all the details in one place.
2. **Parents** sign up their scout(s) from their phone, then tell us they paid and how (Venmo or Zelle).
3. **Scouts** can sign themselves up at a troop meeting, on a leader's phone or tablet.
4. **Only leaders** can confirm that a payment arrived.
5. **Easy enough for anyone.** Big buttons, few screens, no app store, and no passwords to remember.
6. **Works on any phone** (iPhone or Android) and on computers.

### Out of scope for version 1
- Taking payments inside the site. Venmo and Zelle have no public way for a small group to check payments automatically, so a leader confirms each one by hand. The site makes that quick.
- Scout accounts or logins. This avoids collecting data from minors and avoids youth-protection problems.
- Medical forms, permission slips, carpools, and gear checklists. These are possible later additions (see Phase 3).

---

## 2. Users and what they can do

| Action | Leader | Parent | Scout (at a meeting) |
|---|:-:|:-:|:-:|
| See the list of upcoming trips | ✅ | ✅ | ✅ |
| Create, edit, or cancel a trip | ✅ | — | — |
| Sign up a scout for a trip | ✅ (any scout) | ✅ (own scouts) | ✅ (on a leader's device) |
| Withdraw a scout | ✅ | ✅ (own scouts, before the deadline) | — |
| Report "I paid", with the method | ✅ | ✅ | — |
| **Confirm a payment** | ✅ | — | — |
| See the roster and payment status | ✅ (everything) | Own scouts only | Names only |
| Manage scouts, families, and leaders | ✅ | Edit own family | — |
| Export the roster to a spreadsheet | ✅ | — | — |

---

## 3. Key screens (mobile-first)

### For everyone
1. **Trips list.** Cards showing the trip name, dates, cost, number signed up, and the sign-up deadline.
2. **Trip details.** Where and when, meeting place and time, cost, what to bring, the leader in charge, and a big **Sign Up** button.

### For parents
3. **Sign up.** Tick which of your scouts are going, then submit.
4. **Pay.** After signing up, the parent sees:
   - **Pay with Venmo.** A button that opens the Venmo app with the amount and a note already filled in, for example "Spring Campout – Alex R." This uses a standard Venmo payment link.
   - **Pay with Zelle.** The troop's Zelle email or phone number, with a "Copy" button. Zelle has no payment link.
   - Then **"I've paid"**. The parent picks Venmo, Zelle, or Cash/Check and can add an optional note.
   - The status changes to **"Payment reported — waiting for leader to confirm."**
5. **My family.** The parent's scouts and their trips, with a status badge on each: Unpaid / Reported / Confirmed.

### For scouts at a meeting
6. **Meeting sign-up mode.** A leader opens a trip and taps "Meeting Sign-Up." The phone shows a large list of scout names. A scout taps their own name and then "I'm going," and the screen resets for the next scout. Payment is still left to the parent, and the site can email the parent a "Your scout signed up — here's how to pay" message.

### For leaders
7. **Create/Edit trip.** One simple form with sensible defaults. It includes a "Copy last year's trip" option.
8. **Roster.** Everyone signed up for a trip, with paid/unpaid filters and totals (expected, reported, and confirmed).
9. **Confirm payments.** A list of payments that parents have reported. The leader checks their Venmo or Zelle app, then taps **Confirm** (or **Not received**). This takes one tap per payment.
10. **Manage people.** Add or edit scouts and parents, and invite another leader.

---

## 4. How payments flow

```
Parent signs up scout
        │
        ▼
   [ UNPAID ] ──parent taps "I've paid" + method──▶ [ REPORTED ]
                                                     │
                       leader checks Venmo/Zelle app │
                     ┌───────────────────────────────┤
                     ▼                               ▼
              [ CONFIRMED ]                  [ NOT RECEIVED ] → back to UNPAID,
                                                                parent notified
```

- The site records **who** reported each payment and **when**, the **method** used, and **which leader** confirmed it.
- Leaders can also mark a payment as received directly, for cash or check handed over at a meeting.
- Partial payments and refunds are a Phase 2 item: the site records an amount and a note, and a leader adjusts it.

---

## 5. Logging in (kept simple)

- **No passwords.** People log in with a **magic link**: they type their email and tap the link the site emails them. They stay logged in on that phone for months.
- **Leaders** are invited by another leader. Leader rights are set by an existing leader, so a person cannot make themselves a leader.
- **Parents** can join by invitation, or sign up themselves and be approved by a leader so that strangers can't join.
- **Add to Home Screen.** The site will be a "Progressive Web App." On iPhone (Safari → Share → Add to Home Screen) or Android (Chrome → Install app), it then gets an icon and opens like a normal app. No app store is involved, and updates happen automatically.

---

## 6. Recommended technology

We want something cheap to run (ideally free), reliable, easy to update from a phone, and with no servers for us to maintain.

| Part | Choice | Why |
|---|---|---|
| Website / app | **Next.js** (React), mobile-first design, installable PWA | Widely used and well documented. One codebase covers phones and computers. |
| Database + logins | **Supabase** (Postgres + magic-link auth) | Free tier is plenty for a troop. Its built-in security rules enforce "only leaders can confirm payments" in the database itself, not just in the screens. |
| Hosting | **Vercel** | Free tier. Each push to GitHub deploys automatically. |
| Email (magic links and reminders) | Supabase built-in email to start, **Resend** later if needed | Free at our volume. |

**Estimated cost:** $0 per month on free tiers, plus an optional custom domain at about $12 per year.

### No-code alternative (for comparison)
A Google Form plus a Google Sheet, or Google AppSheet, could do a basic version in an afternoon. The drawbacks are that it is hard to stop parents from editing payment-confirmed cells, the experience is clunky on phones, and there is no clean "meeting sign-up mode." The custom site above handles all three.

---

## 7. Data model (first draft)

```
troop            id, name, venmo_handle, zelle_contact, default_contact

person           id, troop_id, name, email, phone, role (leader | parent), approved
scout            id, troop_id, first_name, last_name, patrol, active
family_link      parent_id → person, scout_id → scout        (many-to-many)

event            id, troop_id, title, description, location,
                 start_at, end_at, meet_location, meet_time,
                 cost_per_scout, signup_deadline, max_scouts,
                 what_to_bring, leader_in_charge_id, status (draft|open|closed|cancelled)

registration     id, event_id, scout_id, status (going|waitlist|withdrawn),
                 signed_up_by (person_id or "meeting-mode"), created_at

payment          id, registration_id, amount, method (venmo|zelle|cash|check),
                 note, status (reported|confirmed|not_received),
                 reported_by, reported_at, confirmed_by, confirmed_at

activity_log     id, who, what, when      (audit trail of every change)
```

### Security rules (enforced in the database)
- Parents can read and write **only** registrations and payments for their own scouts.
- Parents can **create** a payment with status `reported`. **Only leaders** can change it to `confirmed` or `not_received`.
- Only leaders can create or edit events, scouts, and people.
- Meeting mode works only while a leader is logged in on that device, and it can only create registrations.

---

## 8. Build phases

### Phase 1 — MVP (core trip and payment tracking)
- [ ] Project setup: Next.js + Supabase + Vercel, with auto-deploy from GitHub
- [ ] Magic-link login, leader and parent roles, leader approval of new parents
- [ ] Leader: create, edit, and cancel trips
- [ ] Everyone: trips list and trip details
- [ ] Parent: link to their scouts, sign up, withdraw
- [ ] Parent: Venmo deep link and Zelle copy-to-clipboard, then "I've paid" with the method
- [ ] Leader: roster view with payment status and totals
- [ ] Leader: one-tap Confirm / Not received
- [ ] Meeting sign-up mode
- [ ] Installable on the home screen (PWA), with large touch targets and readable fonts
- [ ] Short "How to use" page with screenshots for leaders and parents

### Phase 2 — Make leaders' lives easier
- [ ] Email notifications: sign-up confirmation, payment reminders before the deadline, and "payment confirmed"
- [ ] Export the roster and payments to CSV/Excel (for the treasurer)
- [ ] Copy a previous trip as a template
- [ ] Waitlist when a trip is full
- [ ] Adults attending trips, with a separate cost and two-deep leadership check
- [ ] Different costs per person, partial payments, refunds, and scholarships

### Phase 3 — Nice to have
- [ ] Permission slip / medical form checklist per trip
- [ ] Gear list and carpool / driver sign-up
- [ ] Calendar export (add a trip to Google or Apple Calendar)
- [ ] Text-message reminders

---

## 9. Questions for you

Your answers will shape Phase 1:

1. **Size.** Roughly how many scouts, families, and leaders?
2. **Adults on trips.** Do adults also sign up and pay for trips, or only scouts for now?
3. **Cost.** Is it always one flat price per scout per trip, or does it vary (for example, scouts vs. adults or siblings)?
4. **Where the money goes.** Is there one troop Venmo and one Zelle account, or does it vary by trip or treasurer?
5. **Parent access.** Should any parent be able to request an account (with a leader approving), or should leaders invite every family?
6. **Scout info.** Are first name, last name, and patrol enough? We recommend storing as little about minors as possible.
7. **Domain name.** Do you want a custom web address (for example `troop123trips.org`), or is a free `*.vercel.app` address fine to start?
8. **Who maintains it.** Will you, or someone else, own the Supabase and Vercel accounts? They should belong to a troop email account rather than a personal one.
