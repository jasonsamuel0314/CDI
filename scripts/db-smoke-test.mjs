// Smoke test for the database rules, run against a local Supabase (npx supabase start).
// Usage: node scripts/db-smoke-test.mjs
import { createClient } from '@supabase/supabase-js';
const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_KEY;
if (!ANON || !SERVICE) throw new Error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_KEY');
const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
const fresh = () => createClient(URL, ANON, { auth: { persistSession: false } });
let failures = 0;
const check = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; };

// clean slate
await admin.from('fee_seasons').delete().neq('id', '00000000-0000-0000-0000-000000000000');
await admin.from('events').delete().neq('id', '00000000-0000-0000-0000-000000000000');
const { data: users } = await admin.auth.admin.listUsers();
for (const u of users.users) await admin.auth.admin.deleteUser(u.id);
await admin.from('registrations').delete().neq('id', '00000000-0000-0000-0000-000000000000');
await admin.from('scouts').delete().neq('id', '00000000-0000-0000-0000-000000000000');

const a = fresh(), b = fresh(), anon = fresh();
const r1 = await a.auth.signUp({ email: 'first@example.com', password: 'campfire2027', options: { data: { name: 'First Admin' } } });
check(!r1.error, 'first account signs up');
const r2 = await b.auth.signUp({ email: 'second@example.com', password: 'campfire2027', options: { data: { name: 'Second Leader', member_id: '123' } } });
check(!r2.error, 'second account signs up');
check(!r1.data.session && !r2.data.session, 'sign-up needs email confirmation first');
// Stand-in for tapping the email link.
for (const r of [r1, r2]) await admin.auth.admin.updateUserById(r.data.user.id, { email_confirm: true });
await a.auth.signInWithPassword({ email: 'first@example.com', password: 'campfire2027' });
await b.auth.signInWithPassword({ email: 'second@example.com', password: 'campfire2027' });
const { data: me1 } = await a.from('accounts').select('*').eq('id', r1.data.user.id).single();
check(me1?.role === 'admin' && me1?.status === 'active', 'first account is an active admin');
const { data: me2 } = await b.from('accounts').select('*').eq('id', r2.data.user.id).single();
check(me2?.status === 'pending', 'second account is pending');
const sc = await b.from('scouts').select('*');
check((sc.data ?? []).length === 0, 'pending account sees no scouts');
const esc = await b.from('accounts').update({ status: 'active' }).eq('id', me2.id);
check(!!esc.error, 'pending account cannot approve itself');

const ins = await a.from('scouts').insert([{ first_name: 'Alex', last_name: 'Rivera', patrol: 'Eagle' }, { first_name: 'Ben', last_name: 'Tran', patrol: 'Fox' }]).select();
check(!ins.error && ins.data.length === 2, 'admin adds scouts');
const mid = await a.from('scouts').update({ member_id: '123456789' }).eq('id', ins.data[0].id);
check(!mid.error, 'scout gets a member ID');
const dupMid = await a.from('scouts').update({ member_id: '123456789' }).eq('id', ins.data[1].id);
check(!!dupMid.error, 'two scouts cannot share a member ID');
const badMid = await a.from('scouts').update({ member_id: 'abc' }).eq('id', ins.data[1].id);
check(!!badMid.error, 'member ID must be digits');
const ad = await a.from('adults').insert({ member_id: '700000001', first_name: 'Pat', last_name: 'Leader', phone: '845-555-0101', email: 'pat@example.com' }).select();
check(!ad.error && ad.data.length === 1, 'admin adds a leader to the directory');
const adB = await b.from('adults').select('*');
check((adB.data ?? []).length === 0, 'pending account cannot read the leader directory');
const adAnon = await anon.from('adults').select('*');
check((adAnon.data ?? []).length === 0, 'public cannot read the leader directory');
const ev = await a.from('events').insert({ title: 'Winter Cabin Campout', starts_on: '2030-01-15', ends_on: '2030-01-17', cost_cents: 4500 }).select().single();
check(!ev.error, 'admin creates event');
const code = ev.data.public_code;

const pe = await anon.rpc('public_event', { p_code: code });
check(pe.data?.state === 'open' && pe.data?.going === 0, 'public sees open event');
const ps = await anon.rpc('public_scouts', { p_code: code });
check(ps.data?.length === 2 && ps.data[0].display_name === 'Alex R.', 'public scout picker shows first name + initial');
const direct = await anon.from('scouts').select('*');
check((direct.data ?? []).length === 0, 'public cannot read scouts table directly');
const bad = await anon.rpc('public_event', { p_code: 'nope' });
check(bad.data === null, 'unknown code returns nothing');

