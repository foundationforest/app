// The cast's words: a few titles for each market and side, a few short descriptions, and review texts
// by how the deal went. Plain English, short. Each title comes with the answers it names, so a
// "Maths lessons" listing answers subjects: maths and a search finds it either way. The mark,
// " (test)", is added where the recipe uses them (recipe.ts), never written here, and nothing else
// says the cast is made up. `{city}` stands for the city's name; a title that would pass 60
// characters with it drops its " in {city}".

type Title = [title: string, answers: { [field: string]: unknown }]
type Words = { offers: Title[]; requests: Title[]; says: string[] }

export const WORDS: { [market: string]: Words } = {
  'goods-selling': {
    offers: [
      ['Bike in good shape', { category: 'sports' }],
      ['Desk lamp, barely used', { category: 'home' }],
      ['Box of novels', { category: 'books' }],
      ['Kids scooter', { category: 'kids' }],
      ['Garden chairs, set of two', { category: 'garden' }],
      ['Headphones, work fine', { category: 'electronics' }],
    ],
    requests: [
      ['Looking for a used bike', { category: 'sports' }],
      ['Wanted: a small bookshelf', { category: 'home' }],
      ['Looking for a rice cooker', { category: 'home' }],
    ],
    says: ['Pick it up near the centre.', 'A few marks, nothing more.', 'Cash or transfer on pickup.'],
  },
  'home-cleaning': {
    offers: [
      ['Weekly home cleaning in {city}', { jobs: ['regular-cleaning'] }],
      ['Deep cleaning for flats', { jobs: ['deep-cleaning', 'windows'] }],
      ['Cleaning and ironing', { jobs: ['regular-cleaning', 'ironing'] }],
      ['Move-out cleaning', { jobs: ['moving-out', 'deep-cleaning'] }],
    ],
    requests: [
      ['Cleaner for a small flat', { jobs: ['regular-cleaning'] }],
      ['Deep clean before moving out', { jobs: ['moving-out'] }],
      ['Help with ironing every week', { jobs: ['ironing'] }],
    ],
    says: ['Weekday mornings suit me best.', 'Pets are fine.', 'Two hours minimum.'],
  },
  'home-gardening': {
    offers: [
      ['Lawn mowing and hedges', { jobs: ['mowing', 'hedges'] }],
      ['Garden care in {city}', { jobs: ['mowing', 'weeding', 'pruning'] }],
      ['Weeding and planting', { jobs: ['weeding', 'planting'] }],
      ['Autumn leaves cleared', { jobs: ['leaves', 'waste-removal'] }],
    ],
    requests: [
      ['Someone to mow a small lawn', { jobs: ['mowing'] }],
      ['Hedge trimming this month', { jobs: ['hedges'] }],
      ['Help with an overgrown garden', { jobs: ['clearing'] }],
    ],
    says: ['I bring my own tools.', 'Small gardens welcome.', 'Every other week works too.'],
  },
  'home-repair': {
    offers: [
      ['Small repairs around the home', { jobs: ['carpentry', 'mounting', 'locks'] }],
      ['Plumbing fixes in {city}', { jobs: ['plumbing'] }],
      ['Furniture assembly', { jobs: ['furniture-assembly'] }],
      ['Painting and touch-ups', { jobs: ['painting'] }],
    ],
    requests: [
      ['Leaking sink to fix', { jobs: ['plumbing'] }],
      ['Shelves to put up', { jobs: ['mounting'] }],
      ['Door lock that sticks', { jobs: ['locks'] }],
    ],
    says: ['Same week, most jobs.', 'I bring parts for small jobs.', 'Evenings and weekends too.'],
  },
  'language-exchange': {
    offers: [],
    requests: [
      ['Coffee and conversation in {city}', {}],
      ['Language exchange partner', {}],
      ['Practise speaking, weekly', {}],
    ],
    says: ['An hour a week, in a cafe.', 'Happy to help with my language too.'],
  },
  'software-development': {
    offers: [
      ['Websites and small shops', { kind: ['website'] }],
      ['Backend and API work', { kind: ['backend'] }],
      ['Mobile app developer', { kind: ['mobile-app'] }],
      ['Data scripts and automation', { kind: ['data', 'automation'] }],
      ['Web app fixes and features', { kind: ['web-app'] }],
    ],
    requests: [
      ['Fix bugs in a small web app', { kind: ['web-app'] }],
      ['Simple website for a shop', { kind: ['website'] }],
      ['Automate a weekly report', { kind: ['automation'] }],
    ],
    says: ['Mostly TypeScript and Python.', 'Small jobs welcome.', 'A clear quote before I start.'],
  },
  'sports-coaching': {
    offers: [
      ['Tennis coaching in {city}', { sports: ['tennis'] }],
      ['Running coach for beginners', { sports: ['running'] }],
      ['Yoga in the park', { sports: ['yoga'] }],
      ['Swimming lessons', { sports: ['swimming'] }],
      ['Fitness and strength', { sports: ['fitness'] }],
    ],
    requests: [
      ['Tennis lessons for a beginner', { sports: ['tennis'] }],
      ['Running coach for a 10k', { sports: ['running'] }],
      ['Swimming for a child', { sports: ['swimming'], ages: ['children'] }],
    ],
    says: ['All levels welcome.', 'Mornings before work.', 'Group or one to one.'],
  },
  'stays-free': {
    offers: [
      ['Spare room in {city}', { bed: ['private-room'] }],
      ['Couch for travellers', { bed: ['couch'] }],
      ['Quiet room near the centre', { bed: ['private-room'] }],
    ],
    requests: [
      ['Place to stay for a few nights', {}],
      ['Couch for a weekend', { bed: ['couch'] }],
      ['Room for two nights', { bed: ['private-room', 'shared-room'] }],
    ],
    says: ['Up to three nights.', 'No pets at home.', 'Close to the bus and metro.'],
  },
  'stays-work': {
    offers: [
      ['Room for help in the garden', { help: ['gardening'] }],
      ['Stay and help at a guesthouse', { help: ['hostel-work', 'cleaning'] }],
      ['House-sitting with a dog', { help: ['house-sitting', 'pet-sitting'], pets: ['dogs'] }],
      ['Help with cooking for a room', { help: ['cooking'] }],
    ],
    requests: [
      ['Help for a room, a month', { help: ['cleaning', 'cooking'] }],
      ['House-sitting this spring', { help: ['house-sitting'] }],
      ['Garden help for a stay', { help: ['gardening'] }],
    ],
    says: ['About four hours a day.', 'Meals shared with us.', 'Two weeks or more.'],
  },
  tours: {
    offers: [
      ['Old town walk in {city}', { kind: ['walking', 'history'] }],
      ['Street food tour', { kind: ['food'] }],
      ['Markets and history walk', { kind: ['walking', 'history'] }],
      ['Art and murals walk', { kind: ['art', 'walking'] }],
      ['Parks and gardens walk', { kind: ['nature', 'walking'] }],
    ],
    requests: [
      ['Food tour this weekend', { kind: ['food'] }],
      ['History walk for two', { kind: ['history'] }],
      ['Private walk with a local', { kind: ['walking'], group: ['private'] }],
    ],
    says: ['About two hours.', 'Small groups only.', 'Comfortable shoes needed.'],
  },
  tutoring: {
    offers: [
      ['Maths lessons in {city}', { subjects: ['maths'] }],
      ['Chemistry help for exams', { subjects: ['chemistry'] }],
      ['English lessons at home', { subjects: ['languages'], taughtLanguages: ['en'] }],
      ['Physics for secondary school', { subjects: ['physics'], levels: ['secondary'] }],
      ['Chess for beginners', { subjects: ['chess'] }],
    ],
    requests: [
      ['Maths help for a teenager', { subjects: ['maths'], levels: ['secondary'] }],
      ['English lessons for adults', { subjects: ['languages'], taughtLanguages: ['en'], levels: ['adult'] }],
      ['Help with physics exams', { subjects: ['physics'] }],
    ],
    says: ['Weekday evenings.', 'Exam practice included.', 'A first lesson to see if it fits.'],
  },
  'tutoring-online': {
    offers: [
      ['Online maths lessons', { subjects: ['maths'] }],
      ['Online English lessons', { subjects: ['languages'], taughtLanguages: ['en'] }],
      ['Economics help online', { subjects: ['economics'] }],
      ['Online chess lessons', { subjects: ['chess'] }],
      ['Online history tutor', { subjects: ['history'] }],
    ],
    requests: [
      ['Online maths help', { subjects: ['maths'] }],
      ['English lessons by video', { subjects: ['languages'], taughtLanguages: ['en'] }],
      ['Help with economics online', { subjects: ['economics'] }],
    ],
    says: ['By video, any evening.', 'Homework help too.', 'Lessons of one hour.'],
  },
  volunteering: {
    offers: [
      ['Park cleanup on Saturdays', { help: ['cleanup'] }],
      ['Food bank shifts in {city}', { help: ['food'] }],
      ['Help at an animal shelter', { help: ['animals'] }],
      ['Tree planting day', { help: ['nature'] }],
    ],
    requests: [
      ['Weekend volunteering in {city}', { help: ['cleanup', 'events'] }],
      ['Help with events', { help: ['events'] }],
      ['Volunteering with animals', { help: ['animals'] }],
    ],
    says: ['Gloves provided.', 'No experience needed.', 'A few hours a month.'],
  },
}

/** Review texts for a deal that went well (7 to 10). */
export const GOOD = ['On time and easy to deal with.', 'Did what was agreed.', 'Friendly and clear about the price.', 'Quick to answer and well prepared.', 'Everything went as planned.', 'Very helpful, thank you.']

/** Review texts for a deal that went so-so (4 to 6). */
export const FAIR = ['Fine in the end, but late.', 'Took longer than said.', 'Hard to reach on the day.', 'Not quite what the listing said.']
