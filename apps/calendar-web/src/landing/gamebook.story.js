// The story, written in ink (https://github.com/inkle/ink). This is the only
// file a copywriter needs to touch. gamebook.js compiles it in the browser.
//
// Shape: a start screen that pitches Compass up front, a 3-stop tour that
// shows it with small pictures, and exits to the app from every screen.
//
// Ink cheat sheet: "=== name ===" starts a scene, "+ [text]" is a choice,
// "-> name" jumps to a scene, and "# TAG" sends a signal to the page:
//   # CLEAR         wipe the screen
//   # LAUNCH        open the Compass app as a guest
//   # SIGNIN        open the Compass sign-in
//   # SIGNUP        open the Compass signup
//   # DEMO          let the C key choose the first option
//   # ART           show this line as a picture: no typing, no wrapping
//   # COPY          copy the app link (mobile handoff)
//   # EMAIL         show the "email me the link" form (mobile handoff)
//   # LINK: docs    open a link from journey.js
// gamebook.js sets "returning", "mobile" and "mod" (the visitor's own
// shortcut key: the Command symbol on a Mac, Ctrl elsewhere) before the
// story starts.
// Wrap key names in [[ ]] to show them as keycaps: "press [[{mod}+K]]".
// ink collapses repeated spaces, so pictures use dots for blank space.
// Avoid "//" inside story text (ink reads it as a comment) and em-dashes.
window.GAMEBOOK_STORY = `
VAR returning = false
VAR mobile = false
VAR mod = "Ctrl"

-> boot

=== boot ===
# CLEAR
COMPASS CALENDAR
A keyboard calendar that makes scheduling almost fun.
{returning: Welcome back. This browser has signed in to Compass before.|Plan your week without touching the mouse. Press a key and it is on the calendar.}
No clutter. No AI. Syncs with Google Calendar and Outlook.
+ {returning} [Continue to my calendar] -> try
+ [Show me (30 seconds)] -> tour_1
+ [Try it now (no signup)] -> try
+ {not returning} [Create an account] -> signup

=== tour_1 ===
# CLEAR
1 OF 3: ONE KEY, ONE EVENT
.------ MONDAY ------. # ART
: 09:00 ............ : # ART
: 10:00 ............ : # ART
: 11:00 ............ : # ART
'--------------------' # ART
Your week, in a terminal. Press [[C]] to add an event. # DEMO
+ [Create an event] -> tour_1_key
+ [Skip] -> tour_2

=== tour_1_key ===
# CLEAR
1 OF 3: ONE KEY, ONE EVENT
.------ MONDAY ------. # ART
: 09:00 ............ : # ART
: 10:00 [New event]. : # ART
: 11:00 ............ : # ART
'--------------------' # ART
That was it. No clicking, no form. In Compass every action works like that.
+ [Next] -> tour_2
+ [That is enough. Let me try it.] -> try

=== tour_2 ===
# CLEAR
2 OF 3: NOTHING TO MEMORIZE
Forgot a shortcut? Press [[{mod}+K]] and type what you want, like "go to today".
Compass runs it and shows you the key, so next time you are faster.
+ [Next] -> tour_3
+ [Try it now] -> try

=== tour_3 ===
# CLEAR
3 OF 3: THE LIFE VIEW
o o o o o o o o o o o o o o o # ART
o o o o o o o o o o o o o o o # ART
o o o . . . . . . . . . . . . # ART
. . . . . . . . . . . . . . . # ART
. . . . . . . . . . . . . . . # ART
. . . . . . . . . . . . . . . # ART
Each dot is a year of your life. The filled ones are behind you.
Seeing how few are left makes it easier to say no to busy work.
+ [Next] -> tour_end
+ [Try it now] -> try

=== tour_end ===
# CLEAR
THAT IS COMPASS
Fast to plan in. Calm to look at. Free and open source.
Try it right now. Your events stay in this browser until you make an account.
+ [Try it now (no signup)] -> try
+ {not returning} [Create an account] -> signup
+ {not returning} [Log in] -> signin
+ [Read the docs and source] -> manual
+ [Start over] -> boot

=== manual ===
# CLEAR
READ MORE
Compass is open source under the MIT license. Run it locally or self-host it.
+ [blog] -> manual_blog
+ [docs] -> manual_docs
+ [Source on GitHub] -> manual_github
+ [changelog] -> manual_changelog
+ [Back] -> tour_end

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
+ [Show me what it is] -> tour_1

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
+ [Take the 30 second tour] -> tour_1
+ [Back to the start] -> boot
`;
