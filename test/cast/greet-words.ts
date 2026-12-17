// The greeter's words (test/cast/README.md, The greeter): its first messages, its one answer and its
// reviews, each one short line of plain English ending " (test)". Nothing here says "welcome": the
// first message is a request or an offer, as a person on the other side of the market would write.
//
// - A first message is in the sender's own voice, written as a person would write it: one line for
//   each kind of sender. Where one voice fits whichever listing it names, the person's or the
//   sender's own, it is one line for both; where it doesn't ("is this still available?" fits only
//   someone else's), the sender has one line for each.
// - A line fits a listing where the listing answers what its `when` names, each field holding that
//   value. `{city}` is the sender's city, `{learns}` and `{speaks}` the languages the named listing
//   gives: a line with one fits only where it is known. A line with no `when` and none of these fits
//   any listing in its market, so one always fits.
// - The lines that say the most fit first, a field of `when` and a city or a language each counting
//   one, then one of them by a hash of the profile id.
//
// They are keyed by the sender's label: a tutor's lines are what a tutor writes.

import { createHash } from 'node:crypto'

import { shapes } from '../../inside/markets.ts'

/** A line, and the answers the listing it names must hold for it to fit. */
export type Line = [text: string, when?: { [field: string]: string }]

/** A sender's lines about the person's listing (`theirs`) and about their own (`own`): the same where one voice fits both. */
export type Lines = { theirs: Line[]; own: Line[] }

const both = (lines: Line[]): Lines => ({ theirs: lines, own: lines })

export const FIRST: { [label: string]: Lines } = {
  'goods-selling/buyer': {
    theirs: [["Hey, is this still available? I could come pick it up this weekend. (test)"]],
    own: [["Hey! Long shot, but do you have one of these lying around? I'm happy to buy second-hand. (test)"]],
  },
  'goods-selling/seller': {
    theirs: [["Hey, I've got one of these and it's in really good shape. Want me to send you a few photos? (test)"]],
    own: [["Hi! I'm clearing out a few things and thought this might be useful to you. Happy to send more photos. (test)"]],
  },
  'home-repair/client': {
    theirs: [["Hi! Do you also do small jobs? I've had a few things broken at home for weeks and keep putting them off. (test)"]],
    own: [["Hi! I've been putting this off for weeks. Any chance you could come take a look in the next few days? (test)"]],
  },
  'home-repair/repairer': {
    theirs: [["Hey, I can help with this. I'm free most mornings this week, when suits you? (test)"]],
    own: [["Hey! I do repairs around the house and have a few free mornings this week. Anything that needs fixing? (test)"]],
  },
  'language-exchange/partner': {
    theirs: [["Hey! Saw your post. I'm trying to practise too. Want to do a call this week and switch languages halfway? (test)"]],
    own: [["Hey! I'm looking for someone to practise with, half an hour in each language. Would you be up for it? (test)"]],
  },
  'software-development/client': {
    theirs: [["Hi! You might be exactly who I need. Could we do a quick call this week so I can explain what we're trying to build? (test)"]],
    own: [["Hi! This has been on our list for months and we keep not getting to it. Could you tell me roughly what it would take? (test)"]],
  },
  'software-development/developer': {
    theirs: [["Hey, I've built a few things like this before. Happy to jump on a quick call and give you an honest estimate. (test)"]],
    own: [["Hey! I build websites and small apps, mostly for small businesses. If you have something in mind, I'm happy to talk it through. (test)"]],
  },
  'sports-coaching/student': both([["Hi! I'm getting back into it after a long break and could really use a coach. Do you have room for one more? (test)"]]),
  'sports-coaching/coach': both([["Hey! I've got a couple of free morning slots and I love working with beginners. What are you working towards? (test)"]]),
  'stays-work/guest': both([["Hi! I'm travelling for a few months and would love to help out in exchange for a bed. I can cook and I'm good with people. (test)"]]),
  'stays-work/host': both([["Hey! We could really use an extra pair of hands for a few weeks. Room and meals in exchange. Would you be interested? (test)"]]),
  'tours/guest': both([["Hi! We're visiting soon and would rather have someone local show us around than join a big group tour. Could you do one afternoon? (test)"]]),
  'tours/guide': both([["Hey! I show people the parts of the city most visitors miss, and I'm free this Saturday. How many of you are coming? (test)"]]),
  'tutoring/student': both([["Hi! My exams are in a few weeks and I'm honestly falling behind. Could you do a couple of evenings a week until then? (test)"]]),
  'tutoring/tutor': both([["Hey! I still have a few evening slots this month. What are you working on, and when is your next exam? (test)"]]),
}

