# Compass

Scheduling apps for masters of time.

- **[Compass Calendar](https://www.compasscalendar.com/calendar)**: the fast calendar.
- **[Compass Calendar Meet](https://www.compasscalendar.com/meet)**: let people book time with you.

## Compass Calendar

Plan your week without getting lost in menus.

- Click a time to add an event. Drag it when plans change.
- Use shortcuts when you want to go faster: type a time to start an event, then move it with the arrow keys.
- Sync your Google and Microsoft calendars.

The [life view](https://www.compasscalendar.com/life?utm_source=github&utm_medium=referral&utm_campaign=readme) shows your existence as a grid of dots. Seeing how few you have left may make you pause before scheduling more busy work. No AI here.

[Try the calendar as a guest](https://www.compasscalendar.com/week?utm_source=github&utm_medium=referral&utm_campaign=readme). No signup required.

## Compass Calendar Meet

A simple Calendly alternative. Share one link, guests pick an open time, and the meeting lands on your calendar.

- Only free times show, checked against your calendar.
- Guests book in their own time zone, no account needed.
- Add buffers between meetings and a daily meeting limit.
- Guests can cancel or reschedule.

[Set up your meeting page](https://www.compasscalendar.com/meet).

## Tech stack

- **Frontend**: React, Zustand, TanStack, Tailwind
- **Backend**: Node, Express, MongoDB
- **Testing**: Bun, React Testing Library, Playwright

## Getting started

| Option | Description | Instructions |
| --- | --- | --- |
| **1. web** | Use Compass now (no signup required). | [compasscalendar.com](https://www.compasscalendar.com?utm_source=github&utm_medium=referral&utm_campaign=readme) |
| **2. local** | Run Compass on your machine. | `bun install`<br><br>`cp compass.example.yaml compass.yaml` <br><br>`bun run dev:web`<br><br>`bun run dev:backend`<br><br>Open [http://localhost:9080](http://localhost:9080). |
| **3. Self-hosted** | Run Compass on your server. | See [the self-hosting guide](./docs/self-hosting/README.md). |

## Resources

- **Docsite**: [docs.compasscalendar.com](https://docs.compasscalendar.com/docs)
- **Changelog**: [compasscalendar.com/changelog](https://www.compasscalendar.com/changelog)
- **Twitter**: [@CompassCalendar](https://x.com/CompassCalendar)
- **LinkedIn**: [Compass Calendar](https://www.linkedin.com/company/compass-calendar)
