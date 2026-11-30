// Ink story for the optional homepage tour.
window.GAMEBOOK_STORY = `
VAR mod = "Ctrl"

-> keys

=== keys ===
1. Make room in your week
Press [[C]] to create an event at the focused time. Use [[Alt+Shift+Arrow]] to move it an hour.
+ [Next: Find a shortcut] -> palette

=== palette ===
2. Find a shortcut
Press [[{mod}+K]] and type "create event" or "go to today". The command palette shows you the shortcut as you go.
+ [Next: Bring your calendar] -> sync
+ [Back] -> keys

=== sync ===
3. Bring your calendar
Connect Google Calendar or Microsoft Outlook and changes sync both ways. Share a booking link when you want people to pick a time.
+ [Next: Look at the bigger picture] -> life
+ [Back] -> palette

=== life ===
4. Look at the bigger picture
Press [[L]] for Life view. Each dot is a week, so you can see how today's plans fit into a much bigger picture.
+ [Finish the tour] -> end
+ [Back] -> sync

=== end ===
You've seen the shortcuts. Ready to try one? # FINISH
+ [Take the tour again] -> keys
`;
