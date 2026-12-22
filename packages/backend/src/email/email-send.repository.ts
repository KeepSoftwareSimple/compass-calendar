import {
  type ClientSession,
  type Filter,
  type MatchKeysAndValues,
  type ObjectId,
} from "mongodb";
import { isOnlyDuplicateKeyError } from "@core/util/mongo-duplicate-key.util";
import mongoService from "@backend/common/services/mongo.service";
import { EMAIL_SEND_MAX_ATTEMPTS } from "@backend/email/email.constants";
import {
  type EmailSendRecord,
  EmailSendRecordSchema,
} from "@backend/email/email-send.record";

const parseRecord = (record: { deliveredAt?: Date | null }): EmailSendRecord =>
  EmailSendRecordSchema.parse({
    ...record,
    deliveredAt: record.deliveredAt ?? null,
  });

const truncateError = (error: string): string => error.trim().slice(0, 500);

/**
 * The write every status transition below makes: patch the matched row and
 * return it parsed, or null when nothing matched (another attempt already
 * settled it, or the filter's own guard excluded the row). `updatedAt` moves
 * with every patch, and `fields` receives that same instant so a transition
 * stamping its own timestamp records it identically.
 */
const patchRow = async (
  filter: Filter<EmailSendRecord>,
  fields: (now: Date) => MatchKeysAndValues<EmailSendRecord>,
): Promise<EmailSendRecord | null> => {
  const now = new Date();
  const patch = fields(now);
  const result = await mongoService.emailSend.findOneAndUpdate(
    filter,
    {
      $set: { ...patch, updatedAt: now },
      ...(patch.status && patch.status !== "queued"
        ? { $unset: { "reflection.prepared": "" } }
        : {}),
    },
    { returnDocument: "after" },
  );
  return result ? parseRecord(result) : null;
};

export type InsertEmailSendInput = Omit<
  EmailSendRecord,
  | "createdAt"
  | "updatedAt"
  | "attemptCount"
  | "lastError"
  | "providerMessageId"
  | "sentAt"
  | "deliveredAt"
> & {
  attemptCount?: number;
  lastError?: string | null;
  providerMessageId?: string | null;
  sentAt?: Date | null;
  deliveredAt?: Date | null;
};