const su = await anon.rpc('public_signup', { p_code: code, p_scout_ids: [ins.data[0].id], p_typed_name: null, p_parent_name: 'Jordan', p_parent_contact: '845-555-0100' });
check(!su.error && su.data.amount_cents === 4500, 'parent signs up a scout');
const dup = await anon.rpc('public_signup', { p_code: code, p_scout_ids: [ins.data[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
check(!dup.error && dup.data.registration_ids[0] === su.data.registration_ids[0], 'signing up twice reuses the same registration');
const rp = await anon.rpc('public_report_payment', { p_code: code, p_registration_ids: su.data.registration_ids, p_scout_ids: null, p_method: 'venmo', p_note: null });
check(rp.data === 1, 'parent reports payment');
const regs = await anon.from('registrations').select('*');
check((regs.data ?? []).length === 0, 'public cannot read registrations');

const pay = await a.from('payments').select('*').single();
check(pay.data?.status === 'reported' && pay.data?.method === 'venmo', 'leader sees reported payment');
const conf = await a.from('payments').update({ status: 'confirmed', confirmed_by: me1.id, confirmed_at: new Date().toISOString() }).eq('id', pay.data.id).select().single();
check(conf.data?.status === 'confirmed', 'leader confirms payment');
await anon.rpc('public_report_payment', { p_code: code, p_registration_ids: su.data.registration_ids, p_scout_ids: null, p_method: 'zelle', p_note: null });
const after = await a.from('payments').select('*').single();
check(after.data?.status === 'confirmed' && after.data?.method === 'venmo', 'parent cannot overwrite a confirmed payment');

await a.from('events').update({ max_scouts: 2 }).eq('id', ev.data.id);
const again = await anon.rpc('public_signup', { p_code: code, p_scout_ids: [ins.data[0].id, ins.data[1].id, ins.data[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
check(!again.error && again.data.new_count === 1 && again.data.registration_ids.length === 2, 'already-going scout is not counted again (and a repeat pick is ignored)');
check(again.data?.amount_cents === 4500, 'parent pays only for the scout not yet paid for');
check(again.data?.pay_ids?.length === 1 && again.data.pay_ids[0] === again.data.registration_ids[1], 'payment is reported only for the scout being paid for');
const pe2 = await anon.rpc('public_event', { p_code: code });
check(pe2.data?.going === 2 && pe2.data?.state === 'full', 'head count is right after signing up again');
const paidOnly = await anon.rpc('public_signup', { p_code: code, p_scout_ids: [ins.data[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
check(!paidOnly.error && paidOnly.data.amount_cents === 0 && paidOnly.data.new_count === 0, 'full event still accepts a scout who is already going, with nothing to pay');
await a.from('registrations').delete().eq('id', again.data.registration_ids[1]);
await a.from('events').update({ max_scouts: null }).eq('id', ev.data.id);

const del = await a.from('events').delete().eq('id', ev.data.id).select();
check((del.data ?? []).length === 0, 'open event cannot be deleted');
await a.from('events').update({ archived_at: new Date().toISOString() }).eq('id', ev.data.id);
const ended = await anon.rpc('public_event', { p_code: code });
check(ended.data?.state === 'ended' && !ended.data.title, 'archived event link shows only "ended"');
const su2 = await anon.rpc('public_signup', { p_code: code, p_scout_ids: [ins.data[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
check(!!su2.error, 'archived event refuses sign-ups');

const appr = await a.from('accounts').update({ status: 'active', approved_by: me1.id }).eq('id', me2.id).select().single();
check(appr.data?.status === 'active', 'admin approves second leader');
const sc2 = await b.from('scouts').select('*');
check(sc2.data?.length === 2, 'approved leader sees scouts');
const adB2 = await b.from('adults').select('*');
check(adB2.data?.length === 1, 'approved leader reads the leader directory');
const del2 = await b.from('events').delete().eq('id', ev.data.id).select();
check((del2.data ?? []).length === 0, 'non-admin leader cannot delete events');
const self = await b.from('accounts').update({ role: 'admin' }).eq('id', me2.id);
check(!!self.error, 'leader cannot make themselves admin');
const del3 = await a.from('events').delete().eq('id', ev.data.id).select();
check(del3.data?.length === 1, 'admin deletes archived event');

const dm = await admin.rpc('daily_maintenance');
check(!dm.error, 'daily maintenance runs with service key');
const dm2 = await anon.rpc('daily_maintenance');
check(!!dm2.error, 'daily maintenance refused without service key');

// Family calendar
const ev2 = await a.from('events').insert({ title: 'Spring Hike', starts_on: '2030-04-10', ends_on: '2030-04-10' }).select().single();
const tok = await anon.rpc('public_calendar_token', { p_code: ev2.data.public_code });
check(typeof tok.data === 'string' && tok.data.length >= 16, 'event link gives the calendar link');
const feed = await anon.rpc('public_calendar', { p_token: tok.data });
check(feed.data?.events?.some((e) => e.title === 'Spring Hike') && !JSON.stringify(feed.data).includes('Rivera'), 'calendar feed lists events, no scout names');
const badFeed = await anon.rpc('public_calendar', { p_token: 'not-the-real-token-123' });
check(badFeed.data === null, 'wrong calendar link shows nothing');
const draft = await a.from('events').insert({ title: 'Secret Draft', starts_on: '2030-05-10', ends_on: '2030-05-10', status: 'draft' }).select().single();
const dtok = await anon.rpc('public_calendar_token', { p_code: draft.data.public_code });
check(dtok.data === null, 'draft event link does not give the calendar link');

// Security hardening
const venmoB = await b.from('settings').update({ venmo_username: 'Attacker-Venmo' }).eq('id', 1);
check(!!venmoB.error, 'non-admin leader cannot change the troop Venmo/Zelle');
const venmoA = await a.from('settings').update({ venmo_username: 'Troop61-StonyPoint', zelle_contact: 'treasurer@example.com' }).eq('id', 1).select().single();
check(!venmoA.error && venmoA.data?.venmo_username === 'Troop61-StonyPoint', 'admin changes the troop Venmo/Zelle');
const calB = await b.from('settings').update({ calendar_token: 'aNewCalendarToken12345678' }).eq('id', 1).select().single();
check(!calB.error && calB.data?.calendar_token === 'aNewCalendarToken12345678', 'any leader can still make a new calendar link');
for (const t of ['settings', 'accounts', 'scouts', 'events', 'registrations', 'payments', 'adults']) {
  const r = await anon.from(t).select('*').limit(1);
  check(!!r.error, `public has no direct access to ${t}`);
}
const oldTrip = await a.from('events').insert({ title: 'Old Trip', starts_on: '2020-01-10', ends_on: '2020-01-11' }).select().single();
const recent = await a.from('events').insert({ title: 'Recent Trip', starts_on: '2030-06-10', ends_on: '2030-06-11' }).select().single();
const oldReg = await admin.from('registrations').insert({ event_id: oldTrip.data.id, scout_id: ins.data[0].id, parent_name: 'Pat Parent', parent_contact: 'pat@example.com' }).select().single();
const newReg = await admin.from('registrations').insert({ event_id: recent.data.id, scout_id: ins.data[0].id, parent_name: 'Pat Parent', parent_contact: 'pat@example.com' }).select().single();
const dm3 = await admin.rpc('daily_maintenance');
check(!dm3.error && dm3.data?.contacts_cleared >= 1, 'daily job reports cleared parent contacts');
const oldAfter = await admin.from('registrations').select('parent_name, parent_contact, scout_id').eq('id', oldReg.data.id).single();
check(oldAfter.data?.parent_contact === null && oldAfter.data?.parent_name === null && oldAfter.data?.scout_id === ins.data[0].id, 'parent contact cleared 60 days after a trip, sign-up kept');
const newAfter = await admin.from('registrations').select('parent_contact').eq('id', newReg.data.id).single();
check(newAfter.data?.parent_contact === 'pat@example.com', 'parent contact kept for an upcoming trip');

// Home page list of upcoming trips
await a.from('events').insert({ title: 'Winter Cabin test', starts_on: '2030-07-10', ends_on: '2030-07-11' });
await a.from('events').insert({ title: 'Testing Grounds Hike', starts_on: '2030-07-12', ends_on: '2030-07-12' });
const up = await anon.rpc('public_upcoming');
const upTitles = (up.data ?? []).map((t) => t.title);
check(!up.error && upTitles.includes('Recent Trip'), 'home page lists an upcoming open trip');
check(!upTitles.includes('Secret Draft') && !upTitles.includes('Old Trip'), 'home page leaves out drafts and past trips');
check(!upTitles.includes('Winter Cabin test') && upTitles.includes('Testing Grounds Hike'), 'home page leaves out test trips only');
check((up.data ?? []).every((t) => Object.keys(t).sort().join() === 'starts_on,title'), 'home page gets only trip names and dates');

// Scoutmaster conferences and Boards of Review
const scoutA = ins.data[0].id, scoutB = ins.data[1].id;
const adv = await b.from('advancements').insert({ scout_id: scoutA, rank: 'Star' }).select().single();
check(!adv.error && adv.data.stage === 'conference' && adv.data.created_by === me2.id, 'leader adds a scout who is ready for a conference');
const advDup = await a.from('advancements').insert({ scout_id: scoutA, rank: 'Star' });
check(advDup.error?.code === '23505', 'the same scout and rank cannot be added twice');
const advBadRank = await a.from('advancements').insert({ scout_id: scoutB, rank: 'Wolf' });
check(!!advBadRank.error, 'rank must be a Scouts BSA rank');
const advSkip = await a.from('advancements').update({ stage: 'done', board_on: '2026-12-01' }).eq('id', adv.data.id);
check(!!advSkip.error, 'a scout cannot skip the conference');
const advConf = await a.from('advancements').update({ stage: 'board', conference_on: '2026-12-10', conference_by: me2.id }).eq('id', adv.data.id).select().single();
check(!advConf.error && advConf.data.conference_by === me1.id, 'conference done is recorded with the leader who marked it, not one the page names');
const advEarly = await a.from('advancements').update({ stage: 'done', board_on: '2026-12-01' }).eq('id', adv.data.id);
check(!!advEarly.error, 'the board cannot be before the conference');
const advDone = await b.from('advancements').update({ stage: 'done', board_on: '2026-12-15' }).eq('id', adv.data.id).select().single();
check(!advDone.error && advDone.data.board_by === me2.id && advDone.data.conference_by === me1.id, 'board done keeps who did the conference');
for (const [who, label] of [[anon, 'the public']]) {
  const r = await who.from('advancements').select('*');
  check(!!r.error || (r.data ?? []).length === 0, `${label} cannot see conferences and boards`);
}
const c = fresh();
const r3 = await c.auth.signUp({ email: 'third@example.com', password: 'campfire2027', options: { data: { name: 'Pending Leader' } } });
await admin.auth.admin.updateUserById(r3.data.user.id, { email_confirm: true });
await c.auth.signInWithPassword({ email: 'third@example.com', password: 'campfire2027' });
const cRead = await c.from('advancements').select('*');
check(!cRead.error && cRead.data.length === 0, 'a pending leader cannot see conferences and boards');
const cIns = await c.from('advancements').insert({ scout_id: scoutB, rank: 'Life' });
check(!!cIns.error, 'a pending leader cannot add to the list');
const oldBoard = await admin.from('advancements').insert({ scout_id: scoutB, rank: 'Tenderfoot', stage: 'done', conference_on: '2020-01-01', board_on: '2020-01-08' }).select().single();
const dm4 = await admin.rpc('daily_maintenance');
check(!dm4.error && dm4.data?.boards_removed >= 1, 'daily job reports removed board records');
const oldGone = await admin.from('advancements').select('id').eq('id', oldBoard.data.id);
const recentKept = await admin.from('advancements').select('id').eq('id', adv.data.id);
check(oldGone.data?.length === 0 && recentKept.data?.length === 1, 'board records go 60 days after the board; recent ones stay');
const tmpScout = await a.from('scouts').insert({ first_name: 'Temp', last_name: 'Scout' }).select().single();
await a.from('advancements').insert({ scout_id: tmpScout.data.id, rank: 'Scout' });
const scoutGone = await a.from('scouts').delete().eq('id', tmpScout.data.id);
const advAfterScout = await admin.from('advancements').select('id').eq('scout_id', tmpScout.data.id);
check(!scoutGone.error && advAfterScout.data?.length === 0, 'removing a scout removes their conference/board records');

// Summer camp: prices on the parent page, portal links leaders-only
const campEv = await a.from('events').insert({ title: 'Summer Camp 2030', event_type: 'camp', starts_on: '2030-07-28', ends_on: '2030-08-03' }).select().single();
check(!campEv.error, 'a leader creates a summer camp event');
const campRow = await a.from('camps').insert({ event_id: campEv.data.id, deposit_cents: 7000, deposit_due: '2030-03-01', early_cents: 67000, early_by: '2030-05-01', regular_cents: 69500, tte_cents: 7500 }).select().single();
check(!campRow.error, 'a leader saves the camp prices');
const campPub = await anon.rpc('public_event', { p_code: campEv.data.public_code });
check(!campPub.error && campPub.data?.camp?.early_cents === 67000 && campPub.data?.camp?.deposit_due === '2030-03-01', 'the parent page shows the camp prices and dates');
check(!JSON.stringify(campPub.data).includes('portal'), 'the parent page carries no portal links');
const trip = await anon.rpc('public_event', { p_code: ev2.data.public_code });
check(!trip.error && trip.data?.camp === null, 'a normal trip has no camp prices');
const campSu = await anon.rpc('public_signup', { p_code: campEv.data.public_code, p_scout_ids: [scoutA], p_typed_name: null, p_parent_name: 'Pat Parent', p_parent_contact: 'pat@example.com' });
check(!campSu.error && campSu.data?.amount_cents === 0, 'signing up for camp asks for no payment on the troop site');
const campReg = campSu.data.registration_ids[0];
const portal = 'https://scoutingevent.com/640/PP/demo-0000';
const autoRow = await admin.from('camp_scouts').select('family_token').eq('registration_id', campReg).single();
check(!autoRow.error && /^[A-Za-z0-9]{32}$/.test(autoRow.data.family_token ?? ''), 'signing up for camp makes the scout a camp page link');
const tokenA = autoRow.data.family_token;
const cs = await b.from('camp_scouts').upsert({ registration_id: campReg, portal_url: portal, link_sent_on: '2030-02-01' }, { onConflict: 'registration_id' }).select().single();
check(!cs.error && cs.data.portal_url === portal, 'a leader saves a scout\'s portal link');
const csBad = await a.from('camp_scouts').update({ portal_url: 'javascript:alert(1)' }).eq('registration_id', campReg);
check(!!csBad.error, 'a portal link must be an https link');
const csPaid = await a.from('camp_scouts').update({ deposit_paid_on: '2030-02-20', paid_in_full_on: '2030-04-01' }).eq('registration_id', campReg).select().single();
check(!csPaid.error && csPaid.data.paid_in_full_on === '2030-04-01', 'a leader ticks deposit and paid in full');
for (const t of ['camps', 'camp_scouts']) {
  const r = await anon.from(t).select('*');
  check(!!r.error || (r.data ?? []).length === 0, `the public cannot read ${t}`);
  const rc = await c.from(t).select('*');
  check(!rc.error && rc.data.length === 0, `a pending leader cannot read ${t}`);
}
const cCamp = await c.from('camp_scouts').update({ portal_url: 'https://evil.example.com' }).eq('registration_id', campReg).select();
check(!cCamp.error && cCamp.data.length === 0, 'a pending leader cannot change a portal link');
const logRows = await admin.from('activity_log').select('details').like('action', 'camp_scouts.%');
check(!logRows.error && logRows.data.length > 0 && !JSON.stringify(logRows.data).includes('scoutingevent.com'), 'the activity log never keeps portal links');
const oldCamp = await a.from('events').insert({ title: 'Old Camp', event_type: 'camp', starts_on: '2020-07-26', ends_on: '2020-08-01' }).select().single();
const oldCampReg = await admin.from('registrations').insert({ event_id: oldCamp.data.id, scout_id: scoutB }).select().single();
await admin.from('camp_scouts').upsert({ registration_id: oldCampReg.data.id, portal_url: portal, paid_in_full_on: '2020-05-01' }, { onConflict: 'registration_id' });
const oldToken = (await admin.from('camp_scouts').select('family_token').eq('registration_id', oldCampReg.data.id).single()).data.family_token;
const dm5 = await admin.rpc('daily_maintenance');
check(!dm5.error && dm5.data?.portal_links_cleared >= 1, 'daily job reports cleared portal links');
const oldCs = await admin.from('camp_scouts').select('portal_url, paid_in_full_on').eq('registration_id', oldCampReg.data.id).single();
const newCs = await admin.from('camp_scouts').select('portal_url').eq('registration_id', campReg).single();
check(oldCs.data?.portal_url === null && oldCs.data?.paid_in_full_on === '2020-05-01' && newCs.data?.portal_url === portal, 'portal links are cleared 60 days after camp; upcoming camps keep theirs');
const oldPage = await anon.rpc('public_camp_family', { p_token: oldToken });
const newPage0 = await anon.rpc('public_camp_family', { p_token: tokenA });
check(!oldPage.error && oldPage.data === null && newPage0.data?.scout, 'camp page links stop working 60 days after camp; upcoming camps keep theirs');

// Summer camp merit badges: the schedule, family picks, and leaders marking results
const sched = {
  periods: [{ label: '9:00 AM' }, { label: '10:00 AM' }, { label: '11:00 AM' }, { label: '2:00 PM' }],
  badges: [
    { name: 'Swimming', offerings: [{ period: 1, span: 1, days: 'all' }] },
    { name: 'Archery', offerings: [{ period: 1, span: 1, days: 'all' }, { period: 3, span: 1, days: 'all' }] },
    { name: 'Lifesaving', prereq: true, offerings: [{ period: 2, span: 2, days: 'all' }] },
    { name: 'Fingerprinting', offerings: [{ period: 3, span: 1, days: 'mon_tue' }] },
    { name: 'Pulp and Paper', offerings: [{ period: 3, span: 1, days: 'wed_thu' }] },
    { name: 'Basketry', fee_cents: 3500, offerings: [{ period: 4, span: 1, days: 'mon_tue' }, { period: 4, span: 1, days: 'wed_thu' }] },
  ],
};
const saved = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: sched, p_source: 'test' });
check(!saved.error && saved.data?.classes === 8, 'a leader saves the camp badge schedule');
const resave = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: sched, p_source: 'test' });
const offCount = await a.from('camp_offerings').select('id', { count: 'exact', head: true });
check(!resave.error && offCount.count === 8, 'saving the same schedule again changes nothing');
const cSave = await c.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: sched, p_source: 'test' });
check(!!cSave.error, 'a pending leader cannot change the camp schedule');
const anonSave = await anon.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: sched, p_source: 'test' });
check(!!anonSave.error, 'the public cannot change the camp schedule');
const offs = (await a.from('camp_offerings').select('id, days, camp_badges(name), camp_periods(sort)')).data;
const off = (name, sort, days = 'all') => offs.find((o) => o.camp_badges.name === name && o.camp_periods.sort === sort && o.days === days).id;

const wrongTok = await anon.rpc('public_camp_family', { p_token: 'x'.repeat(32) });
check(!wrongTok.error && wrongTok.data === null, 'a wrong camp page link shows nothing');
const page = await anon.rpc('public_camp_family', { p_token: tokenA });
check(!page.error && page.data.periods.length === 4 && page.data.badges.length === 6 && page.data.paid_in_full === true, 'a family sees their camp page with the schedule');
const pageText = JSON.stringify(page.data);
check(!pageText.includes('Pat Parent') && !pageText.includes('pat@example.com') && !pageText.includes(tokenA), 'the camp page never shows parent contacts or links');

// A second scout, not paid yet, picks before paying.
const campSu2 = await anon.rpc('public_signup', { p_code: campEv.data.public_code, p_scout_ids: [scoutB], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
const reg2 = campSu2.data.registration_ids[0];
const tokenB = (await admin.from('camp_scouts').select('family_token').eq('registration_id', reg2).single()).data.family_token;
const early = await anon.rpc('public_camp_pick', { p_token: tokenB, p_offering: off('Swimming', 1) });
check(!early.error && early.data.picks.length === 1 && early.data.paid_in_full === false, 'a family can pick badges before paying in full');
const fam = await admin.from('camp_picks').select('by_family, changed_by').eq('registration_id', reg2).single();
check(fam.data?.by_family === true && fam.data?.changed_by === null, 'a family pick is marked as made by the family');
await anon.rpc('public_camp_unpick', { p_token: tokenA, p_pick: early.data.picks[0].id });
const stillB = await admin.from('camp_picks').select('id').eq('registration_id', reg2);
check(stillB.data?.length === 1, "one family's link can't remove another scout's pick");

const p1 = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Lifesaving', 2) });
check(!p1.error && p1.data.picks.length === 1, 'a family picks a two-period badge');
const p2 = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Archery', 3) });
const names2 = p2.data?.picks.map((k) => offs.find((o) => o.id === k.offering_id).camp_badges.name);
check(!p2.error && names2.length === 1 && names2[0] === 'Archery', 'picking a class in the second period of a two-period badge replaces it');
await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Fingerprinting', 3, 'mon_tue') });
const p3 = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Pulp and Paper', 3, 'wed_thu') });
check(!p3.error && p3.data.picks.length === 2, 'Mon/Tue and Wed/Thu classes can share a period');
const p4 = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Swimming', 1) });
const p5 = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Basketry', 4, 'mon_tue') });
check(!p4.error && !p5.error && p5.data.picks.length === 4, 'a family picks a badge for each period');
const clashPick = await a.from('camp_picks').insert({ registration_id: campReg, offering_id: off('Archery', 1) });
check(!!clashPick.error && /already taken/.test(clashPick.error.message), 'two classes at the same time are refused');
const otherCamp = await a.from('camp_picks').insert({ registration_id: oldCampReg.data.id, offering_id: off('Archery', 1) });
check(!!otherCamp.error, "a pick must be a class at the scout's own camp");

const swimPick = p5.data.picks.find((k) => k.offering_id === off('Swimming', 1)).id;
const gotIn = await a.from('camp_picks').update({ status: 'got_in' }).eq('id', swimPick).select('status, by_family, changed_by').single();
check(!gotIn.error && gotIn.data.status === 'got_in' && gotIn.data.by_family === false && gotIn.data.changed_by === me1.id, 'a leader marks Got in, and the pick records which leader');
const lockedPick = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Archery', 1) });
check(!!lockedPick.error && /registered/.test(lockedPick.error.message), "a family can't replace a class that got in");
await anon.rpc('public_camp_unpick', { p_token: tokenA, p_pick: swimPick });
const kept = await admin.from('camp_picks').select('status').eq('id', swimPick).single();
check(kept.data?.status === 'got_in', "a family can't remove a class that got in");
const waitPick = p5.data.picks.find((k) => k.offering_id === off('Fingerprinting', 3, 'mon_tue')).id;
await a.from('camp_picks').update({ status: 'waitlist' }).eq('id', waitPick);
await anon.rpc('public_camp_unpick', { p_token: tokenA, p_pick: waitPick });
check((await admin.from('camp_picks').select('id').eq('id', waitPick)).data?.length === 1, "a family can't remove a waitlisted class");

const bask = p5.data.picks.find((k) => k.offering_id === off('Basketry', 4, 'mon_tue')).id;
await a.from('camp_picks').update({ status: 'full' }).eq('id', bask);
await a.from('camps').update({ picks_due: '2020-01-01' }).eq('event_id', campEv.data.id);
const late = await anon.rpc('public_camp_pick', { p_token: tokenB, p_offering: off('Archery', 3) });
check(!!late.error && /closed/.test(late.error.message), 'after the picks-due date families cannot make new picks');
const redo = await anon.rpc('public_camp_pick', { p_token: tokenA, p_offering: off('Basketry', 4, 'wed_thu') });
check(!redo.error && redo.data.picks.some((k) => k.status === 'full') && redo.data.picks.some((k) => k.offering_id === off('Basketry', 4, 'wed_thu') && k.status === 'picked'), 'a full class reopens that time, even after the due date, and stays listed');
await a.from('camps').update({ picks_due: null, badges_open_on: '2099-01-01' }).eq('event_id', campEv.data.id);
const notOpen = await anon.rpc('public_camp_pick', { p_token: tokenB, p_offering: off('Archery', 3) });
check(!!notOpen.error && /open on/.test(notOpen.error.message), 'families cannot pick before badge picks open');
await a.from('camps').update({ badges_open_on: null }).eq('event_id', campEv.data.id);

const lp = await a.rpc('camp_pick', { p_registration: reg2, p_offering: off('Lifesaving', 2) });
const lpRow = await admin.from('camp_picks').select('by_family').eq('id', lp.data).single();
check(!lp.error && lpRow.data?.by_family === false, 'a leader can pick a class for a family');
const cPick = await c.rpc('camp_pick', { p_registration: reg2, p_offering: off('Archery', 3) });
check(!!cPick.error, 'a pending leader cannot pick classes');
for (const t of ['camp_periods', 'camp_badges', 'camp_offerings', 'camp_picks']) {
  const r = await anon.from(t).select('*');
  check(!!r.error || (r.data ?? []).length === 0, `the public cannot read ${t}`);
  const rc = await c.from(t).select('*');
  check(!rc.error && rc.data.length === 0, `a pending leader cannot read ${t}`);
}
const cStatus = await c.from('camp_picks').update({ status: 'got_in' }).eq('id', bask).select();
check(!cStatus.error && cStatus.data.length === 0, 'a pending leader cannot mark picks');

const dropPicked = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: { ...sched, badges: sched.badges.filter((b) => b.name !== 'Swimming') }, p_source: 'test' });
check(!!dropPicked.error && /already picked/.test(dropPicked.error.message) && /Swimming/.test(dropPicked.error.message), "a class scouts picked can't be removed from the schedule");
const shorter = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: { ...sched, badges: sched.badges.map((b) => b.name === 'Lifesaving' ? { ...b, offerings: [{ period: 2, span: 1, days: 'all' }] } : b) }, p_source: 'test' });
check(!!shorter.error, "a picked two-period class can't be cut to one period");
const addBadge = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: { ...sched, badges: [...sched.badges, { name: 'Geology', offerings: [{ period: 4, span: 1, days: 'all' }] }] }, p_source: 'test' });
const pickKept = await admin.from('camp_picks').select('id').eq('id', swimPick);
check(!addBadge.error && pickKept.data?.length === 1, 'adding a badge to the schedule keeps everyone\'s picks');
const lastSpan = await a.rpc('save_camp_schedule', { p_event: campEv.data.id, p_schedule: { periods: sched.periods, badges: [{ name: 'Bad', offerings: [{ period: 4, span: 2, days: 'all' }] }] }, p_source: 'test' });
check(!!lastSpan.error, "a two-period class can't start in the last period");

const logAll = await admin.from('activity_log').select('details');
check(!JSON.stringify(logAll.data).includes(tokenA) && !JSON.stringify(logAll.data).includes(tokenB), 'the activity log never keeps camp page links');
const backupT = await admin.from('camp_picks').select('*').limit(1);
check(!backupT.error, 'the backup can read camp picks');
const badType = await a.from('events').insert({ title: 'Bad', event_type: 'party', starts_on: '2030-01-01', ends_on: '2030-01-01' });
check(!!badType.error, 'event type must be one of the known types');

const bAdd = await b.from('advancements').insert({ scout_id: scoutB, rank: 'Life' }).select().single();
await b.from('advancements').update({ stage: 'board', conference_on: '2026-12-10' }).eq('id', bAdd.data.id);
// Admins can set other leaders' days; leaders only their own
const dnEv = await a.from('events').insert({ title: 'Camp D/N test', starts_on: '2030-07-01', ends_on: '2030-07-02' }).select().single();
const dnParts = await a.from('event_parts').insert([{ event_id: dnEv.data.id, label: 'Mon 7/1 day', sort: 1 }, { event_id: dnEv.data.id, label: 'Mon 7/1 night', sort: 2 }]).select();
const otherPart = await a.from('event_parts').insert({ event_id: ev2.data.id, label: 'Other trip part', sort: 9 }).select().single();
const forB = await a.from('adult_signups').insert({ event_id: dnEv.data.id, account_id: me2.id }).select().single();
check(!forB.error, 'an admin signs up another leader for an event');
const forBParts = await a.from('adult_signup_parts').insert(dnParts.data.map((x) => ({ adult_signup_id: forB.data.id, event_part_id: x.id })));
check(!forBParts.error, "an admin sets another leader's days and nights");
const wrongPart = await a.from('adult_signup_parts').insert({ adult_signup_id: forB.data.id, event_part_id: otherPart.data.id });
check(!!wrongPart.error, "an admin can't add a part from another event");
const forPending = await a.from('adult_signups').insert({ event_id: dnEv.data.id, account_id: r3.data.user.id });
check(!!forPending.error, "an admin can't sign up a pending account");
const mine1 = await a.from('adult_signups').insert({ event_id: dnEv.data.id, account_id: me1.id }).select().single();
const bForA = await b.from('adult_signups').insert({ event_id: dnEv.data.id, account_id: me1.id });
check(!!bForA.error, "a leader can't sign up someone else");
const bPartsA = await b.from('adult_signup_parts').insert({ adult_signup_id: mine1.data.id, event_part_id: dnParts.data[0].id });
check(!!bPartsA.error, "a leader can't change another leader's days");
const bDelA = await b.from('adult_signups').delete().eq('id', mine1.data.id).select();
check((bDelA.data ?? []).length === 0, "a leader can't remove another leader");
const ownWrong = await a.from('adult_signup_parts').insert({ adult_signup_id: mine1.data.id, event_part_id: otherPart.data.id });
check(!!ownWrong.error, "a leader's own sign-up can't get a part from another event");
const moveSignup = await a.from('adult_signups').update({ event_id: ev2.data.id }).eq('id', forB.data.id).select();
check(!!moveSignup.error || (moveSignup.data ?? []).length === 0, "a sign-up can't be moved to another event");
const ownOk = await a.from('adult_signup_parts').insert({ adult_signup_id: mine1.data.id, event_part_id: dnParts.data[1].id });
check(!ownOk.error, 'a leader still sets their own days');
const aDelB = await a.from('adult_signups').delete().eq('id', forB.data.id).select();
check(aDelB.data?.length === 1, 'an admin can take another leader off');

const delLeader = await admin.auth.admin.deleteUser(me2.id);
const afterDel = await admin.from('advancements').select('created_by, conference_by').eq('id', bAdd.data.id).single();
check(!delLeader.error && afterDel.data.created_by === null && afterDel.data.conference_by === null, 'a leader who marked steps can still be removed; their name is cleared');

// Hardening: helpers aren't callable by the public; the public pages still are
for (const [fn, args] of [['is_admin', {}], ['is_leader', {}], ['camp_token', {}], ['random_code', { len: 10 }], ['log_change', {}], ['troop_today', {}], ['login_begin', { p_email: 'x@example.com', p_ip: '1.2.3.4' }], ['login_ok', { p_email: 'x@example.com' }]]) {
  const r = await anon.rpc(fn, args);
  check(!!r.error, `the public can't call ${fn}`);
}
const leaderNote = await a.rpc('login_ok', { p_email: 'first@example.com' });
check(!!leaderNote.error, "a leader can't call the wrong-password counter");
check(!(await anon.rpc('public_upcoming')).error, 'the public can still call public_upcoming');
check((await a.rpc('is_admin')).data === true, 'leaders still use is_admin');

// Wrong-password limit (the server calls these with the service key)
const begin = async (email, ip) => (await admin.rpc('login_begin', { p_email: email, p_ip: ip })).data;
let allowed = 0;
for (let i = 0; i < 5; i++) if (await begin('Guess@Example.com', '203.0.113.7')) allowed++;
check(allowed === 5, 'five tries are allowed');
check((await begin('guess@example.com ', '203.0.113.7')) === false, 'the sixth try for that email from that address is blocked');
check((await begin('guess@example.com', '198.51.100.9')) === true, 'the same email from another address is not blocked');
await admin.rpc('login_ok', { p_email: 'GUESS@example.com' });
check((await begin('guess@example.com', '203.0.113.7')) === true, 'a right password clears the block');
let ipAllowed = 0;
for (let i = 0; i < 35; i++) if (await begin(`random${i}@example.com`, '192.0.2.50')) ipAllowed++;
check(ipAllowed === 30, 'one address gets at most 30 tries in 15 minutes');
const failRows = await admin.from('login_failures').select('ip_hash').limit(1);
check(failRows.data?.[0]?.ip_hash?.length === 64 && !JSON.stringify(failRows.data).includes('203.0.113'), 'addresses are stored only as hashes');

// Spam limits on the parent link
const spamEv = await a.from('events').insert({ title: 'Spam test', starts_on: '2030-03-01', ends_on: '2030-03-02', cost_cents: 1000 }).select().single();
let typedOk = 0;
for (let i = 0; i < 20; i++) {
  const r = await anon.rpc('public_signup', { p_code: spamEv.data.public_code, p_scout_ids: [], p_typed_name: `Typed ${i}`, p_parent_name: null, p_parent_contact: null });
  if (!r.error) typedOk++;
}
check(typedOk === 20, '20 typed-in sign-ups an hour are allowed');
const typed21 = await anon.rpc('public_signup', { p_code: spamEv.data.public_code, p_scout_ids: [], p_typed_name: 'Typed 21', p_parent_name: null, p_parent_contact: null });
check(/Too many sign-ups/.test(typed21.error?.message ?? ''), 'the 21st typed-in sign-up in an hour is refused');
const byLeader = await a.from('registrations').insert({ event_id: spamEv.data.id, typed_name: 'Added by a leader', source: 'leader' });
check(!byLeader.error, 'leaders can still add scouts after the limit');
const regRows = await admin.from('registrations').insert(Array.from({ length: 41 }, (_, i) => ({ event_id: spamEv.data.id, typed_name: `Pay ${i}`, source: 'leader' }))).select('id');
const allRegs = (await admin.from('registrations').select('id').eq('event_id', spamEv.data.id)).data.map((r) => r.id);
let payOk = 0, payErr = '';
for (const id of allRegs.slice(0, 61)) {
  const r = await admin.from('payments').insert({ registration_id: id, amount_cents: 1000, method: 'venmo', status: 'reported', entered_by: 'parent' });
  if (!r.error) payOk++; else payErr = r.error.message;
}
check(!regRows.error && payOk === 60 && /Too many payment reports/.test(payErr), 'the 61st parent payment report in an hour for a trip is refused');
const leaderPay = await admin.from('payments').insert({ registration_id: allRegs[61], amount_cents: 1000, method: 'cash', status: 'confirmed', entered_by: 'leader' });
check(!leaderPay.error, 'leaders can still record payments after the limit');
const review = await a.from('payments').update({ status: 'confirmed', confirmed_at: new Date().toISOString() }).eq('registration_id', allRegs[0]).select();
check(!review.error && review.data?.length === 1, 'leaders can still confirm a parent report after the limit');
const smallEv = await a.from('events').insert({ title: 'Small trip', starts_on: '2030-04-01', ends_on: '2030-04-02', cost_cents: 1000 }).select().single();
const smallSu = await anon.rpc('public_signup', { p_code: smallEv.data.public_code, p_scout_ids: [], p_typed_name: 'Small One', p_parent_name: null, p_parent_contact: null });
const rep1 = await anon.rpc('public_report_payment', { p_code: smallEv.data.public_code, p_registration_ids: smallSu.data.registration_ids, p_scout_ids: null, p_method: 'venmo', p_note: null });
const rep2 = await anon.rpc('public_report_payment', { p_code: smallEv.data.public_code, p_registration_ids: smallSu.data.registration_ids, p_scout_ids: null, p_method: 'zelle', p_note: 'again' });
check(!rep1.error && /just reported/.test(rep2.error?.message ?? ''), 'a parent can\'t re-report the same payment again right away');

// Troop fees
const [f_alex, f_ben] = ins.data;
const f_cara = (await a.from('scouts').insert({ first_name: 'Cara', last_name: 'Diaz', patrol: 'Eagle' }).select().single()).data;
const f_fs = await a.from('fee_seasons').insert({ name: '2030–31 Troop fee', amount_cents: 5000, starts_on: '2030-09-01', ends_on: '2031-06-30', due_on: '2099-10-01' }).select().single();
check(!f_fs.error && /^[A-Za-z0-9]{10}$/.test(f_fs.data?.public_code ?? ''), 'a leader starts a fee season with a link code');
const f_fcode = f_fs.data.public_code;
const f_fs2 = await a.from('fee_seasons').insert({ name: 'Second', amount_cents: 5000, starts_on: '2030-09-01', ends_on: '2031-06-30', due_on: '2030-10-01' });
check(f_fs2.error?.code === '23505', 'only one fee season can be open at a time');
const f_anonSeasons = await anon.from('fee_seasons').select('*');
const f_anonFees = await anon.from('fee_scouts').select('*');
check((f_anonSeasons.data ?? []).length === 0 && (f_anonFees.data ?? []).length === 0, 'the public cannot read the fee tables');
const f_pendingFees = await b.from('fee_seasons').select('*');
check((f_pendingFees.data ?? []).length === 0, 'a pending account cannot read fee seasons');
const f_pf = await anon.rpc('public_fee', { p_code: f_fcode });
check(f_pf.data?.state === 'open' && f_pf.data?.amount_cents === 5000 && f_pf.data?.scouts?.length >= 3 && f_pf.data.scouts.every((x) => Object.keys(x).sort().join() === 'display_name,id,patrol'), 'the fee page lists scouts by name only, with no statuses');
const f_waive = await a.from('fee_scouts').upsert({ season_id: f_fs.data.id, scout_id: f_ben.id, waived: true, waive_note: 'hardship, talked to mom' });
check(!f_waive.error, 'a leader waives a scout\'s fee with a private note');
const f_st1 = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_alex.id, f_ben.id] });
const f_stOf = (rows, id) => (rows ?? []).find((x) => x.id === id);
check(f_stOf(f_st1.data, f_alex.id)?.state === 'due' && f_stOf(f_st1.data, f_ben.id)?.state === 'done' && !/f_waive|hardship/i.test(JSON.stringify(f_st1.data)), 'a parent sees due or all set, never the waiver');
const f_fr1 = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_alex.id, f_ben.id], p_method: 'venmo', p_note: 'both kids' });
check(!f_fr1.error && f_fr1.data?.count === 1 && f_fr1.data?.amount_cents === 5000, 'a report covers the scouts who owe and skips a waived one');
const f_st2 = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_alex.id] });
check(f_stOf(f_st2.data, f_alex.id)?.state === 'reported', 'a reported fee shows as reported');
const f_fr2 = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_alex.id], p_method: 'zelle', p_note: null });
check(!f_fr2.error && f_fr2.data?.count === 0, 'reporting the same fee again doesn\'t report it twice');
const f_feeDirect = await anon.from('fee_scouts').update({ pay_status: 'confirmed' }).eq('scout_id', f_alex.id).select();
check((f_feeDirect.data ?? []).length === 0, 'the public cannot mark a fee paid');
const f_conf = await a.from('fee_scouts').update({ pay_status: 'confirmed', confirmed_by: me1.id, confirmed_at: new Date().toISOString() }).eq('season_id', f_fs.data.id).eq('scout_id', f_alex.id).select();
check(!f_conf.error && f_conf.data?.length === 1, 'a leader confirms a parent\'s report');
const f_st3 = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_alex.id] });
const f_fr3 = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_alex.id], p_method: 'cash', p_note: null });
check(f_stOf(f_st3.data, f_alex.id)?.state === 'done' && f_stOf(f_st3.data, f_alex.id)?.amount_cents === 0 && f_fr3.data?.count === 0, 'a confirmed fee shows as all set, like a waived one, and can\'t be reported again');
const f_kept = await a.from('fee_scouts').select('paid_cents').eq('season_id', f_fs.data.id).eq('scout_id', f_alex.id).single();
await a.from('fee_seasons').update({ amount_cents: 6000 }).eq('id', f_fs.data.id);
const f_kept2 = await a.from('fee_scouts').select('paid_cents').eq('season_id', f_fs.data.id).eq('scout_id', f_alex.id).single();
check(f_kept.data?.paid_cents === 5000 && f_kept2.data?.paid_cents === 5000, 'a payment keeps its amount when the season fee changes later');
const f_waivePaid = await a.from('fee_scouts').update({ waived: true }).eq('season_id', f_fs.data.id).eq('scout_id', f_alex.id);
check(/Remove the payment/.test(f_waivePaid.error?.message ?? ''), 'a fee with a payment can\'t be waived');
const f_dan = (await a.from('scouts').insert({ first_name: 'Dan', last_name: 'Ortiz' }).select().single()).data;
const f_eve = (await a.from('scouts').insert({ first_name: 'Eve', last_name: 'Ortiz' }).select().single()).data;
const f_sib1 = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_dan.id], p_method: 'venmo', p_note: null });
const f_sib2 = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_dan.id, f_eve.id], p_method: 'venmo', p_note: null });
check(!f_sib1.error && !f_sib2.error && f_sib2.data?.count === 1, 'a sibling reported a minute ago doesn\'t block reporting the other');
const f_amt = await a.from('fee_scouts').upsert({ season_id: f_fs.data.id, scout_id: f_cara.id, amount_cents: 2500 });
const f_st4 = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_cara.id] });
check(!f_amt.error && f_stOf(f_st4.data, f_cara.id)?.amount_cents === 2500, 'a leader sets a different amount for one scout');
await a.from('fee_seasons').update({ due_on: '2020-10-01' }).eq('id', f_fs.data.id);
const f_st5 = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_cara.id] });
check(f_stOf(f_st5.data, f_cara.id)?.state === 'overdue', 'an unpaid fee shows as overdue after the due date');
const f_many = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_alex.id, f_ben.id, f_cara.id, ...Array.from({ length: 10 }, () => crypto.randomUUID())] });
check(!f_many.error && (f_many.data ?? []).length === 3, 'status only returns real active scouts');
await a.from('fee_seasons').update({ status: 'closed' }).eq('id', f_fs.data.id);
const f_pfClosed = await anon.rpc('public_fee', { p_code: f_fcode });
const f_frClosed = await anon.rpc('public_fee_report', { p_code: f_fcode, p_scout_ids: [f_cara.id], p_method: 'cash', p_note: null });
const f_stClosed = await anon.rpc('public_fee_status', { p_code: f_fcode, p_scout_ids: [f_cara.id] });
check(f_pfClosed.data?.state === 'closed' && f_pfClosed.data?.scouts?.length === 0 && /closed/.test(f_frClosed.error?.message ?? '') && (f_stClosed.data ?? []).length === 0, 'a closed season shows no scouts and refuses reports');
const f_bad = await anon.rpc('public_fee', { p_code: 'nope000000' });
check(f_bad.data === null, 'an unknown fee link shows nothing');
const f_fsSpam = await a.from('fee_seasons').insert({ name: 'Spam season', amount_cents: 1000, starts_on: '2031-09-01', ends_on: '2032-06-30', due_on: '2031-10-01' }).select().single();
const f_spamScouts = (await admin.from('scouts').insert(Array.from({ length: 61 }, (_, i) => ({ first_name: 'Fee', last_name: `Spam${i}`, active: false }))).select('id')).data;
let feeOk = 0, feeErr = '';
for (const sc0 of f_spamScouts) {
  const r = await admin.from('fee_scouts').insert({ season_id: f_fsSpam.data.id, scout_id: sc0.id, method: 'venmo', pay_status: 'reported', entered_by: 'parent', reported_at: new Date().toISOString() });
  if (!r.error) feeOk++; else feeErr = r.error.message;
}
check(feeOk === 60 && /Too many payment reports/.test(feeErr), 'the 61st parent fee report in an hour is refused');
const f_feeLeader = await a.from('fee_scouts').insert({ season_id: f_fsSpam.data.id, scout_id: f_cara.id, method: 'cash', pay_status: 'confirmed', entered_by: 'leader', reported_at: new Date().toISOString() });
check(!f_feeLeader.error, 'leaders can still record fees after the limit');
const f_anonExec = await anon.rpc('fee_state', {});
check(!!f_anonExec.error, 'the public cannot call fee_state');

