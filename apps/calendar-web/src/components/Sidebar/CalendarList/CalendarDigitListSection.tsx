import { type ComponentProps, type ReactNode } from "react";
import { type Calendar } from "@core/types/calendar.contracts";
import {
  CalendarRow,
  calendarRowDisplayName,
} from "@web/components/Sidebar/CalendarList/CalendarRow";
import { useCalendarDigitPick } from "@web/components/Sidebar/CalendarList/useCalendarDigitPick";

export function CalendarDigitListSection({
  calendars,
  children,
  listId,
  onlyCalendarId,
  onlyKeyFor,
  onToggle,
  onToggleOnly,
  rowLabel,
  showOnlyKeys = false,
  ...sectionProps
}: {
  calendars: Calendar[];
  children?: ReactNode;
  listId?: string;
  onlyCalendarId?: string;
  /** The row's sidebar-wide Shift+digit key. */
  onlyKeyFor?: (calendar: Calendar) => string | undefined;
  onToggle: (calendar: Calendar, displayName: string) => void;
  onToggleOnly?: (calendar: Calendar, displayName: string) => void;
  rowLabel?: (calendar: Calendar) => string | undefined;
  /** Shift is held: every row shows its Only key. */
  showOnlyKeys?: boolean;
} & Omit<ComponentProps<"section">, "onToggle">) {
  const { pickKeyFor, sectionProps: digitProps } = useCalendarDigitPick({
    calendars,
    onPick: (calendar) =>
      onToggle(
        calendar,
        calendarRowDisplayName(calendar, rowLabel?.(calendar)),
      ),
  });

  return (
    <section {...sectionProps} {...digitProps}>
      {children}
      {calendars.length > 0 ? (
        <ul className="flex flex-col gap-1.5" id={listId}>
          {calendars.map((calendar, index) => (
            <CalendarRow
              calendar={calendar}
              isOnly={calendar.id === onlyCalendarId}
              key={calendar.id}
              label={rowLabel?.(calendar)}
              onlyKey={onlyKeyFor?.(calendar)}
              onToggle={onToggle}
              onToggleOnly={onToggleOnly}
              pickKey={pickKeyFor(index)}
              showOnlyKey={showOnlyKeys}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
