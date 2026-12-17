# The screens

`screens/` is the app a person uses, in React, drawn at the site's root. It calls the inside through
`inside/index.ts`, and shows what it answers: it talks to no host, verifier or Stripe itself, holds
no key, and keeps nothing on the device but through the inside, what it remembers and the notice's
last words (below).

**The look** follows the boards in Forest's design system. Two modes from one set of tokens
(`screens/look/tokens.css`), which every screen uses alone: Night, cream on green, and Paper, green
on cream, following the device's own setting unless You's Appearance picks one. Figtree throughout; the name Forest drawn from Fraunces
(`screens/wordmark.tsx`) and the mark from the old app (`screens/mark.tsx`), which is also what
loads: the whole mark breathing as one, only once a wait passes 0.6 s; Phosphor's icons
(`screens/icons.tsx`). Each market has a colour of its own, one of eight from the design system's
palette (`screens/colours.ts`): deep with cream text for a profile that offers, light with green
text for one that looks; cream reads on each deep one at 4.6 to 1 or more, green on each light one
at 7 to 1 or more. One main button a screen. A warning is a sheet
over the screen it is about, which holds the focus and closes on Escape, and once closed leaves one
quiet line. From about 900 pixels wide the places are a rail on the left, and Get verified, in
setup, stands beside the brand, drawn in the other mode, the one place the brand shows there. The
tab icon is the landing page's (`test-page/README.md`).

**The screens in it:**
- Getting in: Start, one button, and under it one quiet link, I already use Forest. Most people
  pressing Start are new, so Start makes a new Forest passkey from the same press, then setup. Where
  the browser can tell without a window that it keeps a Forest passkey (Chrome), Start offers those
  first in its window (`inside/README.md`, Getting in); one picked gets in, setup going on where the
  person stands; closed with none picked, nothing is made, and one line says "Nothing was picked.
  Tap Start again to make a new Forest." Where the browser cannot tell (Safari, Firefox), Start
  makes one at once; where the passkey it made gives its secret only to a press of its own
  (Safari's), Start keeps its id, says it is made, and its button reads Open my passkey, which opens
  exactly that one and never makes another. Where the password manager already keeps a Forest passkey this device used, it
  refuses the first make, the line says so, and the next press makes a new Forest there all the
  same. I already use Forest opens the browser's own window with every Forest passkey it or its
  password manager keeps, and a phone where the browser offers one, and makes none; closed, a
  screen with Use a saved passkey, which opens it again, Use my 24 words, and Back to Start. The
  words make a backup passkey and open Forest with it, starting the Profiles folder where the hosts
  hold none (`inside/README.md`, The backup). Wherever
  a press asks the passkey in use and it gives no answer (gone from its password manager, or the
  window closed), the line under it offers Start again, which forgets this device and shows Start
  (`ui.tsx`), so a passkey that is gone traps nobody.
- Get verified (`screens/pages/verify/`): the face check and the ID check, each after the verifier's
  own text, word for word and in full, and the one tick, labelled with its `agree`, empty, the
  button working only once it is ticked; the ID check's country, the way that also confirms it where
  the verifier has one, its price and the right to cancel above Pay. Above the face check's text,
  one line of the app's own: "This is a test network. Your face and its signature are deleted before
  the real launch." The check's page, and the payment, open in a frame of the app's page (The
  checks); where a frame cannot carry on, the page itself, which sends the person back to the root.
  Back from a check's page, framed or its own, the check's card says "Checking your result…" alone
  while the app asks the verifier every 2 seconds for up to 60 (`flows/result.ts`), since Didit's
  answer can take a few seconds to reach it, then Verified by itself; still unanswered by then, Not
  finished yet and Continue your check. A refusal is a sheet over Get verified; an ID under 18 a screen of its own, whose Close goes back
  to Get verified. Once a check is kept, or once setup is behind the person, the screen is Your
  checks, with no line under its title, as You's row of that name opens it; set up, it is a page
  under You, in the shell. Its cards say nothing of credits: the face card before a check is its
  icon, Face, Free and Take a selfie, and after it, Face and Verified. While the verifier's `GET /`
  says free face checks are not open (`face.open`), the face card before a check is its icon and
  Face alone, "We're out of free face checks. Leave your email and we'll write once there are
  more.", an email field and Let me know, which puts the email on the notify service's waitlist
  (`inside/README.md`, The waitlist; `pages/verify/Waitlist.tsx`); then, on later visits too, a
  check and "Thanks. We'll write once there are more.", as the device keeps that it asked, never the
  email. A bad address says "That doesn't look like an email." under the field; a notify service
  with no waitlist, or none set, leaves "We're out of free face checks." alone. Where the seed is not held, it
  is drawn from what the device remembers (Coming back), asking nothing; only a press asks the
  passkey, then reads where the checks stand before it acts. While the verifier's `GET /` says the
  ID check is not for sale, none can be started: setup and Your checks show Face + ID, with none
  paid for, dimmed, "Not live yet" where its price would be, with nothing to press; a face refusal's sheet says in its quiet line that the ID check opens at the real
  launch, in place of its button. Out of setup, the Face card, once kept, ends with Delete your
  face: a sheet with one line of the app's own, "This closes your Forest: your profiles are closed
  and this passkey is forgotten. You can start again.", then the verifier's `face.deletion` word for
  word, asking nothing, and Delete my face, which asks the passkey only where the seed is not held.
  The face is deleted at once, and nothing offers to undo it. A face deleted ends that Forest: the
  app takes the face off the person's folders and this device, closes every folder they started and
  takes the list of them out (`inside/README.md`, The checks), tells the browser the passkey in use
  is gone where it can (`signalUnknownCredential`), then forgets this device, as Forget this device
  does, and Start shows one line once, "Your face is deleted.", or, where the
  verifier's provider did not answer at once, "Your face is being deleted." (`flows/deletion.ts`).
  Nothing is forgotten till all of it is done: where taking it off fails, the sheet says the face
  is deleted and why, and its button tries again. Read with the seed, a Face card the folders still
  show while the verifier says the face is deleted says so, with Finish deleting, which does the
  rest.