// Costs paid somewhere else, and times
const o_ev = await a.from('events').insert({ title: 'Hockey night', starts_on: '2030-01-23', ends_on: '2030-01-23', cost_cents: 0, outside_cents: 1400, outside_payee: 'At the box office', starts_at: '19:00', ends_at: '21:30' }).select().single();
check(!o_ev.error, 'a leader creates a one-night trip with a cost paid at the door');
const o_pe = await anon.rpc('public_event', { p_code: o_ev.data?.public_code });
check(o_pe.data?.outside_cents === 1400 && o_pe.data?.outside_payee === 'At the box office' && o_pe.data?.starts_at === '19:00' && o_pe.data?.ends_at === '21:30' && o_pe.data?.cost_cents === 0, 'the trip page shows the outside cost and the times');
const o_http = await a.from('events').insert({ title: 'Bad link', starts_on: '2030-02-01', ends_on: '2030-02-01', outside_cents: 4000, outside_payee: 'Council', outside_url: 'http://example.com' });
check(!!o_http.error, 'an outside cost link must be https');
const o_nopayee = await a.from('events').insert({ title: 'No payee', starts_on: '2030-02-01', ends_on: '2030-02-01', outside_cents: 4000 });
check(!!o_nopayee.error, 'an outside cost needs to say where it is paid');
const o_backwards = await a.from('events').insert({ title: 'Backwards', starts_on: '2030-02-01', ends_on: '2030-02-01', starts_at: '19:00', ends_at: '18:00' });
check(!!o_backwards.error, 'a one-day trip can\'t end before it starts');
const o_overnight = await a.from('events').insert({ title: 'Overnight', starts_on: '2030-02-01', ends_on: '2030-02-02', starts_at: '19:00', ends_at: '09:00' });
check(!o_overnight.error, 'a two-day trip can end earlier in the day than it started');

