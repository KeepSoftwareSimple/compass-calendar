import { KEYMAP } from "@core/shortcuts/keymap";
import { type ShortcutTipPart } from "@web/shortcuts/tips/shortcut-tips.data";

export type FaqItem = {
  question: string;
  answer: string | readonly ShortcutTipPart[];
};

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "Who is Compass for?",
    answer:
      "Compass is for anyone who wants to spend less time managing their calendar.",
  },
  {
    question: "How is Compass different?",
    answer:
      "Add an event from the grid without leaving your week. Move it with a drag, or use shortcuts to skip the extra steps.",
  },
  {
    question: "Do I have to use the keyboard?",
    answer:
      "No. Click to add or open an event and drag to move it. Use shortcuts whenever they save you time.",
  },
  {
    question: "Does it work with Google Calendar and Outlook?",
    answer:
      "Yes. Your Google Calendar and Microsoft Outlook events sync both ways, so changes you make in Compass show up there, and the other way around.",
  },
  {
    question: "Where can I learn the shortcuts?",
    answer: [
      "Try a practice round when you have a minute. Hints appear as you go, and ",
      { key: "?" },
      " opens the full legend. ",
      { keys: KEYMAP.commandPalette.keycaps },
      " opens a command palette for anything you can't remember.",
    ],
  },
  {
    question: "Can I trust you?",
    answer:
      "Yes. Compass has been around since 2021. We're open-source, bootstrapped, and have no plans of stopping.",
  },
];
