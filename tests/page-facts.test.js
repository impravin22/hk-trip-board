'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const page = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const textOf = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/**
 * @typedef {{ name: string, note: string }} Place
 * @returns {Place[]} every place on the page, with the text of its Note
 */
function readPlaces() {
  return [...page.matchAll(/<li class="row place"[^>]*>.*<\/li>/g)].map(([row]) => ({
    name: textOf(/<span class="place__name">(.*?)<\/span><span class="place__fact">/.exec(row)[1]),
    note: textOf((/<dt>Note<\/dt><dd>(.*?)<\/dd>/.exec(row) ?? ['', ''])[1]),
  }));
}

/** True when `full` is `short` or begins with it as whole words: "Po Kee" matches "Po Kee", never "Po Keeper". */
const startsWithName = (full, short) => full === short || full.startsWith(`${short} `);

/** The places whose own note says they take no cards. */
const placesWithoutCards = readPlaces().filter((place) => /\b(?:Cash only|No cards)\b/.test(place.note));

test('the page lists its places, and some of them take no cards', () => {
  // Each card sits on one line of the page. If that ever changes, this fails loudly instead of reading no places.
  assert.equal(readPlaces().length, (page.match(/<li class="row place"/g) ?? []).length);
  assert.ok(readPlaces().length >= 40, `only ${readPlaces().length} places were read`);
  assert.ok(placesWithoutCards.length >= 1, 'no place says it takes no cards');
});

test('the to-do note counts the places that take no cards', () => {
  const note = /<p class="todo__note">(\w+) of the places here take no cards\.<\/p>/.exec(page);

  assert.notEqual(note, null, 'the to-do note about cash is missing or worded another way');
  assert.equal(note[1], NUMBER_WORDS[placesWithoutCards.length], `${placesWithoutCards.length} places say they take no cards: ${placesWithoutCards.map((place) => place.name).join(', ')}`);
});

test('the paying answer names exactly the places that take no cards', () => {
  const sentence = /<p>Carry cash\. (.*?) take no cards/.exec(page);

  assert.notEqual(sentence, null, 'the paying answer no longer lists the places that take no cards');
  const named = sentence[1].split(/, | and /).map((name) => name.trim());
  // The answer uses each place's short name: the first words of the name on its card.
  const unnamed = placesWithoutCards.filter((place) => !named.some((name) => startsWithName(place.name, name)));
  const unknown = named.filter((name) => !placesWithoutCards.some((place) => startsWithName(place.name, name)));

  assert.deepEqual(unnamed.map((place) => place.name), [], 'a place that takes no cards is missing from the paying answer');
  assert.deepEqual(unknown, [], 'the paying answer names a place that does not say it takes no cards');
});

test('every stop in the day plan that names a place on a card uses a name from the list', () => {
  const stops = [...page.matchAll(/<p class="sched__what">(.*?)<\/p>/g)].map(([, what]) => textOf(what));
  const names = readPlaces().map((place) => place.name);
  // Stops written as "<something> at <place>". Airports, the hotel and the concert hall are not cards.
  const NOT_CARDS = /^(?:Terminal 1|Oasis Aurum 181|the hotel)$/;
  const namedPlaces = stops.map((stop) => / at (.+)$/.exec(stop)).filter(Boolean).map(([, place]) => place).filter((place) => !NOT_CARDS.test(place));

  assert.ok(namedPlaces.length >= 8, `only ${namedPlaces.length} stops name a place`);
  assert.deepEqual(namedPlaces.filter((place) => !names.some((name) => startsWithName(name, place))), [], 'a stop names a place that has no card');
});

