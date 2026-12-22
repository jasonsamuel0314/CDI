# Troop 61 Events Tracker — Design Document

The visual and interaction design for the Troop 61 Events Tracker.
It goes with [`PLAN.md`](PLAN.md), which covers features, data, and phases.

**Design goal:** it should feel as polished as a modern phone app — frosted-glass
panels, smooth transitions, Scouting America colors — while staying effortless
for a leader who "isn't a computer person," on a phone, in a parking lot, in the sun.

---

## 1. Design principles

1. **One job per screen.** Each screen has one obvious big button. If someone has to hunt, the design failed.
2. **Glass for the frame, solid for the facts.** Frosted glass is used for navigation bars, sheets, and cards' edges. Text people must read (prices, dates, names, payment status) always sits on a near-solid surface with full contrast.
3. **Motion explains, never decorates.** A transition shows where something came from or went. Every animation is short (under 350 ms) and turns off for people who have "Reduce Motion" on.
4. **Big and forgiving.** Touch targets are at least 48 × 48 px, body text is 17 px or larger, and nothing important is gray-on-gray. Destructive actions ask once and can be undone.
5. **Official, but clearly ours.** We use Scouting America colors and the official emblem correctly, and the site always says it is run by Troop 61 — never presented as a national Scouting America site.

---

## 2. Brand

### 2.1 Colors

Primary values come from the *Scouting America Brand Guidelines*. Before launch, check every value against the current guide from the official **Scouting America Brand Center**; the copies found online are hosted by councils.

| Token | Name | HEX | PMS | Use |
|---|---|---|---|---|
| `--sa-blue` | **Scouting Blue** | `#003F87` | 294 | Primary color: headers, primary buttons, links, active tab |
| `--sa-red` | **Scouting Red** | `#CE1126` | 186 | Accent only: small highlights, the "Sign Up" call to action, deadlines. **Never tinted or shaded** (brand rule), so never used for glass, gradients, or backgrounds. |
| `--sa-pale-blue` | Pale Blue | `#9AB3D5` | 290 | Background gradient, selected states, dark-mode accents |
| `--sa-tan` | Tan | `#D6CEBD` ⚠︎ confirm | 7502 | Warm backgrounds, outdoor feel |
| `--sa-gray` | Gray | `#515354` ⚠︎ confirm | 425 | Secondary text, icons |
| `--white` | White | `#FFFFFF` | — | Surfaces, text on blue |

⚠︎ = taken from older BSA guides. Confirm against the current guide.

**Status colors.** These are functional colors, not brand colors. Each one is always paired with an icon and a word, so color is never the only signal.

| Status | Color | Icon | Label |
|---|---|---|---|
| Confirmed | Green `#1E7B45` | ✓ check-circle | "Paid ✓" |
| Reported | Amber `#8A5300` | ⏳ hourglass | "Reported — needs confirming" |
| Unpaid | Gray `#515354` outline | ○ empty circle | "Unpaid" |
| Not received | Scouting Red `#CE1126`, solid | ⚠ alert | "Not received" |
| Free event | Pale Blue | 🎉 | "Free" |

### 2.2 Logo and emblem use

- **What to use:** the official Scouting America **universal emblem** (the fleur-de-lis trademark), downloaded from the Scouting America Brand Center. We do **not** redraw, recolor, stretch, rotate, add effects to (including glass or blur), or animate the emblem. We also do not use the retired gold fleur-de-lis.
- **Where it appears:**
  - In the header (small, left), next to the wordmark **"Troop 61 · Stony Point, NY."**
  - On the leader login screen (centered, larger).
  - As the home-screen app icon: the emblem on a solid Scouting Blue or white square, following the guide's clear-space rule.
- **Clear space:** at least the height of the fleur-de-lis on all sides. The emblem always sits on a solid area, never on glass or a busy photo.
- **The ® mark** stays where the official file puts it.
- **Required footer line on every page:** *"Troop 61, Stony Point, NY — a unit of Scouting America. This site is run by Troop 61 volunteers."*
- **Before launch:** a leader confirms that the troop's use follows the current Brand Center terms for units. Our council can answer questions about this.
- **Files:** a leader downloads the artwork and saves it as `public/brand/emblem.svg` (plus `emblem-white.svg` for blue backgrounds). We ship placeholders until then and never include artwork we haven't confirmed we may use.

### 2.3 Typography

Brand fonts are licensed, so we use a free, highly readable stand-in that is close in spirit:

