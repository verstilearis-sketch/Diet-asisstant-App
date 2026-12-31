import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestHealthyAdditions, groupedHealthyAdditions,
  defaultHealthyAdditionIds, healthyAdditionBoost, drinkRegionForLocation,
} from '../src/lib/healthy-additions.ts';
import {
  waterGap, reminderTimes, googleCalendarWaterLink, buildWaterIcs,
  formatWater, litersToGlasses, glassesToLiters, parseWaterUnit,
} from '../src/lib/water.ts';
import { ensureMicPermission, classifyMicError } from '../src/lib/mic-permission.ts';
import {
  moodAverage, legacyMoodFromParts, withMoodPart, moodGrid,
  moodPartForHour, moodStats,
} from '../src/lib/mood.ts';
import {
  upcomingOccasions, occasionToConfirm, confirmPrompt,
  thanksgivingDate, easterDate,
} from '../src/lib/occasions.ts';
import { buildWrapped, isLoggedDay } from '../src/lib/milestones.ts';

const base = { dietaryRestrictions: [], allergies: [], foodsToAvoid: '' };

test('healthy additions: goal shapes the cards', () => {
  const lose = suggestHealthyAdditions({ ...base, goal: 'lose_weight' }).map((a) => a.id);
  assert.ok(lose.includes('salads') && lose.includes('fruits'));
  const gain = suggestHealthyAdditions({ ...base, goal: 'gain_weight' }).map((a) => a.id);
  assert.ok(gain.includes('chicken') && gain.includes('paneer'));
  assert.ok(defaultHealthyAdditionIds({ ...base, goal: 'gain_weight' }).includes('chicken'));
});

test('healthy additions: diet and allergy filters always apply', () => {
  const veg = groupedHealthyAdditions({ ...base, goal: 'gain_weight', dietaryRestrictions: ['Vegetarian'] })
    .flatMap((g) => g.additions.map((a) => a.id));
  assert.ok(!veg.includes('chicken') && !veg.includes('eggs') && !veg.includes('fish'));
  assert.ok(veg.includes('paneer'));

  const vegan = groupedHealthyAdditions({ ...base, goal: 'gain_weight', dietaryRestrictions: ['Vegan'] })
    .flatMap((g) => g.additions.map((a) => a.id));
  assert.ok(!vegan.includes('paneer') && !vegan.includes('milk') && !vegan.includes('chaas'));
  assert.ok(vegan.includes('soy'));

  const noNuts = groupedHealthyAdditions({ ...base, goal: 'gain_weight', allergies: ['Nuts', 'Peanuts'] })
    .flatMap((g) => g.additions.map((a) => a.id));
  assert.ok(!noNuts.includes('nuts-seeds') && !noNuts.includes('peanut-butter'));

  const noCaffeine = groupedHealthyAdditions({ ...base, goal: 'improve_health', foodsToAvoid: 'caffeine' })
    .flatMap((g) => g.additions.map((a) => a.id));
  assert.ok(!noCaffeine.includes('coffee') && !noCaffeine.includes('green-tea'));
  assert.ok(noCaffeine.includes('herbal-tea'));
  assert.ok(!noCaffeine.includes('infused-water'));
});

test('healthy additions: grouped with drinks, relevant groups flagged', () => {
  const groups = groupedHealthyAdditions({ ...base, goal: 'lose_weight' });
  const drinks = groups.find((g) => g.group === 'Drinks');
  assert.ok(drinks.additions.some((a) => a.id === 'green-tea'));
  assert.ok(drinks.additions.some((a) => a.id === 'kahwa'));
  assert.equal(drinks.relevant, true);
  const coffee = drinks.additions.find((a) => a.id === 'coffee');
  assert.match(coffee.benefit, /late-evening|sleep/i);
});

test('healthy addition boost respects stale selections', () => {
  const profile = { ...base, goal: 'gain_weight', healthyAdditions: ['chicken', 'paneer'] };
  assert.equal(healthyAdditionBoost(profile, 'Grilled chicken bowl'), 0.25);
  assert.equal(healthyAdditionBoost(profile, 'Plain rice'), 0);
  const vegNow = { ...profile, dietaryRestrictions: ['Vegetarian'] };
  assert.equal(healthyAdditionBoost(vegNow, 'Grilled chicken bowl'), 0);
  assert.equal(healthyAdditionBoost(vegNow, 'Paneer tikka'), 0.25);
});