class EmailSendRepository {
  async insertMany(
    rows: InsertEmailSendInput[],
    session?: ClientSession,
  ): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    const now = new Date();
    const records = rows.map((row) =>
      EmailSendRecordSchema.parse({
        ...row,
        attemptCount: row.attemptCount ?? 0,
        lastError: row.lastError ?? null,
        providerMessageId: row.providerMessageId ?? null,
        sentAt: row.sentAt ?? null,
        deliveredAt: row.deliveredAt ?? null,
        createdAt: now,
        updatedAt: now,
      }),
    );
    if (session?.inTransaction()) {
      // A duplicate-key error aborts a Mongo transaction even if the caller
      // catches it. Signup can enqueue the same trial email twice (billing,
      // then welcome enrollment), so make the insert a no-op for existing IDs.
      await mongoService.emailSend.bulkWrite(
        records.map(({ _id, ...record }) => ({
          updateOne: {
            filter: { _id },
            update: { $setOnInsert: record },
            upsert: true,
          },
        })),
        { ordered: false, session },
      );
      return;
    }
    try {
      await mongoService.emailSend.insertMany(records, {
        ordered: false,
        session,
      });
    } catch (error) {
      if (!isOnlyDuplicateKeyError(error)) {
        throw error;
      }
    }
  }

  async claimDue(
    now: Date,
    limit: number,
    leaseMs: number,
  ): Promise<EmailSendRecord[]> {
    const leaseUntil = new Date(now.getTime() + leaseMs);
    const claimed: EmailSendRecord[] = [];
    for (let index = 0; index < limit; index += 1) {
      const result = await mongoService.emailSend.findOneAndUpdate(
        {
          status: "queued",
          nextAttemptAt: { $lte: now },
        },
        {
          $set: { nextAttemptAt: leaseUntil, updatedAt: now },
        },
        { sort: { nextAttemptAt: 1 }, returnDocument: "after" },
      );
      if (!result) {
        break;
      }
      claimed.push(parseRecord(result));
    }
    return claimed;
  }

  async markSent(
    id: string,
    providerMessageId: string,
  ): Promise<EmailSendRecord | null> {
    return patchRow({ _id: id, status: "queued" }, (now) => ({
      status: "sent",
      providerMessageId,
      sentAt: now,
      lastError: null,
    }));
  }

  async isQueued(id: string): Promise<boolean> {
    const row = await mongoService.emailSend.findOne(
      { _id: id, status: "queued" },
      { projection: { _id: 1 } },
    );
    return row !== null;
  }

  async markSkipped(
    id: string,
    reason: string,
  ): Promise<EmailSendRecord | null> {
    return patchRow({ _id: id }, () => ({
      status: "skipped",
      lastError: truncateError(reason),
    }));
  }

  async markCanceled(id: string): Promise<EmailSendRecord | null> {
    return patchRow({ _id: id }, () => ({ status: "canceled" }));
  }

  async deferNextAttempt(
    id: string,
    nextAttemptAt: Date,
  ): Promise<EmailSendRecord | null> {
    return patchRow({ _id: id, status: "queued" }, () => ({ nextAttemptAt }));
  }

  // One more attempt left requeues at `nextAttemptAt`; the last one fails
  // terminally. The attempt count is read first rather than $inc'd so the
  // decision and the stored count come from the same value.
  async recordFailure(
    id: string,
    error: string,
    nextAttemptAt: Date,
  ): Promise<EmailSendRecord | null> {
    const existing = await mongoService.emailSend.findOne({ _id: id });
    if (!existing) {
      return null;
    }
    const attemptCount = parseRecord(existing).attemptCount + 1;
    const lastError = truncateError(error);
    const exhausted = attemptCount >= EMAIL_SEND_MAX_ATTEMPTS;
    return patchRow({ _id: id, status: "queued" }, () =>
      exhausted
        ? { status: "failed", attemptCount, lastError }
        : { status: "queued", attemptCount, lastError, nextAttemptAt },
    );
  }

  async deleteAllByUser(
    userId: ObjectId,
    session?: ClientSession,
  ): Promise<number> {
    const result = await mongoService.emailSend.deleteMany(
      { userId },
      { session },
    );
    return result.deletedCount;
  }

  async cancelQueuedForUser(userId: ObjectId): Promise<number> {
    const now = new Date();
    const result = await mongoService.emailSend.updateMany(
      // Guest reminders belong to the host's guests, not the host's inbox.
      { userId, status: "queued", sequence: { $ne: "booking-guest" } },
      {
        $set: { status: "canceled", updatedAt: now },
        $unset: { "reflection.prepared": "" },
      },
    );
    return result.modifiedCount;
  }

  async cancelQueuedForUserBySequence(
    userId: ObjectId,
    sequence: EmailSendRecord["sequence"],
  ): Promise<number> {
    const now = new Date();
    const result = await mongoService.emailSend.updateMany(
      { userId, sequence, status: "queued" },
      {
        $set: { status: "canceled", updatedAt: now },
        $unset: { "reflection.prepared": "" },
      },
    );
    return result.modifiedCount;
  }

  async cancelQueuedReflection(
    userId: ObjectId,
    includeOnboarding = false,
  ): Promise<number> {
    const sequenceFilter: Filter<EmailSendRecord> = includeOnboarding
      ? {
          $or: [
            { sequence: "reflection" },
            { sequence: "welcome", stepKey: "weekly-review" },
          ],
        }
      : { sequence: "reflection" };
    const now = new Date();
    const result = await mongoService.emailSend.updateMany(
      {
        userId,
        status: "queued",
        ...sequenceFilter,
      },
      {
        $set: { status: "canceled", updatedAt: now },
        $unset: { "reflection.prepared": "" },
      },
    );
    await mongoService.emailSend.updateMany(
      {
        userId,
        status: "canceled",
        ...sequenceFilter,
      },
      { $unset: { "reflection.prepared": "" } },
    );
    return result.modifiedCount;
  }

  async findByProviderMessageId(
    providerMessageId: string,
  ): Promise<EmailSendRecord | null> {
    const result = await mongoService.emailSend.findOne({ providerMessageId });
    return result ? parseRecord(result) : null;
  }

  // Analytics attribute unsubscribe and suppression to the last email the
  // user actually received. Sorting by `updatedAt` instead would pick a row
  // the same request just canceled.
  async findLastSentStepKey(userId: ObjectId): Promise<string | undefined> {
    const row = await mongoService.emailSend.findOne(
      { userId, status: "sent" },
      { sort: { sentAt: -1 }, projection: { stepKey: 1 } },
    );
    return row?.stepKey;
  }

  // The `deliveredAt: null` guard makes this idempotent: a replayed provider
  // webhook matches nothing and returns null rather than restamping.
  async markDelivered(
    providerMessageId: string,
  ): Promise<EmailSendRecord | null> {
    return patchRow({ providerMessageId, deliveredAt: null }, (now) => ({
      deliveredAt: now,
    }));
  }
}

export const emailSendRepository = new EmailSendRepository();