| Role | Font | Size (mobile) | Weight |
|---|---|---|---|
| Display (event titles) | **Inter Tight** (fallback: system UI) | 28–34 px | 700 |
| Headings | Inter | 20–22 px | 600 |
| Body | Inter | **17 px** | 400 |
| Labels / buttons | Inter | 17 px | 600 |
| Small print | Inter | 14 px minimum | 400 |

- Numbers use **tabular figures**, so money columns line up.
- Text respects the phone's text-size setting (sizes are in `rem`), and layouts still work at 200% size.

---

## 3. Visual language: "Glass over the outdoors"

### 3.1 Background
- **Light mode:** a soft, slowly drifting gradient mesh of Pale Blue → white → Tan, suggesting sky and canvas. A very faint topographic contour pattern sits on top at 4% opacity, as a nod to the outdoors.
- **Dark mode:** deep navy (`#0A1A33`) → Scouting Blue, with the contour lines at 6%.
- The gradient drifts over about 30 seconds. It stops when Reduce Motion is on and whenever the screen is not visible, to save battery.

### 3.2 Glass surfaces

| Surface | Blur | Fill | Border | Used for |
|---|---|---|---|---|
| `glass-bar` | 20 px | white 60% (dark: navy 55%) | 1 px white 40% hairline | Top header and bottom tab bar |
| `glass-card` | 16 px | white 72% (dark: navy 65%) | 1 px white 50% + inner highlight on the top edge | Event cards and roster rows |
| `glass-sheet` | 28 px | white 80% (dark: navy 75%) | Top-rounded 28 px | Bottom sheets (Pay, Confirm, Add scout) |
| `solid` | — | white 100% (dark: `#102544`) | — | Forms, price boxes, anything with critical text |

- **Corner radius:** 20 px for cards, 28 px for sheets, 14 px for buttons, and full round for chips and badges.
- **Shadow:** one soft layered shadow, `0 8px 32px rgba(0,63,135,.12)`, so cards float without looking heavy.
- **Fallbacks:**
  - Where the browser can't blur, or on low-power phones, surfaces become solid at 95% opacity automatically (`@supports not (backdrop-filter)`).
  - With the "Reduce Transparency" setting on, all glass becomes solid.

### 3.3 Iconography
- **Lucide** icons (open source), 1.75 px stroke, 24 px, rounded.
- Outdoor icons for event types: tent (campout), mountain (hike), canoe (paddling), flag (service), fire (campfire), and bus (trip). The leader picks one when creating an event, and it becomes the card's artwork.

### 3.4 Imagery
- Each event card can show an optional **cover photo** chosen by a leader. Without one, it shows a Pale Blue gradient with the event-type icon.
- Photos get a bottom gradient scrim so the white title on top stays readable.
- Photos of scouts are **never** used in public pages, to follow youth-protection good practice.

---

## 4. Motion and transitions

The **View Transitions API** handles page-to-page morphs, and **Motion** (formerly Framer Motion) handles in-page animation. Both fall back to an instant change.

| Moment | What happens | Duration / easing |
|---|---|---|
| Opening an event | The tapped card **morphs** into the event page header: the photo expands, the title glides into place, and the background blurs in | 320 ms, `cubic-bezier(.2,.8,.2,1)` |
| Going back | The reverse morph into the card in the list | 280 ms |
| Bottom sheet (Pay, Confirm) | Slides up with a slight spring while the page behind blurs and dims | spring, about 300 ms |
| Sign-up success | The button turns into a ✓, a soft confetti burst in brand blue and white plays once, and "You're in!" appears | 600 ms total |
| Payment confirmed (leader) | The badge flips from amber ⏳ to green ✓ and the row slides out of the "Needs confirming" list | 250 ms |
| Tab change | Content cross-fades with a 6 px slide, and the active-tab pill glides under the new tab | 200 ms |
| Lists loading | Shimmering glass skeleton cards (no spinners) | — |
| Pull to refresh | A compass needle spins (the emblem itself is never animated) | — |

**Rules**
- Nothing blocks input. Users can tap through any animation.
- With `prefers-reduced-motion`, every transition becomes a 120 ms cross-fade, the confetti is off, and the background is static.
- Small "haptic" taps play on success and confirm on phones that support them (Android vibration; iOS gets visual feedback only).

---

## 5. Layout

- **Mobile first** (designed at 390 px wide), with one column and the main action in thumb reach at the bottom.
- **Tablet and desktop:** content is centered with a maximum width of 720 px. The leader roster switches to a two-pane layout above 1024 px (list on the left, details on the right).
- **Safe areas:** padding respects the iPhone notch and home bar (`env(safe-area-inset-*)`).
- **Spacing scale:** 4 / 8 / 12 / 16 / 24 / 32 / 48 px.

