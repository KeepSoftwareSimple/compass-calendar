import { type ObjectId } from "mongodb";
import { type Schema_User } from "@core/types/user.types";
import mongoService from "@backend/common/services/mongo.service";
import { ownsEmail } from "@backend/email/email-confirmation";
import { type WelcomeSequenceUser } from "@backend/email/welcome-sequence";

export async function loadWelcomeSequenceUser(
  userId: ObjectId,
): Promise<
  (WelcomeSequenceUser & { email: string; ownsEmail: boolean }) | null
> {
  const user = await mongoService.user.findOne({ _id: userId });
  if (!user) {
    return null;
  }
  const typed = user as Schema_User & { _id: ObjectId };
  const page = await mongoService.bookingPage.findOne(
    { userId },
    { projection: { _id: 1, enabled: 1 } },
  );
  const meet = page
    ? {
        enabled: page.enabled === true,
        bookings: await mongoService.bookingReservation.countDocuments(
          { pageId: page._id },
          { limit: 1 },
        ),
      }
    : undefined;

  return {
    email: typed.email,
    firstName: typed.firstName,
    billing: typed.billing,
    emailPreferences: typed.emailPreferences,
    isSynthetic: typed.isSynthetic,
    ownsEmail: ownsEmail(typed),
    ...(meet ? { meet } : {}),
  };
}
