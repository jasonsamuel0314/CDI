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
const cs = await b.from('camp_scouts').insert({ registration_id: campReg, portal_url: portal, link_sent_on: '2030-02-01' }).select().single();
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
await admin.from('camp_scouts').insert({ registration_id: oldCampReg.data.id, portal_url: portal, paid_in_full_on: '2020-05-01' });
const dm5 = await admin.rpc('daily_maintenance');
check(!dm5.error && dm5.data?.portal_links_cleared >= 1, 'daily job reports cleared portal links');
const oldCs = await admin.from('camp_scouts').select('portal_url, paid_in_full_on').eq('registration_id', oldCampReg.data.id).single();
const newCs = await admin.from('camp_scouts').select('portal_url').eq('registration_id', campReg).single();
check(oldCs.data?.portal_url === null && oldCs.data?.paid_in_full_on === '2020-05-01' && newCs.data?.portal_url === portal, 'portal links are cleared 60 days after camp; upcoming camps keep theirs');
const badType = await a.from('events').insert({ title: 'Bad', event_type: 'party', starts_on: '2030-01-01', ends_on: '2030-01-01' });
check(!!badType.error, 'event type must be one of the known types');

const bAdd = await b.from('advancements').insert({ scout_id: scoutB, rank: 'Life' }).select().single();
await b.from('advancements').update({ stage: 'board', conference_on: '2026-12-10' }).eq('id', bAdd.data.id);
const delLeader = await admin.auth.admin.deleteUser(me2.id);
const afterDel = await admin.from('advancements').select('created_by, conference_by').eq('id', bAdd.data.id).single();
check(!delLeader.error && afterDel.data.created_by === null && afterDel.data.conference_by === null, 'a leader who marked steps can still be removed; their name is cleared');

console.log(failures ? `\n${failures} FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
