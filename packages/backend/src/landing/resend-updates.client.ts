import { z } from "zod/v4";

const KitSubscribers = z.object({
  subscribers: z.array(z.object({ state: z.string() })),
});
const ResendContact = z.object({ id: z.string(), unsubscribed: z.boolean() });

/** The caller is responsible for proving a fresh opt-in before calling this. */
export async function subscribeToResendUpdates(
  email: string,
  config: { kitApiKey: string; resendApiKey: string; segmentId: string },
): Promise<boolean> {
  const encodedEmail = encodeURIComponent(email);
  // A single shared timeout keeps the best-effort opt-in from holding up the reminder.
  const signal = AbortSignal.timeout(8_000);
  const legacy = await fetch(
    `https://api.kit.com/v4/subscribers?email_address=${encodedEmail}&per_page=1&status=all&slim=true`,
    { headers: { "X-Kit-Api-Key": config.kitApiKey }, signal },
  );
  if (!legacy.ok) throw new Error("Kit unsubscribe lookup failed");
  if (
    KitSubscribers.parse(await legacy.json()).subscribers.some(
      ({ state }) => state !== "active",
    )
  ) {
    return false;
  }

  const contacts = "https://api.resend.com/contacts";
  const headers = { Authorization: `Bearer ${config.resendApiKey}` };
  const lookup = await fetch(`${contacts}/${encodedEmail}`, {
    headers,
    signal,
  });
  if (lookup.status === 404) {
    // Do not supply unsubscribed:false, even on create.
    const created = await fetch(contacts, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ email, segments: [{ id: config.segmentId }] }),
      signal,
    });
    if (!created.ok) throw new Error("Resend update contact creation failed");
    return true;
  }
  if (!lookup.ok) throw new Error("Resend contact lookup failed");
  const contact = ResendContact.parse(await lookup.json());
  if (contact.unsubscribed) return false;

  const assigned = await fetch(
    `${contacts}/${encodeURIComponent(contact.id)}/segments/${encodeURIComponent(config.segmentId)}`,
    { method: "POST", headers, signal },
  );
  if (!assigned.ok) throw new Error("Resend update segment assignment failed");
  return true;
}