/** The one answer, on the person's first reply: honest that no one will write again, and that they can still review. */
export const ANSWER = "Thanks for writing back! To be honest, I'm a test person, so this is as far as our chat goes. You can still leave me a review. (test)"

/** The review a sender writes of the person, by the sender's label: what a short first exchange shows. */
export const REVIEWS: { [label: string]: string[] } = {
  'goods-selling/buyer': ['Exactly as described, and so easy to arrange the pickup. (test)'],
  'goods-selling/seller': ['Showed up on time and was really easy to deal with. (test)'],
  'home-repair/client': ['Replied fast and was upfront about the price. Would book again. (test)'],
  'home-repair/repairer': ['Explained the job clearly and was easy to work with. (test)'],
  'language-exchange/partner': ['Really fun to practise with, and patient when I got stuck. (test)'],
  'software-development/client': ['Clear, quick and honest about what was possible. (test)'],
  'software-development/developer': ['Knew what they wanted and answered questions fast. Great to work with. (test)'],
  'sports-coaching/coach': ['Keen, on time and put in the work. (test)'],
  'sports-coaching/student': ['Friendly, motivating and easy to book. (test)'],
  'stays-work/guest': ['Honest about the work and the room. Felt at home from day one. (test)'],
  'stays-work/host': ['Reliable, friendly and a real help around the place. (test)'],
  'tours/guest': ['Knew every corner and made the day easy. Would recommend. (test)'],
  'tours/guide': ['Lovely to show around and easy to plan with. (test)'],
  'tutoring/student': ['Patient and clear. Things finally clicked. (test)'],
  'tutoring/tutor': ['Keen to learn and always came prepared. (test)'],
}

/** A number in [0, 1) from a text, the same every time. */
const draw = (text: string) => createHash('sha256').update(text).digest().readUInt32BE(0) / 2 ** 32

/** A language's name in English, as the shapes' list gives it, or null. */
const languageName = (code: unknown): string | null => (typeof code === 'string' ? (shapes.lists.languages as { [code: string]: string })[code] ?? null : null)

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value)

/** Whether `answers` holds `value` in `field`: one of its values, or the value itself. */
const holds = (answers: Record<string, unknown>, field: string, value: string) => {
  const given = answers[field]
  return Array.isArray(given) ? given.includes(value) : given === value
}

/**
 * The first message `sender` (a label) writes about a listing with `answers` (`theirs`, the person's,
 * or the sender's `own`), the sender in `city` (null online), to the profile `profileId`: see the
 * head of this file. Null where the label has no lines.
 */
export function firstLine(sender: string, whose: keyof Lines, answers: Record<string, unknown> | null, city: string | null, profileId: string): string | null {
  const lines = FIRST[sender]?.[whose]
  if (!lines) return null
  const given = answers ?? {}
  const learns = languageName(first(given.learns))
  const speaks = languageName(first(given.languages))
  const fill: { [name: string]: string | null } = { city, learns, speaks: speaks === learns ? null : speaks }
  const fitting = lines.filter(([text, when = {}]) => {
    const names = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!)
    return names.every((n) => fill[n]) && Object.entries(when).every(([field, value]) => holds(given, field, value))
  })
  const says = ([text, when = {}]: Line) => Object.keys(when).length + (text.includes('{') ? 1 : 0)
  const most = Math.max(...fitting.map(says))
  const best = fitting.filter((line) => says(line) === most)
  if (!best.length) return null
  const [text] = best[Math.floor(draw(`first#${profileId}`) * best.length)]!
  return text.replace(/\{(\w+)\}/g, (_, n: string) => fill[n]!)
}

/** The review text `sender` (a label) writes of the profile `profileId`: one of its lines, the same every time. */
export function reviewText(sender: string, profileId: string): string {
  const lines = REVIEWS[sender] ?? REVIEWS['tutoring/student']!
  return lines[Math.floor(draw(`review-text#${profileId}`) * lines.length)]!
}
