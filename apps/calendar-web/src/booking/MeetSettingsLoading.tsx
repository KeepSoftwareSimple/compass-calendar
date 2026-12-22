import { PixelCompass } from "@web/components/PixelCompass/PixelCompass";

/** While the meeting page settings load: the spinning compass, not bare text. */
export function MeetSettingsLoading() {
  return (
    <div aria-busy="true" className="flex items-center gap-3" role="status">
      <PixelCompass className="size-8 shrink-0" />
      <p className="text-sm text-text-muted">Loading meeting settings…</p>
    </div>
  );
}