test('drinks: nun chai only for Kashmir, general drinks everywhere', () => {
  const drinksFor = (location, goal = 'maintain') =>
    groupedHealthyAdditions({ ...base, goal, location })
      .find((g) => g.group === 'Drinks').additions.map((a) => a.id);
  const kashmir = drinksFor('Jammu and Kashmir, India');
  assert.ok(kashmir.includes('nun-chai') && kashmir.includes('kahwa'));
  assert.ok(kashmir.indexOf('nun-chai') < kashmir.indexOf('green-tea')); // local first
  for (const loc of [undefined, '', 'Delhi, India', 'London, United Kingdom', 'Somewhere']) {
    const ids = drinksFor(loc);
    assert.ok(!ids.includes('nun-chai'), String(loc));
    assert.ok(ids.includes('green-tea') && ids.includes('herbal-tea') && ids.includes('kahwa'));
  }
  assert.deepEqual(drinkRegionForLocation('Srinagar'), { region: 'north-india', locality: 'kashmir' });
  assert.equal(drinkRegionForLocation('').region, 'global');
});

test('drinks: regional sets follow the selected region', () => {
  const drinksFor = (location) =>
    groupedHealthyAdditions({ ...base, goal: 'maintain', location })
      .find((g) => g.group === 'Drinks').additions.map((a) => a.id);
  const punjab = drinksFor('Punjab, India');
  assert.ok(punjab.includes('chaas') && punjab.includes('lassi') && punjab.includes('masala-chai'));
  assert.ok(!punjab.includes('coconut-water') && !punjab.includes('matcha'));
  const kerala = drinksFor('Kerala, India');
  assert.ok(kerala.includes('coconut-water') && kerala.includes('chaas'));
  assert.ok(!kerala.includes('lassi') && !kerala.includes('nun-chai'));
  assert.ok(drinksFor('Tokyo, Japan').includes('matcha'));
  assert.ok(drinksFor('Istanbul, Turkey').includes('ayran'));
  const global = drinksFor(undefined);
  for (const id of ['chaas', 'lassi', 'masala-chai', 'coconut-water', 'matcha', 'ayran'])
    assert.ok(!global.includes(id), id);
  // caffeine moderation copy preserved on caffeinated regional drinks
  const chai = groupedHealthyAdditions({ ...base, goal: 'maintain', location: 'Punjab, India' })
    .flatMap((g) => g.additions).find((a) => a.id === 'masala-chai');
  assert.match(chai.benefit, /caffeine earlier|sleep/i);
});

test('drinks: saved choice honoured after moving, allergies still win', () => {
  const moved = { ...base, goal: 'maintain', location: 'London, United Kingdom', healthyAdditions: ['nun-chai'] };
  assert.equal(healthyAdditionBoost(moved, 'Nun chai with girda'), 0.25);
  const allergic = { ...moved, allergies: ['Milk'] };
  assert.equal(healthyAdditionBoost(allergic, 'Nun chai with girda'), 0);
  const kashmirNoDairy = groupedHealthyAdditions({
    ...base, goal: 'maintain', location: 'Kashmir', allergies: ['Dairy'],
  }).flatMap((g) => g.additions.map((a) => a.id));
  assert.ok(!kashmirNoDairy.includes('nun-chai') && kashmirNoDairy.includes('kahwa'));
});

test('water gap is kind and concrete', () => {
  const gap = waterGap(4, 2.5);
  assert.equal(gap.usualLiters, 1);
  assert.equal(gap.glassesToAdd, 6);
  assert.match(gap.message, /more glasses/);
  const done = waterGap(10, 2.5);
  assert.equal(done.glassesToAdd, 0);
  assert.match(done.message, /already/);
});

test('water unit toggle converts losslessly at 250ml a glass', () => {
  assert.equal(litersToGlasses(2.5), 10);
  assert.equal(glassesToLiters(10), 2.5);
  assert.equal(formatWater(2.5, 'litres'), '2.5L');
  assert.equal(formatWater(2.5, 'glasses'), '10 glasses');
  assert.equal(formatWater(0.25, 'glasses'), '1 glass');
  assert.equal(parseWaterUnit('glasses'), 'glasses');
  assert.equal(parseWaterUnit(null), 'litres');
});

test('water reminders: times, calendar link and ics', () => {
  const pref = { enabled: true, intervalHours: 2, startHour: 8, endHour: 20, method: 'both' };
  assert.deepEqual(reminderTimes(pref), ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00']);
  const link = googleCalendarWaterLink(pref, new Date(2026, 11, 29));
  assert.match(link, /calendar\.google\.com\/calendar\/render/);
  assert.match(link, /RRULE/);
  const ics = buildWaterIcs(pref, new Date(2026, 11, 29));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 7);
  assert.match(ics, /RRULE:FREQ=DAILY/);
  assert.match(ics, /BEGIN:VALARM/);
});