- Setup, once a check is kept: Your first profiles, then Connect your AI; after it, Home. Nothing
  else is offered on the way: the backup passkey waits in Passkeys. Each setup screen, Get verified
  included, has a back arrow at the top left that leads to Start (`pages/LeaveSetup.tsx`): it forgets
  this device, and the Forest stays with its passkey, which Start offers again. Only where a check is
  not finished does one short sheet ask first, saying it stays with this passkey. On Get verified
  that back arrow is the only way out: a person with no check does not use the app, so nothing skips
  it.
- The shell: Home, Messages and You, as tabs on a phone and a rail on a laptop, the rail listing no
  profiles. Home lists the market profiles started, and New profile, as Your first profiles, shows
  each market a person can start a profile in, every one the shapes hold, its roles in a sheet, where Start starts one, with one quiet line under them while
  it does, "This can take up to 30 seconds.", as its proofs are made on the device. People is no market, so no screen
  shows it: not Home, Messages' chips nor the profiles an AI app is offered; the app keeps it underneath for its proof on the index's
  reports list (`inside/README.md`, Trust), read from the list of started folders, and connections
  have no screen yet. Search Forest, one link on the mark's row, Home's top on a phone and the
  rail's on a laptop, with nothing to type, opens the index's front (`INDEX`) in a new tab, where
  the person searches, since leaving the app's tab drops the seed it holds; the app itself asks the
  index nothing.
- You: one card of rows, each its icon, its name and a short detail: Your checks; Credits, a plain
  row, one number at its right for all the person holds (`creditsTotal`; `inside/README.md`, Credits),
  with no page behind it, as nothing is bought on the screens; Your AI;
  Passkeys, with the backups and the 24 words; Email, morning emails, only where a notify service is
  set; About Forest, links to the site and the source, and Write to us, the support address, which a
  press copies; and Appearance, Auto, Light (Paper)
  or Dark (Night), applied at once. Last, in a small card of its own, Forget this device, one row in
  the danger colour, which asks once in a sheet before it forgets.