---

## 6. Components

| Component | Notes |
|---|---|
| **Primary button** | Solid Scouting Blue, white text, 56 px tall, full width on mobile. A pressed state scales it to 0.98. |
| **Call-to-action button** | Solid Scouting Red, used only for **Sign Up** and nothing else, so it always means "do this." |
| **Secondary button** | A glass button with a blue label |
| **Destructive** | A red text button that always asks "Are you sure?" and then offers a 5-second **Undo** toast |
| **Event card** | A glass card with the cover photo or icon art, title, date range, price chip (`$45` or `Free`), "18 going" count, and a deadline chip that turns red-outlined when 3 days or fewer remain |
| **Status badge** | A pill with icon and word, as in the status table in §2.1 |
| **Scout picker** | A searchable list with big rows ("Alex R. · Eagle Patrol"), plus a final row "My scout isn't listed →" |
| **Pay sheet** | Two large tiles, **Venmo** (opens the app) and **Zelle** (copy buttons), then "I've paid" |
| **Bottom tab bar (leaders)** | Glass bar with Events · Payments (with a badge count) · Scouts · Settings |
| **Toast** | A glass pill at the top: "Payment confirmed ✓ · Undo" |
| **Empty states** | Friendly icon, one line, one button. Example: "No events yet — **Create your first event**." |
| **QR display** | A full-screen white card with a giant QR code, the event title, and a short link underneath for anyone who can't scan |

Venmo and Zelle buttons use plain text labels with a generic icon. We don't use their logos unless we confirm their brand rules allow it.

---

## 7. Key screens (wireframes)

### 7.1 Public event page (parent / scout)
```
┌──────────────────────────────┐
│ [emblem] Troop 61   (glass)  │ ← glass-bar
├──────────────────────────────┤
│ ╭──────────────────────────╮ │
│ │   cover photo / ⛺ art    │ │
│ │  FALL CAMPOUT            │ │ ← morphs from card
│ │  Oct 17–19 · Harriman SP │ │
│ ╰──────────────────────────╯ │
│  ┌────────┐ ┌──────────────┐ │
│  │ $45    │ │ Sign up by    │ │ ← solid chips
│  │/scout  │ │ Oct 10 (5 d)  │ │
│  └────────┘ └──────────────┘ │
│  🚗 Meet: Church lot, 5:30 PM│
│  🎒 What to bring  ▸          │
│  👤 Contact: Mr. Lee  ▸       │
│  18 scouts going             │
│                              │
│ ┌──────────────────────────┐ │
│ │     SIGN UP  (red)       │ │ ← sticky, thumb reach
│ └──────────────────────────┘ │
│  Already signed up? Report a │
│  payment ▸                   │
│──────────────────────────────│
│ Troop 61, Stony Point, NY —  │
│ a unit of Scouting America.  │
└──────────────────────────────┘
```

### 7.2 Pay sheet (after sign-up, paid events only)
```
┌──────────────────────────────┐
│  (page blurred behind)       │
│╭────────────────────────────╮│
││ ✓ Alex R. is signed up!    ││ ← glass-sheet
││ Amount due: $45            ││
││ ┌──────────┐ ┌──────────┐  ││
││ │  Venmo   │ │  Zelle   │  ││
││ │ Open app │ │ Copy info│  ││
││ └──────────┘ └──────────┘  ││
││ Note to include:           ││
││ "Fall Campout – Alex R." ⧉ ││
││ ┌────────────────────────┐ ││
││ │      I've paid  (blue) │ ││
││ └────────────────────────┘ ││
││        I'll pay later      ││
│╰────────────────────────────╯│
└──────────────────────────────┘
```

### 7.3 Leader — "Needs confirming"
```
┌──────────────────────────────┐
│ Payments            (glass)  │
│ [Needs confirming 4][All]    │ ← segmented control
│╭────────────────────────────╮│
││ Alex R.    $45   ⏳ Venmo   ││
││ Fall Campout · 2 h ago     ││
││ [Not received]  [Confirm ✓]││
│╰────────────────────────────╯│
│╭────────────────────────────╮│
││ Sam K.     $45   ⏳ Zelle   ││
││ ...                        ││
│╰────────────────────────────╯│
├──────────────────────────────┤
│ Events  Payments④ Scouts  ⚙ │ ← glass tab bar
└──────────────────────────────┘
```

