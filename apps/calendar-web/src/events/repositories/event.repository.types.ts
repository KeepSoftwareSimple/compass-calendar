import { type EventId } from "@core/types/domain-primitives";
import { type Event } from "@core/types/event.contracts";
import {
  type CreateEventInput,
  type DeleteEventResponse,
  type EventListQuery,
  type RecurrenceScope,
  type ReplaceEventInput,
} from "@core/types/event-command.contracts";

export interface EventRepository {
  list(query: EventListQuery, signal?: AbortSignal): Promise<Event[]>;
  create(input: CreateEventInput): Promise<Event>;
  replace(
    id: EventId,
    input: ReplaceEventInput,
    signal?: AbortSignal,
  ): Promise<Event>;
  // Resolves with the guest who was told, when the delete cancelled a booking.
  delete(
    id: EventId,
    scope: RecurrenceScope,
  ): Promise<DeleteEventResponse | undefined>;
}