/** Single adult fares by Octopus, in Hong Kong dollars, from the MTR open data read on 1 December 2026. */
const MTR_FARES = new Map([
  ['HKU to Sheung Wan', 4.9],
  ['Sheung Wan to Tin Hau', 5.9],
  ['Tin Hau to Sai Ying Pun', 7.4],
  ['Sai Ying Pun to Wan Chai', 5.9],
  ['Sai Ying Pun to Central', 4.9],
  ['Central to Sai Ying Pun', 4.9],
  ['Central to HKU', 5.9],
  ['HKU to Central', 5.9],
  ['Central to Wan Chai', 4.9],
  ['Tsim Sha Tsui to Jordan', 4.9],
  ['Jordan to Tsim Sha Tsui', 4.9],
  ['Tsim Sha Tsui to HKU', 13.2],
]);
/** HKKF's Monday to Saturday sailings from 1 April 2026, in the hours the plan uses. Each is when the gate closes. */
const LAMMA_OUT = ['09:10', '09:30', '10:10', '11:00', '12:00'];
const LAMMA_BACK = ['13:00', '13:45', '14:30', '15:15', '16:00'];
/** The ferry takes about 27 minutes; the walk to Central station and the train to Wan Chai follow it. */
const LAMMA_TO_WAN_CHAI_MINUTES = 60;
/** Bus 15 takes up to 50 minutes each way; the view and the train on to Sai Ying Pun need an hour. */
const PEAK_ROUND_TRIP_MINUTES = 2 * 50 + 60;
/** The run, a wash, breakfast and the train to the pier. */
const RUN_TO_FERRY_MINUTES = 150;
/** Eternal East at Wing On Centre, by Cityline's kiosk list. */
const KIOSK_OPENS = '09:30';
const KIOSK_CLOSES = '18:30';
/** The standing queue opens four hours before the show and the hall two, when queue numbers stop counting. */
const QUEUE_OPENS = '16:00';
const HALL_OPENS = '18:00';
const QUEUE_MARGIN_MINUTES = 30;
/** 28 minutes on the train, then the walk from the station. */
const TRAIN_TO_QUEUE_MINUTES = 40;
/** A queue and a meal at Kam's, then the MTR to Hong Kong Station. */
const GOOSE_TO_TRAIN_MINUTES = 100;
/** Stops that need no ride: the landing itself, breakfast in the hotel and the flight home. */
const STOPS_WITHOUT_A_RIDE = ['Land at Terminal 1', 'Breakfast at the hotel', 'CX420 leaves for Taipei'];
const HONG_KONG_DAYS = ['thu', 'fri', 'sat', 'sun'];

/**
 * @param {string} time "HH:MM"
 * @returns {number} minutes after midnight
 */
const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/**
 * @typedef {{ day: string, time: string, what: string, note: string, ride: string }} Stop
 * @returns {Stop[]} every stop in the day plan, in page order
 */
function readStops() {
  return [...page.matchAll(/<section class="day" id="day-(\w+)"[\s\S]*?<\/section>/g)].flatMap(([section, day]) =>
    [...section.matchAll(/<li class="row sched__row">.*<\/li>/g)].map(([row]) => {
      const part = (name) => textOf((new RegExp(`class="sched__${name}"[^>]*>(.*?)</(?:p|time)>`).exec(row) ?? ['', ''])[1]);
      return { day, time: part('time'), what: part('what'), note: part('note'), ride: part('go') };
    }));
}

const stops = readStops();

/**
 * @param {string} day the day's id, such as "sat"
 * @param {RegExp} what matches the stop's title
 * @returns {Stop} the only stop on that day whose title matches
 */
function stopOn(day, what) {
  const matches = stops.filter((stop) => stop.day === day && what.test(stop.what));
  assert.equal(matches.length, 1, `${matches.length} stops on ${day} match ${what}`);
  return matches[0];
}

test('every stop in Hong Kong says how to get there, and each day runs in time order', () => {
  assert.equal(stops.length, (page.match(/<li class="row sched__row">/g) ?? []).length);
  const missing = stops.filter((stop) => HONG_KONG_DAYS.includes(stop.day) && stop.ride === '' && !STOPS_WITHOUT_A_RIDE.includes(stop.what));

  assert.deepEqual(missing.map((stop) => `${stop.day} ${stop.time} ${stop.what}`), []);
  for (const day of HONG_KONG_DAYS) {
    const times = stops.filter((stop) => stop.day === day).map((stop) => minutesOf(stop.time));
    assert.ok(times.length > 0, `${day} has no stops`);
    assert.deepEqual(times, [...times].sort((first, second) => first - second), `${day} is out of order`);
  }
});

test('the time a stop shows is the time its markup carries', () => {
  const rows = [...page.matchAll(/<time class="sched__time" datetime="[\d-]+T([\d:]+)\+08:00">([\d:]+)<\/time>/g)];

  assert.equal(rows.length, stops.length);
  assert.deepEqual(rows.filter(([, machine, shown]) => machine !== shown).map(([row]) => row), []);
});