test('mic permission: granted stops tracks, denied classified', async () => {
  let stopped = 0;
  const granted = await ensureMicPermission({
    getUserMedia: async () => ({ getTracks: () => [{ stop: () => stopped++ }, { stop: () => stopped++ }] }),
  });
  assert.equal(granted, 'granted');
  assert.equal(stopped, 2);

  const denied = await ensureMicPermission({
    getUserMedia: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); },
  });
  assert.equal(denied, 'denied');
  assert.equal(classifyMicError('NotFoundError'), 'unsupported');
  assert.equal(await ensureMicPermission({ getUserMedia: undefined }), 'unsupported');
});

const log = (date, extra = {}) => ({
  date, waterLiters: 0, mealsCompleted: [false, false, false, false, false],
  exerciseDone: false, extraMeals: [], exercises: [], ...extra,
});

test('mood parts average and derive legacy mood', () => {
  const day = log('2026-12-29', { moodByPart: { morning: 2, day: 4, night: 5 } });
  assert.equal(moodAverage(day), 3.7);
  assert.equal(legacyMoodFromParts(day.moodByPart), 'good');
  const updated = withMoodPart(log('2026-12-29'), 'morning', 5);
  assert.equal(updated.mood, 'great');
  assert.equal(withMoodPart(updated, 'morning', null).mood, undefined);
  // legacy-only logs still read
  assert.equal(moodAverage(log('2026-12-28', { mood: 'good' })), 4);
  assert.equal(moodPartForHour(8), 'morning');
  assert.equal(moodPartForHour(14), 'day');
  assert.equal(moodPartForHour(21), 'night');
});

test('mood grid: honest blanks, today marked, parts kept', () => {
  const cells = moodGrid([
    log('2026-12-29', { moodByPart: { morning: 5, night: 3 } }),
    log('2026-12-27', { mood: 'bad' }),
  ], '2026-12-29', 7);
  assert.equal(cells.length, 7);
  assert.equal(cells[6].isToday, true);
  assert.equal(cells[6].average, 4);
  assert.equal(cells[6].emoji, '🙂');
  assert.equal(cells[4].emoji, '😕'); // legacy bad reads as low (2)
  assert.equal(cells[5].average, null);
  assert.equal(cells[5].emoji, null);
});

test('mood counts as a logged day and wrapped stays honest', () => {
  const moodOnly = log('2026-12-29', { moodByPart: { day: 4 } });
  assert.equal(isLoggedDay(moodOnly), true);
  const wrapped = buildWrapped([moodOnly], '2026-12-29', 2.5);
  assert.equal(wrapped.daysLogged, 1);
  assert.equal(wrapped.moodCheckIns, 1);
  assert.equal(wrapped.brightMoodDays, 1);
  assert.equal(wrapped.mealsLogged, 0);
  assert.deepEqual(moodStats([]), { checkIns: 0, brightDays: 0 });
});

test('occasions: thanksgiving and easter rules', () => {
  assert.equal(thanksgivingDate(2026), '2026-11-26');
  assert.equal(thanksgivingDate(2025), '2025-11-27');
  assert.equal(easterDate(2026), '2026-04-05');
});

test('occasions: religion gates offers, expected dates labelled', () => {
  const muslim = upcomingOccasions('Muslim', '2026-02-16', 30);
  const ramadan = muslim.find((o) => o.festivalId === 'ramadan');
  assert.ok(ramadan);
  assert.equal(ramadan.expected, true);
  assert.equal(ramadan.daysUntil, 2);
  assert.match(confirmPrompt(ramadan), /expected date/);
  assert.match(confirmPrompt(ramadan), /fasting/);

  const none = upcomingOccasions('Prefer not to say', '2026-02-16', 365);
  assert.ok(!none.some((o) => o.festivalId === 'ramadan'));
  assert.ok(!none.some((o) => o.festivalId === 'diwali'));
  const unset = upcomingOccasions(undefined, '2026-02-16', 365);
  assert.ok(unset.every((o) => o.festivalId === 'new-year'));

  const christian = upcomingOccasions('Christian', '2026-11-01', 60);
  assert.ok(christian.some((o) => o.festivalId === 'thanksgiving'));
  assert.ok(christian.some((o) => o.festivalId === 'christmas'));
});

test('occasions: confirm-first, decline remembered, no early nagging', () => {
  const pending = occasionToConfirm('Muslim', '2026-02-17', {});
  assert.equal(pending.festivalId, 'ramadan');
  const declined = occasionToConfirm('Muslim', '2026-02-17', { [pending.instanceId]: 'no' });
  assert.equal(declined, null);
  const never = occasionToConfirm('Muslim', '2026-02-17', { [pending.instanceId]: 'never' });
  assert.equal(never, null);
  // a week out is too early to ask
  assert.equal(occasionToConfirm('Muslim', '2026-02-10', {}), null);
});

