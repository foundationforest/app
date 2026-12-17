// The greeter's words (test/cast/README.md, The greeter): its first messages, its one answer and its
// reviews, each one short line of plain English ending " (test)". Nothing here says "welcome": the
// first message is a request or an offer, as a person on the other side of the market would write.
//
// - A first message is in the sender's own voice, what they need or what they offer, so one line
//   fits whichever listing it names: the person's, where they have one, or else the sender's own.
//   Goods-selling and language-exchange say it differently about the person's listing than about
//   their own ("Is this still for sale?" fits only someone else's), so they have a set for each.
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
    theirs: [
      ['Hi! Is this still for sale? I could pick it up this weekend. (test)'],
      ["Hi! I'm interested in this. Is the price firm, and where could we meet? (test)"],
      ['Hi! Is it still available? I can come any weekday evening. (test)'],
      ["Hi! Does it all work as it should? If so, I'd like to buy it this week. (test)", { category: 'electronics' }],
      ["Hi! Is this still available? I've just moved and need one. (test)", { category: 'home' }],
      ["Hi! Is this still for sale? It's just what my garden needs. (test)", { category: 'garden' }],
      ["Hi! Is this still for sale? I'm getting back into sport and it looks right. (test)", { category: 'sports' }],
      ['Hi! Is this still for sale? I could collect it on Saturday. (test)', { category: 'books' }],
      ['Hi! Is this still available? It would be perfect for my little one. (test)', { category: 'kids' }],
      ['Hi! Is this still for sale? What size is it, and could I see it this week? (test)', { category: 'clothing' }],
    ],
    own: [
      ["Hi! I'm looking for the item in my listing, and second-hand is fine. Do you have one to sell? (test)"],
      ["Hi! I'm hoping to buy this second-hand. Do you have one you no longer use? (test)"],
      ["Hi! I'm looking for this in good working order. Do you have one to sell? (test)", { category: 'electronics' }],
      ["Hi! I've just moved and I'm furnishing on a budget. Do you have one of these to sell? (test)", { category: 'home' }],
      ["Hi! I'm sorting out my garden and need one of these. Do you have one to sell? (test)", { category: 'garden' }],
      ["Hi! I'm getting back into sport and looking for this second-hand. Do you have one? (test)", { category: 'sports' }],
      ["Hi! I'm looking for this and second-hand is fine. Do you have one to sell? (test)", { category: 'books' }],
      ["Hi! I'm looking for this for my little one, second-hand is fine. Do you have one? (test)", { category: 'kids' }],
    ],
  },
  'goods-selling/seller': {
    theirs: [
      ['Hi! I have one in good condition and could meet this weekend. Still looking? (test)'],
      ["Hi! I think I have just what you're looking for, barely used. Want to see a photo? (test)"],
      ['Hi! I have one I no longer need, at a fair price. Are you still looking? (test)'],
      ['Hi! We have one our child has outgrown, still in good shape. Still looking? (test)', { category: 'kids' }],
      ['Hi! I have one that works perfectly, with its charger and box. Still looking? (test)', { category: 'electronics' }],
    ],
    own: [
      ["Hi! I'm selling this, in good condition, and can meet this weekend. Interested? (test)"],
      ["Hi! I'm clearing out a few things, this one included, at a fair price. Interested? (test)"],
      ["Hi! I'm selling this, fully working, with everything it came with. Interested? (test)", { category: 'electronics' }],
      ["Hi! I'm moving soon and selling this at a fair price. Would you like it? (test)", { category: 'home' }],
      ["Hi! I'm selling this from my garden shed, in good condition. Interested? (test)", { category: 'garden' }],
      ["Hi! I'm selling this, used only a few times. Interested? (test)", { category: 'sports' }],
      ["Hi! I'm making room on my shelves and selling this. Interested? (test)", { category: 'books' }],
      ["Hi! My kids have outgrown this and it's still in great shape. Interested? (test)", { category: 'kids' }],
    ],
  },
  'home-repair/client': both([
    ['Hi! My kitchen sink is leaking under the cupboard. Could you come and look this week? (test)', { jobs: 'plumbing' }],
    ['Hi! I need two shelves and a TV put up on a brick wall. When could you come? (test)', { jobs: 'mounting' }],
    ['Hi! My front door lock sticks and I worry it will jam. Could you look at it soon? (test)', { jobs: 'locks' }],
    ['Hi! I have a flat-pack bed and a wardrobe to build. Are you free this weekend? (test)', { jobs: 'furniture-assembly' }],
    ["Hi! I'd like one bedroom painted, walls only. Could you give me a price? (test)", { jobs: 'painting' }],
    ['Hi! My washing machine stopped draining. Could you come and take a look? (test)', { jobs: 'appliances' }],
    ['Hi! One radiator stays cold while the rest work. Could you come and check it? (test)', { jobs: 'heating' }],
    ['Hi! A light switch in my hall stopped working. Could you replace it this week? (test)', { jobs: 'electrical' }],
    ['Hi! A wardrobe door has come off its hinge. Could you fix it for me? (test)', { jobs: 'carpentry' }],
    ['Hi! I have a few small jobs around the flat. Could you come for a quick look this week? (test)'],
    ['Hi! I need a hand with a small repair at home. When would you be free? (test)'],
  ]),
  'home-repair/repairer': both([
    ['Hi, I fix leaks and taps in {city}, usually within two days. Need a hand? (test)', { jobs: 'plumbing' }],
    ['Hi! I build flat-pack furniture in {city}, most jobs in an afternoon. Anything to build? (test)', { jobs: 'furniture-assembly' }],
    ['Hi! I fix sockets, switches and lights in {city}, often the same week. Anything to fix? (test)', { jobs: 'electrical' }],
    ['Hi! I paint rooms and do touch-ups in {city}, with a clear price first. Need a room done? (test)', { jobs: 'painting' }],
    ['Hi! I put up shelves, TVs and curtain rails in {city}. Need anything hung? (test)', { jobs: 'mounting' }],
    ['Hi! I change and repair locks in {city}, usually within a day or two. Need a hand? (test)', { jobs: 'locks' }],
    ['Hi! I check boilers and cold radiators in {city}. Want me to take a look? (test)', { jobs: 'heating' }],
    ['Hi! I repair washing machines, fridges and ovens in {city}. Anything broken at home? (test)', { jobs: 'appliances' }],
    ['Hi! I fix doors that stick and frames that move in {city}. Anything to sort out? (test)', { jobs: 'carpentry' }],
    ['Hi! I do small repairs around the home in {city}, most of them the same week. Need a hand? (test)'],
    ['Hi! I do small repairs around the home and can usually come the same week. Need a hand? (test)'],
  ]),
  'language-exchange/partner': {
    theirs: [
      ["Hi! {learns} is my first language and I'm learning {speaks}. Want to swap an hour of each? (test)"],
      ["Hi! I'm a native {learns} speaker and would love to practise my {speaks}. Coffee sometime? (test)"],
      ["Hi! I speak {learns} and I'm working on my {speaks}. Want to meet once a week and switch halfway? (test)"],
      ["Hi! I'd love a language exchange partner, an hour a week over coffee. Interested? (test)"],
      ["Hi! I'm looking for someone to practise with, half the time in each language. Want to try? (test)"],
    ],
    own: [
      ["Hi! I speak {speaks} and I'm learning {learns}. Want to meet for a coffee in {city} and swap? (test)"],
      ["Hi! I'm a native {speaks} speaker learning {learns}. Want to practise together once a week? (test)"],
      ["Hi! I'd like to practise my {learns}, and I can help with {speaks} in return. Want to try a first chat? (test)"],
      ["Hi! I'm looking for a language partner to meet once a week. Want to try a first chat? (test)"],
    ],
  },
  'software-development/client': both([
    ['Hi! I need a simple website for my small business, nothing fancy. Could you give me a quote? (test)', { kind: 'website' }],
    ['Hi! I need some work on a small web app, a few features and fixes. Could you take a look? (test)', { kind: 'web-app' }],
    ['Hi! I spend hours every week on the same report. Could you automate it for me? (test)', { kind: 'automation' }],
    ['Hi! Our sports club would like a simple app for its members. Could you build one? (test)', { kind: 'mobile-app' }],
    ['Hi! My app needs an API and a database behind it. Could you help me build them? (test)', { kind: 'backend' }],
    ['Hi! I have messy data in spreadsheets that needs cleaning up. Can you help? (test)', { kind: 'data' }],
    ["Hi! I'd like a chatbot that answers my customers' common questions. Could you build one? (test)", { kind: 'ai' }],
    ['Hi! My website was hacked last week and needs cleaning up. Could you help? (test)', { kind: 'security' }],
    ["Hi! I'd like a small, simple game for children to play in the browser. Could you make one? (test)", { kind: 'game' }],
    ['Hi! Our office needs a small desktop tool to track orders. Could you build it? (test)', { kind: 'desktop-app' }],
    ['Hi! I have a small software project and need a developer for a few weeks. Are you free? (test)'],
  ]),
  'software-development/developer': both([
    ['Hi! I build simple websites and small online shops, usually in about two weeks. Need one? (test)', { kind: 'website' }],
    ['Hi! I fix bugs and add features to web apps, with clear updates as I go. Anything I can help with? (test)', { kind: 'web-app' }],
    ['Hi! I build apps for iPhone and Android, from the idea to the store. Got an app in mind? (test)', { kind: 'mobile-app' }],
    ['Hi! I build APIs, databases and the server side of apps. Need anything built or fixed? (test)', { kind: 'backend' }],
    ['Hi! I clean up data and turn spreadsheets into clear reports. Got some data to sort out? (test)', { kind: 'data' }],
    ['Hi! I automate the tasks that eat your week, like reports and copying data. Want a hand? (test)', { kind: 'automation' }],
    ['Hi! I build chatbots and small AI tools for teams and websites. Want to try one? (test)', { kind: 'ai' }],
    ['Hi! I check small sites for security holes and clean up hacked ones. Need a check? (test)', { kind: 'security' }],
    ['Hi! I make small games for the browser and for phones. Got a game idea? (test)', { kind: 'game' }],
    ['Hi! I build small desktop tools for Windows and Mac. Need one for your office? (test)', { kind: 'desktop-app' }],
    ["Hi! I'm a developer with time free this month for small projects. Need a hand with anything? (test)"],
  ]),
  'sports-coaching/student': both([
    ["Hi! I'd like to start tennis as a complete beginner, on weekday evenings. Do you have space? (test)", { sports: 'tennis' }],
    ["Hi! I'm training for my first 10k in the spring. Could you help me with a plan? (test)", { sports: 'running' }],
    ["Hi! I'd like gentle yoga after work, once or twice a week. Do you have room for me? (test)", { sports: 'yoga' }],
    ["Hi! I'm looking for swimming lessons for my daughter, who is eight. Do you teach children? (test)", { sports: 'swimming' }],
    ['Hi! I want to get stronger and fitter, twice a week before work. Could you train me? (test)', { sports: 'fitness' }],
    ['Hi! My son loves football and wants to improve his skills. Do you coach children? (test)', { sports: 'football' }],
    ["Hi! I'm looking for someone to train basketball with at weekends. Are you up for it? (test)", { sports: 'basketball' }],
    ['Hi! A friend and I want to learn padel together. Could you give us a lesson? (test)', { sports: 'padel' }],
    ["Hi! I've never played golf and would like to learn the basics. Do you take beginners? (test)", { sports: 'golf' }],
    ["Hi! I'd like to try boxing for fitness, with no sparring. Do you have a session for beginners? (test)", { sports: 'boxing' }],
    ["Hi! I'd like an introduction to climbing at an indoor wall. Could you show me the basics? (test)", { sports: 'climbing' }],
    ["Hi! I'm training for a road race and want to ride faster. Could you coach me? (test)", { sports: 'cycling' }],
    ['Hi! I want to get back into sport after a long break. Do you have space for a beginner? (test)'],
    ["Hi! I'm looking for a coach, once a week to start. When could we meet? (test)"],
  ]),
  'sports-coaching/coach': both([
    ['Hi! I coach tennis in {city}, from first lessons to match play. Want to try a session? (test)', { sports: 'tennis' }],
    ['Hi! I coach runners in {city}, from a first 5k to a half marathon. Want a plan and a run together? (test)', { sports: 'running' }],
    ['Hi! I teach yoga in a park in {city}, calm and easy to follow. Want to join a class? (test)', { sports: 'yoga' }],
    ['Hi! I teach swimming in {city}, children and adults, at a calm pace. Want a first lesson? (test)', { sports: 'swimming' }],
    ['Hi! I run strength and fitness sessions in {city}, mornings and evenings. Want to try one? (test)', { sports: 'fitness' }],
    ['Hi! I coach football skills in {city}, mostly for children and teens. Want to come to a session? (test)', { sports: 'football' }],
    ['Hi! I give padel lessons in {city}, alone or in pairs. Want to book a first one? (test)', { sports: 'padel' }],
    ['Hi! I teach golf basics in {city} to complete beginners. Want a first lesson? (test)', { sports: 'golf' }],
    ['Hi! I coach boxing for fitness in {city}, with no sparring needed. Want to try a session? (test)', { sports: 'boxing' }],
    ['Hi! I take beginners climbing at an indoor wall in {city}. Want to give it a go? (test)', { sports: 'climbing' }],
    ['Hi! I coach cyclists in {city}, from easy rides to race training. Want to ride together? (test)', { sports: 'cycling' }],
    ['Hi! I coach in {city}, and the first session is to see how it goes. Want to try one? (test)'],
    ['Hi! I coach beginners and improvers, one to one or in small groups. Want to try a first session? (test)'],
  ]),
  'stays-work/guest': both([
    ["Hi! I'm looking for a stay where I can help in the garden, for a few weeks. Do you have room? (test)", { help: 'gardening' }],
    ["Hi! I'm a careful house-sitter looking for a stay of a few weeks. Would that help you? (test)", { help: 'house-sitting' }],
    ['Hi! I love animals and can look after pets in exchange for a room. Would that suit you? (test)', { help: 'pet-sitting' }],
    ["Hi! I've worked at hostel desks before and would trade some shifts for a bed. Any space? (test)", { help: 'hostel-work' }],
    ['Hi! I enjoy cooking for groups and would help in the kitchen for a room. Interested? (test)', { help: 'cooking' }],
    ["Hi! I'd like to help on a farm for a few weeks in exchange for a stay. Do you need hands? (test)", { help: 'farm-work' }],
    ['Hi! I can paint and do small repairs in exchange for a room. Would that help you? (test)', { help: 'building' }],
    ['Hi! I can teach adults a few hours a day in exchange for a room. Would that work for you? (test)', { help: 'teaching' }],
    ['Hi! I can help with photos, social media or a simple website in exchange for a stay. Interested? (test)', { help: 'digital-work' }],
    ["Hi! I'm happy to help with cleaning and tidying in exchange for a room. Do you have space? (test)", { help: 'cleaning' }],
    ["Hi! I'm looking for a work stay of a few weeks, about four hours a day. Do you have room? (test)"],
  ]),
  'stays-work/host': both([
    ['Hi! We offer a room in {city} for help in the garden, about four hours a day. Interested? (test)', { help: 'gardening' }],
    ['Hi! Our guesthouse in {city} has a bed for help at the desk and in the kitchen. Would that suit you? (test)', { help: 'hostel-work' }],
    ['Hi! We need someone to house-sit and walk our dog in {city} while we travel. Would you like to stay? (test)', { help: 'house-sitting', pets: 'dogs' }],
    ['Hi! We need someone to look after our home in {city} while we travel. Would you like to stay? (test)', { help: 'house-sitting' }],
    ['Hi! We need someone to feed our cats and keep them company in {city} while we travel. Would you like to stay? (test)', { help: 'pet-sitting', pets: 'cats' }],
    ['Hi! We have a room in {city} for someone who enjoys cooking for a small group. Would that suit you? (test)', { help: 'cooking' }],
    ['Hi! Our small farm near {city} needs an extra pair of hands for a few weeks. Interested? (test)', { help: 'farm-work' }],
    ['Hi! We need help with our goats and hens near {city}, with a room included. Would you like to come? (test)', { help: 'farm-animals' }],
    ['Hi! We have a room in {city} for help with painting and small repairs. Would that suit you? (test)', { help: 'building' }],
    ['Hi! We offer a room in {city} to someone who can teach adults a few hours a day. Interested? (test)', { help: 'teaching' }],
    ["Hi! We'd trade a room in {city} for help with our photos and social media. Interested? (test)", { help: 'digital-work' }],
    ['Hi! We have a room in {city} for help with cleaning, about four hours a day. Would that suit you? (test)', { help: 'cleaning' }],
    ['Hi! We offer a room and meals for a few hours of help a day. Would you like to hear more? (test)'],
  ]),
  'tours/guest': both([
    ['Hi! Two of us are visiting next month and would love a food tour. Are you free on a Saturday? (test)', { kind: 'food' }],
    ['Hi! We love old towns and their stories. Could you show two of us around for an afternoon? (test)', { kind: 'history' }],
    ["Hi! I'm in town for a few days and would love a walk with a local. Do you have a free morning? (test)", { kind: 'walking' }],
    ["Hi! I'd love to see the street art and galleries with someone who knows them. Are you free this week? (test)", { kind: 'art' }],
    ["Hi! We're a small group looking for a nature walk near the city. Could you guide us? (test)", { kind: 'nature' }],
    ['Hi! My family is visiting soon and we would love a local guide for a day. Do you have time? (test)'],
    ["Hi! It's my first time in the city and I'd love to see the highlights with a local. When are you free? (test)"],
    ["Hi! I'm a big fan of street food and markets. Could you take me around one evening? (test)", { kind: 'food' }],
    ["Hi! I'd like to hear the old town's history from a local. Do you have a free afternoon? (test)", { kind: 'history' }],
    ["Hi! I'd love a day out walking in nature, away from the city. Could you take me? (test)", { kind: 'nature' }],
    ['Hi! Could you give a private tour for the two of us one day this week? (test)', { group: 'private' }],
  ]),
  'tours/guide': both([
    ['Hi! I run small food tours in {city}, mostly street food and markets. Want to join one this weekend? (test)', { kind: 'food' }],
    ['Hi! I lead history walks in {city}, about two hours at an easy pace. Want to join one? (test)', { kind: 'history' }],
    ['Hi! I show people the murals and galleries of {city}. Want to come on an art walk? (test)', { kind: 'art' }],
    ['Hi! I guide walks through the parks and green corners of {city}. Want to join the next one? (test)', { kind: 'nature' }],
    ['Hi! I lead small walking tours in {city} at weekends. Want to join one? (test)', { kind: 'walking' }],
    ['Hi! I guide small groups around the city, at your pace. Want to plan a walk? (test)'],
    ['Hi! I take people to the best small places to eat in {city}. Want to come along one evening? (test)', { kind: 'food' }],
    ['Hi! I know the old streets of {city} and love telling their stories. Want to join a walk? (test)', { kind: 'history' }],
    ['Hi! I give private tours of {city}, planned around what you want to see. Want me to plan one? (test)', { group: 'private' }],
    ["Hi! I run a small shared walk in {city} most days, so it's easy to join. Want a place on one? (test)", { group: 'shared' }],
  ]),
  'tutoring/student': both([
    ['Hi! I need help with maths before my exams, two evenings a week. Could you help? (test)', { subjects: 'maths' }],
    ["Hi! I'd like to speak English with more confidence, mostly for work. Do you have time this month? (test)", { subjects: 'languages', taughtLanguages: 'en' }],
    ["Hi! I'm learning Spanish for a trip in the spring and I'm a beginner. Could we start soon? (test)", { subjects: 'languages', taughtLanguages: 'es' }],
    ["Hi! I'm going to France in the summer and want to get by in French. Could you help? (test)", { subjects: 'languages', taughtLanguages: 'fr' }],
    ["Hi! I'd like to learn German after work, maybe twice a week. Do you have space? (test)", { subjects: 'languages', taughtLanguages: 'de' }],
    ["Hi! I'd like to learn a new language from the start. Could you take a beginner? (test)", { subjects: 'languages' }],
    ["Hi! I have a physics exam soon and I'm stuck on forces and energy. Can you help? (test)", { subjects: 'physics' }],
    ['Hi! Chemistry is my weakest subject this year. Could we do an hour a week before the exams? (test)', { subjects: 'chemistry' }],
    ['Hi! I know the rules of chess but lose every game. Could you teach me some basics? (test)', { subjects: 'chess' }],
    ['Hi! My son is eight and keen on chess. Could you teach him the basics? (test)', { subjects: 'chess', levels: 'primary' }],
    ["Hi! I'm revising biology for my exams and need someone to quiz me. Are you free at weekends? (test)", { subjects: 'biology' }],
    ['Hi! I study economics and the maths parts lose me. Could you help me through them? (test)', { subjects: 'economics' }],
    ['Hi! I want to learn to code from zero, maybe with Python. Could you take a complete beginner? (test)', { subjects: 'computer-science' }],
    ['Hi! I have a history essay due soon and would love some feedback on it. Do you have time? (test)', { subjects: 'history' }],
    ['Hi! I run a small shop and want to understand my own books. Could you teach me the basics? (test)', { subjects: 'accounting' }],
    ["Hi! I'd like some help revising geography before my exams. Are you free this week? (test)", { subjects: 'geography' }],
    ["Hi! I'm reading some philosophy and would love someone to talk it through with. Interested? (test)", { subjects: 'philosophy' }],
    ["Hi! I'm looking for a patient tutor, an hour a week to start. Do you have space? (test)"],
  ]),
  'tutoring/tutor': both([
    ['Hi! I teach maths at every level, step by step and with lots of practice. Want to try a first lesson? (test)', { subjects: 'maths' }],
    ['Hi! I teach English for everyday life, work and exams. Want a first lesson to see if it fits? (test)', { subjects: 'languages', taughtLanguages: 'en' }],
    ['Hi! I teach Spanish with lots of speaking from the first lesson. Want to try one this week? (test)', { subjects: 'languages', taughtLanguages: 'es' }],
    ['Hi! I teach French, mostly conversation, at a relaxed pace. Want to try a first lesson? (test)', { subjects: 'languages', taughtLanguages: 'fr' }],
    ['Hi! I teach German to adults, from the very first words. Want to try a lesson after work? (test)', { subjects: 'languages', taughtLanguages: 'de' }],
    ['Hi! I teach languages to beginners, with plenty of speaking from day one. Want to try a lesson? (test)', { subjects: 'languages' }],
    ['Hi! I help with physics for exams, step by step with past papers. Want to start this week? (test)', { subjects: 'physics' }],
    ['Hi! I tutor chemistry for school and university exams. Shall we book a first lesson? (test)', { subjects: 'chemistry' }],
    ['Hi! I tutor biology and help plan the revision before exams. Want to try a lesson? (test)', { subjects: 'biology' }],
    ['Hi! I teach chess to children and adults, from the rules to simple plans. Want a first lesson? (test)', { subjects: 'chess' }],
    ['Hi! I tutor history and help with essays and exam answers. Want to try a lesson? (test)', { subjects: 'history' }],
    ['Hi! I help with geography, from maps to case studies. Want to try a first lesson? (test)', { subjects: 'geography' }],
    ['Hi! I tutor economics for school and university, with real examples. Want to try a lesson? (test)', { subjects: 'economics' }],
    ['Hi! I teach bookkeeping basics, so your own numbers make sense. Want to try a lesson? (test)', { subjects: 'accounting' }],
    ['Hi! I teach coding to complete beginners, starting with Python. Want to try a first lesson? (test)', { subjects: 'computer-science' }],
    ['Hi! I lead relaxed philosophy discussions for students and adults. Want to join one? (test)', { subjects: 'philosophy' }],
    ['Hi! I tutor in the evenings and at weekends, and the first lesson is a trial. Want to try? (test)'],
  ]),
}