// Family members coming along
const g_ev = await a.from('events').insert({ title: 'Game night', starts_on: '2030-03-01', ends_on: '2030-03-01', guests_allowed: true }).select().single();
const g_scouts = (await a.from('scouts').insert([{ first_name: 'Gina', last_name: 'Gold' }, { first_name: 'Gus', last_name: 'Gold' }]).select()).data;
const g_su = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: g_scouts.map((x) => x.id), p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 3 });
const g_rows = (await a.from('registrations').select('guests').eq('event_id', g_ev.data.id)).data ?? [];
check(!g_su.error && g_su.data?.guests === 3 && g_rows.reduce((n, r) => n + r.guests, 0) === 3, 'siblings signed up together count their family members once');
const g_pe = await anon.rpc('public_event', { p_code: g_ev.data.public_code });
check(g_pe.data?.guests_allowed === true, 'the trip page knows family members can come');
const g_again = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [g_scouts[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 3 });
const g_again0 = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [g_scouts[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
const g_rows1 = (await a.from('registrations').select('guests').eq('event_id', g_ev.data.id)).data ?? [];
check(!g_again.error && !g_again0.error && g_again.data?.guests === 0 && g_again.data?.guests_existing === 3 && g_rows1.reduce((n, r) => n + r.guests, 0) === 3, 'signing up a sibling again neither doubles nor changes the family count');
const g_big = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [], p_typed_name: 'Gwen Gold', p_parent_name: null, p_parent_contact: null, p_guests: 99 });
const g_rows2 = (await a.from('registrations').select('guests').eq('event_id', g_ev.data.id)).data ?? [];
check(!g_big.error && g_big.data?.guests === 10 && g_rows2.reduce((n, r) => n + r.guests, 0) === 13, 'at most 10 family members per sign-up');
const g_off = await a.from('events').insert({ title: 'Campout, no family', starts_on: '2030-03-08', ends_on: '2030-03-09' }).select().single();
const g_su2 = await anon.rpc('public_signup', { p_code: g_off.data.public_code, p_scout_ids: [g_scouts[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 4 });
const g_rows3 = (await a.from('registrations').select('guests').eq('event_id', g_off.data.id)).data ?? [];
check(!g_su2.error && g_su2.data?.guests === 0 && g_rows3.every((r) => r.guests === 0), 'family members are ignored on trips that don\'t allow them');
const g_old = await anon.rpc('public_signup', { p_code: g_off.data.public_code, p_scout_ids: [g_scouts[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
check(!g_old.error, 'sign-ups without a family count still work');
const g_anonUpd = await anon.from('registrations').update({ guests: 5 }).eq('event_id', g_ev.data.id).select();
check((g_anonUpd.data ?? []).length === 0, 'the public cannot change family counts');

// Leaders going, from the sign-up link
const l_ev = (await a.from('events').insert({ title: 'Leader hike', starts_on: '2030-04-05', ends_on: '2030-04-06' }).select().single()).data;
await a.from('event_parts').insert([{ event_id: l_ev.id, label: 'Saturday', sort: 0 }, { event_id: l_ev.id, label: 'Saturday night', sort: 1 }]);
const l_list = await anon.rpc('public_trip_leaders', { p_code: l_ev.public_code });
const l_me = (l_list.data ?? []).find((x) => x.name === 'First Admin')?.id;
check(!l_list.error && !!l_me && l_list.data.every((x) => Object.keys(x).sort().join() === 'id,name' && /^[0-9a-f]{24}$/.test(x.id) && x.id !== me1.id), 'the sign-up page lists leader names, without account ids');
const l_su = await anon.rpc('public_signup', { p_code: l_ev.public_code, p_scout_ids: [g_scouts[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: l_me });
const l_rows = (await a.from('adult_signups').select('source, adult_signup_parts(event_part_id)').eq('event_id', l_ev.id).eq('account_id', me1.id)).data ?? [];
check(!l_su.error && l_su.data?.leader_name === 'First Admin' && l_rows.length === 1 && l_rows[0].source === 'link' && l_rows[0].adult_signup_parts.length === 2, 'a leader signs up from the link for the whole trip');
await a.from('adult_signup_parts').delete().eq('adult_signup_id', (await a.from('adult_signups').select('id').eq('event_id', l_ev.id).eq('account_id', me1.id).single()).data.id).eq('event_part_id', (await a.from('event_parts').select('id').eq('event_id', l_ev.id).eq('label', 'Saturday night').single()).data.id);
const l_only = await anon.rpc('public_signup', { p_code: l_ev.public_code, p_scout_ids: [], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: l_me });
const l_rows2 = (await a.from('adult_signups').select('adult_signup_parts(event_part_id)').eq('event_id', l_ev.id)).data ?? [];
check(!l_only.error && l_only.data?.names.length === 0 && l_rows2.length === 1 && l_rows2[0].adult_signup_parts.length === 1, 'a leader can sign up alone, and signing up again keeps their chosen parts');
const l_pub = await anon.rpc('public_event', { p_code: l_ev.public_code });
check(JSON.stringify(l_pub.data?.leaders_going) === JSON.stringify(['First A.']), 'the trip page shows leaders going as first name and initial');
const l_pending = await admin.auth.admin.createUser({ email: 'pending-leader@example.com', password: 'campfire2027', email_confirm: true, user_metadata: { name: 'Pending Person' } });
const l_bad = await anon.rpc('public_signup', { p_code: l_ev.public_code, p_scout_ids: [], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
const l_bad2 = await anon.rpc('public_signup', { p_code: l_ev.public_code, p_scout_ids: [], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: (await admin.rpc('leader_pick', { p_event: l_ev.id, p_account: l_pending.data.user.id })).data ?? 'x' });
check(/leader list/.test(l_bad.error?.message ?? '') && /leader list/.test(l_bad2.error?.message ?? '') && !(l_list.data ?? []).some((x) => x.id === l_pending.data.user.id), 'only active leaders can be picked');
const l_draft = (await a.from('events').insert({ title: 'Draft hike', starts_on: '2030-04-12', ends_on: '2030-04-12', status: 'draft' }).select().single()).data;
const l_dl = await anon.rpc('public_trip_leaders', { p_code: l_draft.public_code });
const l_cl = await anon.rpc('public_trip_leaders', { p_code: campEv.data.public_code });
check(JSON.stringify(l_dl.data) === '[]' && JSON.stringify(l_cl.data) === '[]', 'no leader list for a draft trip or camp');
const l_camp = await anon.rpc('public_signup', { p_code: campEv.data.public_code, p_scout_ids: [], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: l_me });
const l_other = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_leader: l_me });
check(/leader list/.test(l_other.error?.message ?? ''), 'a leader pick from one trip does not work on another');
check(!!l_camp.error, 'camp ignores the leader option');
// Fixing a forgotten family count by signing up again
const h_sc = (await a.from('scouts').insert([{ first_name: 'Hana', last_name: 'Hill' }, { first_name: 'Hugo', last_name: 'Hill' }, { first_name: 'Hal', last_name: 'Hill' }]).select()).data;
await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [h_sc[0].id, h_sc[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null });
const hTotal = async () => ((await a.from('registrations').select('guests').eq('event_id', g_ev.data.id).in('scout_id', h_sc.map((x) => x.id))).data ?? []).reduce((n, r) => n + r.guests, 0);
const h_fix = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [h_sc[1].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 2 });
check(!h_fix.error && h_fix.data?.guests_updated === true && (await hTotal()) === 2, 'a family that forgot can add their count by signing up again');
const h_mix = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [h_sc[0].id, h_sc[2].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 2 });
check(!h_mix.error && h_mix.data?.guests_existing === 2 && (await hTotal()) === 2, 'adding a new sibling with an already-counted one doesn\'t double the count');
const h_wipe = await anon.rpc('public_signup', { p_code: g_ev.data.public_code, p_scout_ids: [h_sc[0].id], p_typed_name: null, p_parent_name: null, p_parent_contact: null, p_guests: 1 });
check(!h_wipe.error && (await hTotal()) === 2, 'the link can\'t change a family count once given');

console.log(failures ? `\n${failures} FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