### 7.4 Leader — Event roster
```
 FALL CAMPOUT · 18 going
 Expected $810 · Reported $135 · Confirmed $540
 [All] [Unpaid 3] [Needs confirming 3] [Paid 12]
 ─────────────────────────────────────────────
 Alex R.     Eagle    ⏳ Reported (Venmo)
 Ben T.      Fox      ✓ Paid
 Chris M.    Eagle    ○ Unpaid
 ...
 [+ Add scout]   [Show QR]   [Copy link for Scoutbook]
```

### 7.4a Leader — Record a payment (tap a scout on the roster)
```
╭────────────────────────────╮
│ Alex R.          ○ Unpaid  │
│ Winter Cabin Campout · $45 │
│ How was it paid?           │
│ [ Venmo ] [ Zelle ]        │
│ [ Cash  ] [ Check ]        │
│ Note (optional) ________   │
│ [ ✓ Mark as paid  (green) ]│
╰────────────────────────────╯
```

### 7.4b Leader — Adults tab and "When can you come?"
```
 Adult coverage
 ┌───────┬───────┬───────┬───────┐
 │Fri    │Sat    │Sat    │Sun    │
 │night 2│day   2│night 1│morn  1│   ← amber "Need 2" when < 2
 └───────┴───────┴───────┴───────┘
 Mr. Patel     All weekend
 Ms. Ortiz     Fri night · Sat day
 [ I'm going — sign me up ]

 Sheet:  [ All weekend ✓ ]
         [☐] Friday night     Leave Fri 5:30 PM, stay overnight
         [☐] Saturday day     Sat 7 AM – 6 PM
         [☐] Saturday night
         [☐] Sunday morning   Until pickup
         [ Save my times ]
```

