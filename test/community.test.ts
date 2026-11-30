// TOCB community board: events, "I'm in" with a seat limit, and requests to host something in the space.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { MENU_FILE } from '../src/seed.ts';
import { signPlace } from '../src/qr.ts';

let h: Harness; let owner: string; let waiter: string;
before(async () => {
  h = await start({ menu: MENU_FILE }); owner = await h.login('owner', '482916');
  await h.req('POST', '/api/staff', { cookie: owner, body: { handle: 'priya', name: 'Priya', role: 'waiter', pin: '739264' } });
  waiter = await h.login('priya', '739264');
});
after(async () => { await h.stop(); });
const code = (p: string) => signPlace(p, h.app.config.qrSecret);
const inHours = (n: number) => new Date(Date.now() + n * 3600_000).toISOString();
const dev = (n: number) => `device-${n}-abcdefghijklmnop`;

test('the owner puts an event on the board; guests see it without a table code', async () => {
  const bad = await h.req('POST', '/api/staff/events', { cookie: owner, body: { kind: 'rave', title: 'x', startsAt: inHours(2) } });
  assert.equal(bad.status, 400);
  assert.equal((await h.req('POST', '/api/staff/events', { cookie: waiter, body: { kind: 'music', title: 'Acoustic evening', startsAt: inHours(5) } })).status, 403);
  const e = await h.req('POST', '/api/staff/events', { cookie: owner, body: { kind: 'music', title: 'Acoustic evening with Abel', host: 'Abel', where: 'First floor', startsAt: inHours(5), capacity: 3 } });
  assert.equal(e.status, 200, e.raw);
  await h.req('POST', '/api/staff/events', { cookie: owner, body: { kind: 'takeover', title: 'Kitchen Takeover: Lebanese', startsAt: inHours(30), feeRupees: 650 } });
  await h.req('POST', '/api/staff/events', { cookie: owner, body: { kind: 'talk', title: 'Already over', startsAt: inHours(-6), endsAt: inHours(-4) } });
  const list = (await h.req('GET', '/api/events')).body.events;
  assert.deepEqual(list.map((x: any) => x.title), ['Acoustic evening with Abel', 'Kitchen Takeover: Lebanese']);
  assert.equal(list[1].feePaise, 65000); assert.equal(list[0].where, 'First floor'); assert.equal(list[0].going, 0);
});

test("I'm in: needs a table code, counts seats, never goes past capacity, can be changed or cancelled", async () => {
  const id = (await h.req('GET', '/api/events')).body.events[0].id;
  const rsvp = (d: number, seats: number, t: string | null = code('F01')) => h.req('POST', `/api/events/${id}/rsvp`, { body: { t, device: dev(d), name: 'Lena', seats } });
  assert.equal((await rsvp(1, 2, null)).status, 403);
  assert.equal((await rsvp(1, 2)).body.going, 2);
  assert.equal((await rsvp(1, 1)).body.going, 1);                           // changing my seats replaces them
  // three phones race for the last two places: exactly the seats that fit get in
  const race = await Promise.all([2, 3, 4].map((d) => rsvp(d, 1)));
  assert.equal(race.filter((r) => r.status === 200).length, 2); assert.equal(race.filter((r) => r.status === 409).length, 1);
  const ev = (await h.req('GET', `/api/events?device=${dev(1)}`)).body.events[0];
  assert.equal(ev.going, 3); assert.equal(ev.full, true); assert.equal(ev.mySeats, 1);
  assert.equal((await rsvp(1, 0)).body.going, 2);                           // cancelling frees a place
  assert.equal((await rsvp(5, 7)).status, 400);
  const staff = (await h.req('GET', '/api/staff/events', { cookie: owner })).body.events[0];
  assert.equal(staff.guests.reduce((s: number, g: any) => s + g.seats, 0), 2);
  assert.equal((await h.req('DELETE', `/api/staff/events/${id}`, { cookie: owner })).status, 200);
  assert.equal((await h.req('GET', '/api/events')).body.events.some((x: any) => x.id === id), false);
  assert.equal((await rsvp(6, 1)).status, 404);
});

test('host a workshop here: a request from a table reaches the owner, who accepts or declines it', async () => {
  assert.equal((await h.req('POST', '/api/venue-requests', { body: { t: code('G02'), name: 'Mira', contact: '@mira.sound', kind: 'party' } })).status, 400);
  const r = await h.req('POST', '/api/venue-requests', { body: { t: code('G02'), name: 'Mira', contact: '@mira.sound', kind: 'workshop', wantedOn: '2026-12-20', people: 15, message: 'Sound healing, 90 minutes' } });
  assert.equal(r.status, 200, r.raw);
  const list = (await h.req('GET', '/api/staff/venue-requests', { cookie: owner })).body.requests;
  assert.equal(list[0].name, 'Mira'); assert.equal(list[0].from, 'Ground 2'); assert.equal(list[0].wantedOn, '2026-12-20'); assert.equal(list[0].status, 'new');
  assert.equal((await h.req('PATCH', `/api/staff/venue-requests/${r.body.id}`, { cookie: owner, body: { status: 'accepted' } })).status, 200);
  assert.equal((await h.req('GET', '/api/staff/venue-requests', { cookie: owner })).body.requests[0].status, 'accepted');
  assert.equal((await h.req('GET', '/api/staff/venue-requests', { cookie: waiter })).status, 403);
});
