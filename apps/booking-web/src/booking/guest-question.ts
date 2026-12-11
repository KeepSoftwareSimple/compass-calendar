/** The label over the guest's notes: the host's question, or "Notes". */
export const guestNotesLabel = (guestQuestion: string | null | undefined) =>
  guestQuestion ?? "Notes";