import {
  coarseCoordinates, requestCoarseLocation, solarTimes, hourInTimezone,
} from '../src/lib/local-time.ts';

test('location: coarse rounding and consent outcomes', async () => {
  assert.deepEqual(coarseCoordinates(34.0837, 74.7973), { lat: 34.1, lng: 74.8 });
  const granted = await requestCoarseLocation({
    getCurrentPosition: (ok) => ok({ coords: { latitude: 34.0837, longitude: 74.7973 } }),
    timezone: () => 'Asia/Kolkata',
  });
  assert.equal(granted.status, 'granted');
  assert.deepEqual(granted.location, { lat: 34.1, lng: 74.8, timezone: 'Asia/Kolkata' });
  const denied = await requestCoarseLocation({
    getCurrentPosition: (_ok, err) => err({ code: 1 }),
  });
  assert.equal(denied.status, 'denied');
  assert.equal((await requestCoarseLocation({ getCurrentPosition: undefined })).status, 'unsupported');
});

test('solar estimates are sane for Srinagar and labelled approximate', () => {
  const winter = solarTimes('2026-12-29', { lat: 34.1, lng: 74.8, timezone: 'Asia/Kolkata' });
  assert.equal(winter.approximate, true);
  // late-December Srinagar: sunrise ~07:35, sunset ~17:25 IST
  assert.match(winter.sunrise, /^07:[0-5]\d$/);
  assert.match(winter.sunset, /^17:[0-5]\d$/);
  assert.ok(winter.sehriEndsApprox < winter.sunrise);
  assert.equal(winter.iftarApprox, winter.sunset);
  const summer = solarTimes('2026-06-21', { lat: 34.1, lng: 74.8, timezone: 'Asia/Kolkata' });
  assert.ok(summer.sunrise < winter.sunrise);
  assert.ok(summer.sunset > winter.sunset);
});

test('local hour follows the stored timezone, not the server', () => {
  const instant = new Date('2026-12-29T02:00:00Z'); // 07:30 IST, 02:00 UTC
  assert.equal(hourInTimezone('Asia/Kolkata', instant), 7);
  assert.equal(hourInTimezone('UTC', instant), 2);
});

import {
  parseUserAgent, shapeSessionRecord, appendSession, buildDataExport, maskIp,
} from '../src/lib/account-data.ts';

test('ua parsing is honest: iphone model stays unknown', () => {
  const iphone = parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  assert.equal(iphone.deviceType, 'phone');
  assert.equal(iphone.os, 'iOS');
  assert.equal(iphone.browser, 'Safari');
  assert.equal(iphone.deviceModel, 'unknown');

  const android = parseUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36');
  assert.equal(android.deviceModel, 'Pixel 8');
  assert.equal(android.browser, 'Chrome');

  const mac = parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36');
  assert.equal(mac.deviceType, 'computer');
  assert.equal(mac.os, 'macOS');
});

test('session records: masked ip, coarse place, retention cap', () => {
  assert.equal(maskIp('203.0.113.87'), '203.0.113.•••');
  const rec = shapeSessionRecord({
    event: 'login', ip: '203.0.113.87, 10.0.0.1',
    city: 'Srinagar', region: 'JK', country: 'IN',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
  });
  assert.equal(rec.place, 'Srinagar, JK, IN');
  assert.equal(rec.ipMasked, '203.0.113.•••');
  let log = [];
  for (let i = 0; i < 60; i++) log = appendSession(log, { ...rec, at: `2026-01-01T00:${String(i).padStart(2, '0')}:00Z` });
  assert.equal(log.length, 50);
  assert.match(log[0].at, /:10:/);
});

test('data export bundle is complete', () => {
  const profile = {
    name: 'Peer', religion: 'Muslim',
    coarseLocation: { lat: 34.1, lng: 74.8, timezone: 'Asia/Kolkata' },
    sessionLog: [{ event: 'login', at: '2026-12-29T00:00:00Z', deviceType: 'phone', deviceModel: 'unknown', browser: 'Safari', os: 'iOS' }],
  };
  const bundle = buildDataExport({
    name: 'Peer', profile, plan: { weeklyPlan: [] },
    dailyLogs: [{ date: '2026-12-29', waterLiters: 1.5, mealsCompleted: [], exerciseDone: false, extraMeals: [], exercises: [], moodByPart: { morning: 4 } }],
  });
  assert.equal(bundle.consents.religion, 'Muslim');
  assert.equal(bundle.sessions.length, 1);
  assert.equal(bundle.dailyLogs[0].moodByPart.morning, 4);
  assert.ok(bundle.exportedAt);
});