- Connect your AI, setup's last step: Skip at the top right, then one centred group, the title,
  "Ask your AI to" and what it can then do, big, rolling, and the ways to add one, Add to Claude and
  Add to ChatGPT as two big buttons. Once an AI app connects, the group says so by itself, "Claude is
  connected" with a check, in place of the ways, and Next, going home, is its one button, Skip gone:
  the sign-in screen remembers the AI app at once, which every open tab of that browser takes, and
  where the seed is held the Profiles folder is read again when the tab is back in view
  (`flows/ai-apps.ts`). Your AI, from You, in the column of the You pages, no examples: each AI app
  connected as a row, its name, how many profiles it has and End, then one row, Connect another AI,
  which opens the ways as rows: Add to Claude only while Claude is not connected, Add to ChatGPT
  only while ChatGPT is not, each known by the name its own client document gives, and Another AI.
  With none connected, the ways show at once. It is read from the Profiles folder each time it opens, the
  passkey asked as it opens where the seed is not held, and again when its tab is back in view. The ways: Add to Claude, which opens in a new tab Claude's
  own link to its Add custom connector dialog, Forest's name and the connector's address filled in
  for the person to review and add, and then says on this screen, in two numbered lines, "In Claude,
  press Add." and "Then press Connect: you'll come back here to pick your profiles.", since Claude
  documents no way for its link to start the sign-in by itself; Add to ChatGPT, three steps and the address to copy, since
  ChatGPT has no such link; and Another AI, the address to copy and one line, "This is Forest's
  address for AI apps. In your AI's settings, add a new connector with it." (`pages/ConnectAi.tsx`
  says why no other app is named). And the screen an AI app's sign-in lands on: one compact column,
  centred on a laptop and from the top on a phone, the title naming the AI app, one line, the
  market profiles to tick, and Connect with a quiet Not now right under them. It asks the passkey
  as it opens, any Forest passkey and never only the one that browser remembers, since an AI app's
  sign-in window may remember one from an earlier try that is gone; where the browser refuses a window no press started, or the person closes it, Show
  my profiles asks again. A passkey new to that browser reads where the person stands there as
  Start does. With no market profile yet, "No profiles yet." and Make your first profile, which
  starts one on the same screen and comes back with it ticked, the sign-in asked again of its
  connector, so one past its ten minutes says to start again from the AI app. Connected, the device
  remembers the AI app at once, so Your AI and setup's step show it in every open tab; the same
  column shows a check, "Claude is connected" (the AI app's name), "Paste this in a new Claude
  chat:", the one prompt, which names the Forest connector so the AI app uses it, as a quote with
  Copy beside it (`prompt.ts`), and Back to the AI app, which opens the AI app's own address with
  its code in a new tab and takes this tab home, or to setup's next step, so no tab is left on the
  AI app's page with nothing in it (`flows/hand-back.ts`); where the browser opens no new tab, the
  address opens in this tab, as it does by itself after 45 seconds, as the code it carries lasts a
  minute at our connector. A sign-in Forest cannot take says why, with Go to Home under it. Wherever a screen shows
  nothing without the seed, it asks the passkey as it opens, as this one does: Your AI, and Home
  where this device never read the profiles (`asking.ts`); Start again shows only under a press
  that got no answer.
- Passkeys, from You: one card of two rows. Backup passkey, None or the day each was added, with Add
  or Remove, and Add another under them; read as the page opens when the seed is held, and otherwise
  by the first press of Add, which adds nothing yet. 24 words, with Show: the words under the row,
  one line on what they open, and Hide.
- A backup passkey, wherever a screen offers one (Passkeys, and the 24 words on Start): the passkey made in the press, the stock refilled where it is due, then
  the backup added, its folder funded from the stock where the host asks (`screens/flows/backup.ts`;
  `inside/README.md`, The backup). A stock too short says so: "You need more credits to add a backup
  passkey."
- Email, from You: one line, "One email in the morning when something new is waiting. It says only
  that.", as notify sends it, the field and Turn on; then, waiting for its link or on, the email and
  Turn off.
- A profile (`screens/pages/profile/`): its head in its market's colour, its rating, which opens
  its Reviews, and its listings, each its first photo, title and price. New offer, or New request
  where the role asks, has the market's fields as its shape asks (`inside/README.md`, Listings), each label above its
  field, a field showing once it applies, and photos, shown from memory as the hosts give them back.
  A listing pressed opens filled in, as Edit offer, with Save and, tapped twice, Remove offer.
- Messages (`screens/pages/talk/`): chips for All and each market profile, then the conversations,
  each the other person as one of seven animals, picked from their folder id so a person is always
  the same one. It opens on All. A chip picked stays in the address, and the pages opened from the
  list (a conversation, the other person's page, a review) carry it on, so Back comes to the filter
  the person was on, All unless they picked a chip (`talk/filter.ts`). Only while the seed is held:
  opened without it, Messages, or a conversation, asks the passkey at once, from the press that
  opened it, and where there was none, or the person cancels, it is one
  cue alone, a lock and Open your messages, whose button only waits, its words kept and no mark,
  while the passkey's window is up; once the seed is held, the list. In a conversation, the person's
  first message carries their handshake by itself, signed by the profile's main key
  (`inside/README.md`, Handshakes), and no screen names handshakes: anyone the person writes to can
  then review them. Once the other person's handshake holds, which their first message from the app
  carries, Review: its score empty till set; a review already written opens filled in, with Save and
  a Remove. The other person's page shows the strongest check their folder holds, a test person's
  as "Forest test people, not real", and their rating.
  Tell Forest, a sheet with the support address and a line naming what it is about, each to copy,
  the way to report that Forest's online safety record lists, is at the foot of that page, on each
  review shown, and on the other person's listing in a conversation.
- Hidden on the test network (`screens/hidden.ts`, one list, emptied at the real launch): proofs, so
  no + in a conversation, which gives Proof (a fact from the person's ID check, every tick empty, Send
  proof working once one is ticked) and Photo, not there yet, and no proof received, which is
  otherwise checked by itself when the conversation opens and shown only once its check holds;
  reports, so no Report on the other person's page or under a review, and none in Written by you;
  payments in a conversation and connections, which no screen draws yet. The app still makes the
  proofs on the index's lists by itself (below).
- On a laptop, Home's profiles are cards in a grid, two to four across as the window widens, and
  Messages the list beside the conversation. No screen opens a mail app: where support is named, its
  address shows with a button that copies it (`ui.tsx`). How many conversations have news shows on
  the Messages tab and on each profile,
  never on a row: the inside keeps which they are only as hashes.

You and the pages under it are in the old look still (`screens/look/old.css`), inside the new
shell; Connect your AI, in setup, is in the new one (`screens/look/connect.css`). Home shows no ratings on purpose: the app
never asks an index about several of one person's profiles at once, which would tell it they are one
person's; a profile's own page, and the other person's, ask about that one profile alone.

**Coming back.** A check under way, or a payment, where its page opened on its own, sends the
person back to the root, which takes them to Get verified once a page load, as the device remembers
it. That page load holds no seed, so Get verified asks the passkey once by itself, saying "Checking
your result…" on the check's card, and waits for the check's answer; where the browser refuses a
window no press started, or the person closes it, Continue your check does the same. A reload does
the same. What the device remembers between visits, none of it secret, is the passkey in use, the
checks done and where each stands, the market profiles' labels, where setup stands, and what You's
rows show, as last read: the credits, the AI apps connected (each its id, name, how many profiles
and whether it is ending), and whether morning emails are off, waiting or on, never the email
(`screens/session.ts`). Each change is made on what is kept at that moment, and every tab takes
another's change at once, so a tab left open at an older setup step never writes it back; while the
passkey in use stays the same, setup never goes back from done, so a person who reached Home is
never sent into a setup step again. You reads them again
while it is open and the seed is held, at most once a minute (`screens/flows/you.ts`); a credits
total short of a host is not kept.

**The notice.** While the index the app is set to (`INDEX`) sets a notice, one line shows on top of
every screen, those outside the shell too: `notice` in the JSON the index answers at `GET /`, its
words shown as text, never markup (`readNotice`, `inside/notice.ts`). A missing field, a null, an
empty string, an answer that is not JSON or an index that does not answer is no notice, quietly. So
its words are set in one place, the index's own setting, and the line goes everywhere once that is
removed. It is read once a page load, by itself: nothing waits on it, not the app's start, a passkey
or a screen. It does not close. Its strip is full width, in the button's colours, the inverse of the
page in either mode, and takes the device's safe area on top; the screens that fill the window take
its height off theirs, so nothing is cut off under it (`screens/strip.tsx`, `screens/look/strip.css`).
The last words read are kept for the browser's session (`inside/README.md`, What a device keeps).

Morning emails use our notify service unless `VITE_NOTIFY_URL` names another at build time, whose
origin must then join vercel.json's connect-src; set empty, there is none, and You shows no Email
row. A conversation's news comes off once it is opened here, and a profile started carries its
verification proofs (`inside/README.md`, Proofs) and gets its push address (`inside/README.md`, Morning emails). Post makes each photo ready
before it goes (`readyPhoto`; `inside/README.md`, Listings), and where the listing waits for the stock it says by when
it goes up by itself. Once the seed is held, the first time a page load holds it, the screens settle
the credits, send the listings whose time came and top up one shared profile that is low
(`inside/README.md`, Credits), then make the proofs on the index's lists that are due, ours unless `VITE_INDEX_URL`
names another (`inside/README.md`, Trust).