### 7.4c Print roster
A print preview of a plain white page made for paper and black-and-white printers: no glass, no backgrounds, Scouting Blue only for the title rule. It shows the event header, a scout table (# · Scout · Patrol · Paid · Parent contact · Here ☐) and an adult table (one ✓ column per trip part). A print stylesheet (`@media print`) hides the app bars, and **Print or save PDF** opens the phone's own print screen.

### 7.4d Archived events
- **Leader Events screen:** a segmented control for **Upcoming (n) | Past (n)**. Past cards use a gray icon tile instead of Scouting Blue and an "Archived" chip. An amber "1 still unpaid" chip stays until it's settled.
- **Archived roster:** a gray banner at the top says "Archived. The sign-up link is turned off…". Recording payments and printing still work, and a **Reopen event** button sits at the bottom. Open events show a quiet "Archive this event now" text link instead.
- **Public link after archiving:** a calm, single-message page: tent icon, "This event has ended," a glass card ("Still owe for this trip, or have a question? Message the troop leaders through Scoutbook"), and the unit footer. It has no details, names, or buttons.

### 7.4e Leader sign-in and registration
- **Sign-in:** a centered emblem (on a solid tile), "Troop 61 Leaders," and a glass card with Email, Password (with a Show/Hide button), **Sign in**, and "Forgot password?" Below the card is **Create an account**.
- **Create account:** name, email, optional phone, **Scouting America member ID** (with a note that only registered adult leaders can use the site), and password fields.
  - Under the password is a 4-segment strength bar: red, then amber, then green.
  - Below that, a live checklist (10+ characters · letters plus a number or symbol · passwords match) turns green item by item.
  - The **Create account** button stays gray until every rule passes.
  - After submitting, the person sees an "Account created — an admin will approve it soon" screen.

### 7.4f Admin area
- **Visual tone:** darker and more serious than the leader app. It uses a near-black (`#0B1B33`) lock tile and buttons, so it never gets confused with everyday screens.
- **Lock screen:** "Admin area — enter your password again to continue," **Unlock**, and "Locks again after 15 minutes."
- **People tab:**
  - Pending requests appear as amber cards with **Decline** and **Approve**.
  - The account list has a **Reset password** button on each row. It opens a sheet with the one-time link, **Email it to them**, and **Copy link (to text it)**.
- **Archived trips tab:**
  - A From/To date picker with "Select the N trips in this range," then a checklist of archived trips. Ticked rows tint faint red.
  - A red **Delete N trips** bar slides up from the bottom. The confirmation sheet holds the warning, the unpaid notice, **Download a copy first**, a "Type DELETE to confirm" field, and the final red button, which stays disabled until DELETE is typed.

### 7.4g Treasurer, calendar, help, and backups
- **Treasurer (Payments → Treasurer):**
  - At the top, two solid stat tiles: **Collected** (green) and **Still owed** (amber).
  - Below them, a glass card of payment-method rows, each with a Scouting Blue bar sized to its share.
  - Then a "By event" list showing collected versus expected.
  - A **Download spreadsheet** pill sits in the top right.
- **Calendar buttons on the public event page:** two outline buttons, **Add this trip** and **All troop events**, under the head count.
- **Calendar link in Settings:** a "Family calendar" card with **Copy calendar link for Scoutbook**.
- **Help:**
  - A round **?** button in the leader header turns into **×** while Help is open.
  - The Help screen opens with a Scouting Blue "Watch the 5-minute tour" banner.
  - Below that is an accordion of questions. Each opens to numbered steps of a single short sentence.
- **Admin → Backups:** two status cards, "Site is awake" and "Weekly backup sent," each with a green check and its last-run time. Below them, a dark **Send a backup now** button and an outline **Download everything** button.

### 7.5 Leader — Create event
This is a single scrolling form with grouped glass sections:
1. **Basics:** title, type (icon picker), cover photo
2. **When and where:** start and end, location, meeting place and time
3. **Cost:** $ per scout, with a **"Free event"** toggle that hides the cost field
4. **Sign-ups:** deadline, maximum number of scouts (optional)
5. **Details:** what to bring, leader in charge

A sticky **Save** button sits at the bottom. After saving, a sheet offers: **Copy link for Scoutbook** · **Show QR** · **Done**.

---

## 8. Dark mode
- Follows the phone's setting automatically.
- Surfaces are navy glass, text is white or Pale Blue, and primary buttons stay **solid Scouting Blue with a Pale Blue outline** so they remain visible.
- Scouting Red is unchanged (never tinted).
- The emblem switches to the white version on dark backgrounds.

---

## 9. Accessibility checklist

- [ ] All text meets **WCAG AA** contrast (4.5:1 for body, 3:1 for large), **measured against the worst case behind the glass**
- [ ] Touch targets are at least 48 px, with at least 8 px between them
- [ ] Status is never shown by color alone (icon and word every time)
- [ ] Honors Reduce Motion and Reduce Transparency
- [ ] Usable with VoiceOver and TalkBack: real buttons, labels, focus order, and announced toasts
- [ ] Works at 200% text size
- [ ] Readable in direct sunlight (tested outdoors on a real phone at 50% brightness)
- [ ] Forms show errors in words next to the field, not just a red outline

---

## 10. Implementation notes

- **Styling:** Tailwind CSS v4 with the brand tokens below, plus **shadcn/ui** components (accessible Radix primitives) restyled to the glass system.
- **Transitions:** Next.js View Transitions for page morphs, and Motion for sheets, badges, and confetti.
- **PWA:** web manifest `theme_color: #003F87`, `background_color: #FFFFFF`, icons generated from the official emblem file, and the splash screen is the emblem on Scouting Blue.

```css
:root {
  --sa-blue: #003F87;
  --sa-red: #CE1126;        /* accent only: never tint, shade, or blur */
  --sa-pale-blue: #9AB3D5;
  --sa-tan: #D6CEBD;        /* confirm */
  --sa-gray: #515354;       /* confirm */
  --ok: #1E7B45;
  --pending: #8A5300;

  --radius-card: 20px;
  --radius-sheet: 28px;
  --shadow-float: 0 8px 32px rgb(0 63 135 / 0.12);
}

.glass-card {
  background: rgb(255 255 255 / 0.72);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border: 1px solid rgb(255 255 255 / 0.5);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-float), inset 0 1px 0 rgb(255 255 255 / 0.6);
}

@supports not (backdrop-filter: blur(1px)) {
  .glass-card { background: rgb(255 255 255 / 0.95); }
}
@media (prefers-reduced-transparency: reduce) {
  .glass-card { background: #fff; backdrop-filter: none; }
}
@media (prefers-reduced-motion: reduce) {
  *, ::view-transition-group(*) { animation-duration: 120ms !important; }
}
```

---

## 11. Open items

1. **Brand check.** A leader downloads the emblem from the Scouting America Brand Center, confirms the unit-use terms, and confirms the Tan and Gray values.
2. **Cover photos.** Does the troop have scenery photos (no scouts' faces) of regular trip locations? We can ship stock outdoor gradients otherwise.
3. **Patrol names.** Patrol names will be shown on the scout picker and roster. Please confirm the troop uses patrols.
4. **Interactive mockup.** Done. A clickable prototype of the parent and leader flows is in `design/mockup/` (one file per phone screen, written in Claude's design-canvas format). The status amber was darkened to `#8A5300` so it passes AA contrast on white.
