// The story, written in ink (https://github.com/inkle/ink). This is the only
// file a copywriter needs to touch. gamebook.js compiles it in the browser.
//
// Shape: one start screen with three paths (returning, new, just looking),
// a short guided tour, and exits to the app from every screen.
//
// Ink cheat sheet: "=== name ===" starts a scene, "+ [text]" is a choice,
// "-> name" jumps to a scene, and "# TAG" sends a signal to the page:
//   # CLEAR         wipe the screen
//   # LAUNCH        open the Compass app as a guest
//   # SIGNIN        open the Compass sign-in
//   # SIGNUP        open the Compass signup
//   # DEMO          let the C key choose the first option
//   # COPY          copy the app link (mobile handoff)
//   # EMAIL         show the "email me the link" form (mobile handoff)
//   # LINK: docs    open a link from journey.js
// gamebook.js sets "returning", "mobile" and "mod" (the visitor's own
// shortcut key: the Command symbol on a Mac, Ctrl elsewhere) before the
// story starts.
// Wrap key names in [[ ]] to show them as keycaps: "press [[{mod}+K]]".
// Avoid "//" inside story text (ink reads it as a comment) and em-dashes.
window.GAMEBOOK_STORY = `
VAR returning = false
VAR mobile = false
VAR mod = "Ctrl"

-> boot

=== boot ===
# CLEAR
COMPASS CALENDAR
A calendar you run from your keyboard.
{returning: Welcome back. This browser has signed in to Compass before.}
Where do you want to start?
+ {returning} [Continue to my calendar] -> try
+ [I am new. What is Compass?] -> what
+ [Try the calendar now (no signup required)] -> try
+ {not returning} [Create an account] -> signup

=== what ===
# CLEAR
THE SHORT VERSION
Compass is a calendar app for people who would rather type than click.
1. Every action has a keyboard shortcut.
2. It syncs with Google Calendar and Microsoft Outlook.
3. It is minimal and open source, and you can try it without an account.
+ [Show me, one thing at a time (1 minute)] -> tour_1
+ [Try the calendar now (no signup required)] -> try
+ [Back to the start] -> boot

=== look ===
# CLEAR
LOOK AROUND
None of this needs an account.
+ [Take the 4-stop tour (1 minute)] -> tour_1
+ {not mobile} [Open the real calendar as a guest] -> try
+ [Read the blog, docs and source] -> manual
+ [Back to the start] -> boot

=== tour_1 ===
# CLEAR
STOP 1 OF 4: THE KEYS
MONDAY. 8:59 AM. A double booking lunges out of Tuesday.
Press [[C]] to create a demo event, or choose it below. # DEMO
+ [Create a demo event] -> tour_1_key
+ [Skip to the next stop] -> tour_2

=== tour_1_key ===
MONDAY · 10:00 AM    New event
In Compass, [[C]] adds an event at the focused time.
-> tour_1_next

=== tour_1_next ===
+ [Next stop] -> tour_2
+ [That is enough. Try the calendar.] -> try
+ [Back to the start] -> boot

=== tour_2 ===
# CLEAR
STOP 2 OF 4: THE QUIET
A simple week view gives your events room to breathe. Move an event with a shortcut and keep planning.
+ [Next stop] -> tour_3
+ [Try the calendar] -> try
+ [Back to the start] -> boot

=== tour_3 ===
# CLEAR
STOP 3 OF 4: THE PALETTE
You forget a shortcut. It happens.
You press [[{mod}+K]] and type what you want, like "create event" or "go to today". The palette finds it, runs it, and shows you its key for next time.
You never have to memorize the list up front.
+ [Next stop] -> tour_4
+ [Try the calendar] -> try
+ [Back to the start] -> boot

=== tour_4 ===
# CLEAR
STOP 4 OF 4: THE BRIDGE
Google Calendar and Microsoft Outlook sync both ways. Share a meeting link so someone else can pick a time.
+ [Finish the tour] -> tour_end

=== tour_end ===
# CLEAR
THAT IS COMPASS
A keyboard calendar.
What next?
+ [Try the calendar now (no signup required)] -> try
+ {not returning} [Create an account] -> signup
+ {not returning} [Log in] -> signin
+ [Read the blog, docs and source] -> manual
+ [Back to the start] -> boot

=== manual ===
# CLEAR
READ MORE
Compass is open source under the MIT license. Run it locally or self-host it.
+ [blog] -> manual_blog
+ [docs] -> manual_docs
+ [Source on GitHub] -> manual_github
+ [changelog] -> manual_changelog
+ [Back] -> look

=== manual_docs ===
Opening the docs. # LINK: docs
-> manual_again

=== manual_github ===
Opening GitHub. # LINK: github
-> manual_again

=== manual_blog ===
Opening the blog. # LINK: blog
-> manual_again

=== manual_changelog ===
Opening the changelog. # LINK: changelog
-> manual_again

=== manual_again ===
+ [Read something else] -> manual
+ [Try the calendar] -> try
+ [Back to the start] -> boot

=== try ===
{mobile: -> on_a_phone}
# CLEAR
{returning: Opening your calendar.|Opening Compass as a guest. Your events stay in this browser until you create an account.}
LOADING YOUR WEEK... # LAUNCH
-> END

=== signin ===
{mobile: -> on_a_phone}
# CLEAR
OPENING SIGN IN... # SIGNIN
-> END

=== signup ===
{mobile: -> on_a_phone}
# CLEAR
OPENING SIGN UP... # SIGNUP
-> END

=== on_a_phone ===
# CLEAR
ONE THING FIRST
Compass is designed for the web on a desktop or laptop, where you have a keyboard. It does not work on phones yet.
We can email you a link, so it is waiting the next time you sit down at your computer.
+ [Email me the link] -> email_me
+ [Copy the link instead] -> copy_link
+ [Keep looking around here] -> look

=== email_me ===
# CLEAR
EMAIL ME THE LINK
Where should we send it? # EMAIL
+ [Nvm, go back] -> on_a_phone

=== email_sent ===
# CLEAR
SENT
Check your inbox for a link to compasscalendar.com. Open it on your computer and press C.
-> phone_again

=== copy_link ===
Open the desktop link on a laptop or desktop. # COPY
-> phone_again

=== phone_again ===
+ [Take the 4-stop tour] -> tour_1
+ [Back to the start] -> boot
`;