test('every MTR ride in the plan carries the official fare', () => {
  const rides = stops.flatMap((stop) => [...stop.ride.matchAll(/MTR ([A-Z][\w ]*? to [A-Z][\w ]*?), HK\$(\d+(?:\.\d+)?)/g)].map(([, trip, fare]) => ({ trip, fare: Number(fare) })));

  assert.ok(rides.length >= 12, `only ${rides.length} MTR rides carry a fare`);
  assert.deepEqual(rides.filter((ride) => MTR_FARES.get(ride.trip) !== ride.fare), []);
});

test('the Octopus load covers every fare in the plan', () => {
  const load = /Load HK\$(\d+)/.exec(page);
  const total = stops.flatMap((stop) => [...stop.ride.matchAll(/HK\$(\d+(?:\.\d+)?)/g)]).reduce((sum, [, fare]) => sum + Number(fare), 0);

  assert.notEqual(load, null, 'the to-do list names no Octopus load');
  assert.ok(page.includes(`HK$${load[1]} covers every ride in the plan`), 'Info names another Octopus load than the to-do list');
  assert.ok(total > 0 && total <= Number(load[1]), `the rides come to HK$${total.toFixed(2)}, the load is HK$${load[1]}`);
});

test('the Lamma ferries are sailings that run on a Saturday, and the way back leaves time for the band', () => {
  const ferry = stopOn('sat', /^Ferry to Lamma/);
  const back = /Ferry back at (\d\d:\d\d)/.exec(stopOn('sat', /^Seafood lunch/).ride);

  assert.ok(LAMMA_OUT.includes(ferry.time), `${ferry.time} is not a Saturday sailing`);
  assert.notEqual(back, null, 'the lunch stop names no ferry back');
  assert.ok(LAMMA_BACK.includes(back[1]), `${back[1]} is not a Saturday sailing`);
  assert.ok(minutesOf(stopOn('sat', /The Wanch$/).time) - minutesOf(back[1]) >= LAMMA_TO_WAN_CHAI_MINUTES);
});

test('the run leaves time to wash, eat and reach the ferry', () => {
  const run = stopOn('sat', /^Run along Victoria Harbour$/);

  assert.ok(minutesOf(stopOn('sat', /^Ferry to Lamma/).time) - minutesOf(run.time) >= RUN_TO_FERRY_MINUTES);
});

test('the Peak and back fits before the oysters', () => {
  assert.ok(minutesOf(stopOn('fri', /^Oysters and wine/).time) - minutesOf(stopOn('fri', /^The Peak by bus 15$/).time) >= PEAK_ROUND_TRIP_MINUTES);
});

test('the tickets are collected while the kiosk is open and before the train to the show', () => {
  const collect = stopOn('thu', /^Collect the concert tickets$/);

  assert.ok(page.includes(`It opens ${KIOSK_OPENS} to ${KIOSK_CLOSES} daily`), 'Info gives other kiosk hours');
  assert.ok(page.includes(`on Thursday from ${KIOSK_OPENS}`), 'the to-do list gives another opening time');
  assert.ok(minutesOf(collect.time) >= minutesOf(KIOSK_OPENS) && minutesOf(collect.time) < minutesOf(KIOSK_CLOSES));
  assert.ok(minutesOf(collect.time) < minutesOf(stopOn('thu', /^Airport Express to the show$/).time));
});

test('the train reaches the show in time for the queue number to count', () => {
  const train = stopOn('thu', /^Airport Express to the show$/);
  const queue = stopOn('thu', /^Join the standing queue$/);

  assert.ok(page.includes(`in the queue by ${queue.time}`), 'Info gives another time to be in the queue');
  assert.ok(minutesOf(queue.time) - minutesOf(train.time) >= TRAIN_TO_QUEUE_MINUTES, 'the train arrives after the queue stop');
  assert.ok(minutesOf(queue.time) >= minutesOf(QUEUE_OPENS) && minutesOf(queue.time) <= minutesOf(HALL_OPENS) - QUEUE_MARGIN_MINUTES, `${queue.time} is too late or too early to queue`);
  assert.ok(minutesOf(train.time) - minutesOf(stopOn('thu', /Kam’s$/).time) >= GOOSE_TO_TRAIN_MINUTES, 'the goose leaves no time to reach the train');
});

test('the to-do count shown before the script runs is the number of boxes', () => {
  const shown = /data-done-count>(\d+) to do</.exec(page);

  assert.notEqual(shown, null, 'the to-do count is missing or worded another way');
  assert.equal(Number(shown[1]), (page.match(/data-tick="/g) ?? []).length);
});
