import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, PlayCircle } from "lucide-react";
import { Card, TopBar, UnitFooter } from "@/components/ui";
import { ReplayTourButton } from "@/app/leader/tour";

export const metadata: Metadata = { title: "Help" };

const LEADER_HELP: { q: string; steps: string[] }[] = [
  {
    q: "Run summer camp",
    steps: [
      "Create an event and pick the type Summer camp. Enter the deposit, the early and regular prices, and their dates.",
      "Share the sign-up link in Scoutbook as usual. Parents see the camp prices and learn they pay on the council's Parent Portal.",
      "On the camp's Scouts tab, tap a scout, paste their council Parent Portal link and tap Save link.",
      "Tap Copy message, paste it into a text or email to the family, then tick Link sent.",
      "As you check the council portal, tick Deposit paid and Paid in full. The filters show who still owes.",
      "On the Leaders tab, tick the Days and Nights you'll be at camp. Nights with fewer than 2 adults show in red.",
    ],
  },
  {
    q: "Run summer camp merit badges",
    steps: [
      "On the camp's Classes tab, choose the camp's schedule PDF and tap Read the schedule. Claude reads it into a table.",
      "Compare the table with the PDF. Fix anything that's off, check the rows marked Double-check, then tap Save schedule.",
      "Copy message on each scout now includes their family camp page. Families pick one badge per class period there.",
      "The Picks tab shows everyone's picks, like the old sheet. Tap a scout to copy a reminder or change a pick for them.",
      "Once a scout is paid in full, their picks show on the Register tab. Register them on the council portal, then tap Got in, Waitlist or Full.",
      "Full shows orange on the family's page and lets them pick another badge for that time. Their new pick comes back to Register.",
      "Each scout's cost includes the supply fees of the badges they got in to. The Scouts tab shows the troop total.",
      "Before camp, tap Print: it adds the troop list by class and a page for each scout with their classes.",
      "Admins can set another leader's days and nights at the bottom of the Leaders tab.",
    ],
  },
  {
    q: "A trip paid somewhere else (tickets at the door, a council fee)",
    steps: [
      "In the trip's Cost section, put what the troop collects in Paid to the troop. Leave it empty if the troop collects nothing.",
      "Put the other cost in Paid somewhere else, say where (like At the box office or On the council website), and add the registration link if there is one.",
      "Parents see both on the trip link. They only pay the troop's part through the site; the other part isn't tracked.",
    ],
  },
  {
    q: "A one-night event, like a game",
    steps: [
      "Pick the same day for Starts and Ends, and fill in Start time and End time.",
      "The trip link, the sign-up email, the Scoutbook message and calendars show the times. Put where to meet in Meeting time and place, like 6:30 PM at the box office.",
    ],
  },
  {
    q: "Find a trip on the Events page",
    steps: [
      "Trips are in date order, grouped by month. Past has the trips that have ended.",
      "Type in Search trips to find one by name, or tap Next 2 weeks, This month or Next 3 months.",
      "Tap Needs attention for trips with payments to confirm, scouts who haven't paid, no leaders signed up yet, or still a draft.",
    ],
  },
  {
    q: "Let family members come along",
    steps: [
      "On the trip form, turn on Family members can come.",
      "When parents sign up, they say how many family members are coming (a parent, brother or sister). No names.",
      "The trip page shows the total, and each scout shows +2 family and so on. Tap a scout to change the count.",
      "Forgot the count? Sign up the same scouts again and set the number. Once a count is given, only a leader can change it (tap the scout).",
      "Family members are only counted. They aren't charged and don't take scout spots.",
    ],
  },
  {
    q: "Collect the troop fee",
    steps: [
      "On Home, tap Troop fees, check the name, fee and due date, and tap Start collecting.",
      "Every scout on the roster owes it, including scouts who join during the season.",
      "Tap Copy message, paste it into a Scoutbook message to the troop's parents, and send it. Parents tap their scout to see whether they're paid, and pay there.",
      "Parents' reports show under Payments → To confirm and on the fee page. Check the troop Venmo or Zelle account, then tap Confirm.",
      "Took cash or a check? Tap the scout, pick the method and tap Mark paid.",
      "To waive the fee or change it for one scout, tap the scout, then Waive or change the amount. Parents just see “All set”.",
      "The Not paid filter shows who still owes. After the due date they show as Overdue: send the message again as a reminder.",
    ],
  },
  {
    q: "Track Scoutmaster conferences and Boards of Review",
    steps: [
      "On Home, tap Conferences & boards.",
      "When a scout is ready, tap Scout is ready for a conference, pick the scout and the rank, and tap Add.",
      "Tap Plan to note when it will happen, for example at the next troop meeting.",
      "After the conference, tap Conference done. The scout moves to Needs Board of Review.",
      "After the board, tap Board done. The scout moves to Done for 60 days, then drops off. Scoutbook is still the official record.",
      "Tapped the wrong scout? Use Undo or Remove on their card.",
    ],
  },
  {
    q: "Create an event",
    steps: [
      "Tap Events, then the red New event button.",
      "Fill in the name, dates and place.",
      "Enter the cost per scout, or turn on Free event.",
      "Add the sign-up deadline and what to bring if you like.",
      "Tap Create event.",
    ],
  },
  {
    q: "Copy an earlier trip",
    steps: [
      "Tap Events, then New event.",
      "Tap Start from an earlier trip and pick any trip, past, upcoming or cancelled.",
      "The details are filled in. Pick the new dates, check the cost, and tap Create event.",
      "Or open a trip and tap Copy.",
    ],
  },
  {
    q: "Put the site on my phone's home screen",
    steps: [
      "iPhone: open the site in Safari, tap Share, then Add to Home Screen.",
      "Android: open the site in Chrome, tap the ⋮ menu, then Add to Home screen (or Install app).",
      "It then opens like an app, with the troop logo.",
    ],
  },
  {
    q: "Share the link in Scoutbook",
    steps: [
      "Open the event.",
      "Tap Copy link.",
      "In Scoutbook, start a message to the troop's parents.",
      "Paste the link and send it.",
    ],
  },
  {
    q: "Announce a trip in Scoutbook",
    steps: [
      "Open the event and tap Draft Scoutbook email.",
      "Tap the text to add or change anything.",
      "Tap Copy email.",
      "In Scoutbook, start a new message, then paste it into the message box. The bold text, bullets and sign-up link come along.",
    ],
  },
  {
    q: "Let scouts sign up at a meeting",
    steps: ["Open the event.", "Tap QR code.", "Hold up your phone. Scouts scan it with their camera."],
  },
  {
    q: "Confirm a payment a parent reported",
    steps: [
      "Tap Payments.",
      "Open the troop Venmo or Zelle app and find the payment.",
      "If it's there, tap Confirm. If not, tap Not received.",
    ],
  },
  {
    q: "Change the troop Venmo or Zelle",
    steps: [
      "Only an admin can do this, to keep trip money safe.",
      "Tap Settings, then change Troop payment accounts and tap Save.",
      "Every admin gets an email about the change. If you get one you didn't expect, change it back and tell the other admins.",
    ],
  },
  {
    q: "Record cash, a check, or a payment you took",
    steps: ["Open the event.", "Tap the scout's name.", "Choose how they paid and check the amount.", "Tap Mark paid. It counts as confirmed."],
  },
  {
    q: "Sign up as a leader for a trip",
    steps: [
      "Easiest: when you sign your kids up on the trip link, tick I'm a registered leader and I'm going, and pick your name. No kids going? Tick it without picking a scout.",
      "That signs you up for the whole trip. To change which days and nights, open the event in the leader app and tap the Adults tab.",
      "Leaders added from the link show Added from the sign-up link on the Adults tab. Admins can take off a wrong one there.",
    ],
  },
  {
    q: "Print the roster",
    steps: ["Open the event.", "Tap Print.", "Tap Print or save PDF. On a phone, choose a printer or Save to Files."],
  },
  {
    q: "Archive or reopen an event",
    steps: [
      "Events archive by themselves the day after they end, and the link stops working.",
      "To do it sooner, open the event and tap Archive now.",
      "To bring one back, find it under Events → Past, open it, and tap Reopen event.",
    ],
  },
  {
    q: "Reset my password",
    steps: [
      "On the sign-in page, tap Forgot your password?",
      "Enter your email and tap Send reset link.",
      "Open the email and tap the link. Choose a new password.",
      "No email? Ask an admin to make you a reset link.",
    ],
  },
  {
    q: "Add scouts to the troop list",
    steps: ["Tap Scouts.", "Tap Add scout for one, or Paste a list for many.", "Scouts who age out: open them and tap Mark inactive."],
  },
];