/** The one answer, on the person's first reply: honest that no one will write again. */
export const ANSWER = "Thanks! I'm an automatic test person and won't write again. (test)"

/** The review a sender writes of the person, by the sender's label: what a short first exchange shows. */
export const REVIEWS: { [label: string]: string[] } = {
  'goods-selling/buyer': ['Answered fast and was clear about the price. (test)', 'Friendly, honest about the condition and quick to reply. (test)', 'Easy to arrange a pickup with. (test)'],
  'goods-selling/seller': ['Quick to reply and easy to arrange a time with. (test)', 'Polite, clear and straight to the point. (test)', 'Friendly and easy to deal with. (test)'],
  'home-repair/client': ['Answered fast and was clear about the price. (test)', 'Explained the job well before starting. (test)', 'Quick to reply and easy to book. (test)'],
  'home-repair/repairer': ['Described the job clearly from the start. (test)', 'Quick to reply and easy to arrange a visit with. (test)', 'Friendly and clear about what was needed. (test)'],
  'language-exchange/partner': ['Friendly and easy to talk to. (test)', 'Quick to reply and happy to find a time. (test)', 'Patient and fun to practise with. (test)'],
  'software-development/client': ['Answered fast and was clear about the price and timing. (test)', 'Asked good questions and explained things plainly. (test)', 'Clear, quick and easy to work with. (test)'],
  'software-development/developer': ['Clear about what they needed. (test)', 'Quick to reply and easy to work with. (test)', 'Friendly and knew what they wanted. (test)'],
  'sports-coaching/coach': ['Keen, friendly and quick to reply. (test)', 'Clear about their goals from the start. (test)', 'Easy to arrange a session with. (test)'],
  'sports-coaching/student': ['Answered fast and made it easy to book a session. (test)', 'Friendly, encouraging and clear about the price. (test)', 'Easy to arrange a time with. (test)'],
  'stays-work/guest': ['Answered fast and was clear about the work and the room. (test)', 'Friendly and honest about what to expect. (test)', 'Quick to reply and easy to plan with. (test)'],
  'stays-work/host': ['Friendly and clear about their dates. (test)', 'Quick to reply and easy to plan with. (test)', 'Asked good questions before agreeing. (test)'],
  'tours/guest': ['Answered fast and was clear about the price. (test)', 'Friendly and full of good ideas for the day. (test)', 'Easy to plan a tour with. (test)'],
  'tours/guide': ['Friendly and easy to plan with. (test)', 'Quick to reply and clear about what they wanted. (test)', 'Polite and easy to talk to. (test)'],
  'tutoring/student': ['Answered fast and was clear about the price. (test)', 'Patient and clear from the first message. (test)', 'Easy to arrange a lesson with. (test)'],
  'tutoring/tutor': ['Clear about what they wanted to learn. (test)', 'Quick to reply and easy to arrange lessons with. (test)', 'Friendly and keen to start. (test)'],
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