const PARENT_HELP: { q: string; steps: string[] }[] = [
  {
    q: "Sign up my scout",
    steps: ["Open the trip link from Scoutbook.", "Tap Sign up.", "Tap your scout's name. Pick more than one for brothers and sisters.", "Tap the Sign up button at the bottom."],
  },
  {
    q: "Pay for a trip",
    steps: [
      "After signing up, tap Pay with Venmo. The amount and note are filled in for you.",
      "Or tap Pay with Zelle and send the amount shown to the address on the screen, with the note.",
      "Come back and tap I paid with Venmo (or Zelle).",
      "A leader confirms it after checking the troop account.",
    ],
  },
  {
    q: "I paid later — how do I tell the troop?",
    steps: ["Open the trip link again.", "Tap Already signed up? Report a payment.", "Tap your scout, then choose how you paid."],
  },
];

export default function HelpPage() {
  return (
    <>
      <TopBar subtitle="Help" back="/leader" />
      <main className="anim-fade-up mx-auto flex max-w-[640px] flex-col gap-4 px-5 pb-12 pt-5">
        <h1 className="m-0 text-[28px] font-extrabold tracking-tight">How do I…?</h1>
        <div className="flex items-center gap-3 rounded-[20px] bg-sa-blue p-4 text-white">
          <PlayCircle size={36} aria-hidden />
          <div className="flex flex-1 flex-col items-start">
            <div className="text-[17px] font-bold">Leaders: quick tour</div>
            <div className="text-[14px] text-[#DCE6F3]">Five tips that show where everything is.</div>
            <ReplayTourButton className="mt-2 h-10 rounded-full bg-white px-4 text-[15px] font-bold text-[#003F87]" />
          </div>
        </div>

        <h2 className="m-0 mt-2 text-[19px] font-bold">For leaders</h2>
        <Accordion items={LEADER_HELP} />
        <h2 className="m-0 mt-2 text-[19px] font-bold">For parents</h2>
        <Accordion items={PARENT_HELP} />

        <Card className="p-4 text-[16px]">
          <strong>Still stuck?</strong> Message a troop admin in Scoutbook. Leaders can also <Link href="/login" className="font-semibold text-sa-blue">sign in</Link> and look under Settings.
        </Card>
        <UnitFooter />
      </main>
    </>
  );
}

function Accordion({ items }: { items: { q: string; steps: string[] }[] }) {
  return (
    <Card className="overflow-hidden">
      {items.map((item) => (
        <details key={item.q} className="group border-b border-sa-blue/10 last:border-b-0">
          <summary className="flex min-h-[58px] cursor-pointer list-none items-center gap-3 px-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
            <span className="flex-1">{item.q}</span>
            <ChevronDown size={20} className="text-sa-gray transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ol className="m-0 flex flex-col gap-1.5 pb-4 pl-10 pr-4 text-[16px] leading-relaxed">
            {item.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </details>
      ))}
    </Card>
  );
}
