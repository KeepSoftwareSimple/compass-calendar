import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { type FC, type ReactNode } from "react";
import { DEMO_VIDEO_ID } from "@web/components/DemoVideo/demo-video.constants";

/**
 * The product demo as a lite embed: a thumbnail button until the viewer asks
 * to play, so nothing loads from YouTube (and no cookies are set) before then.
 */
export const DemoVideo: FC<{
  playing: boolean;
  onPlay: () => void;
  hint?: ReactNode;
}> = ({ playing, onPlay, hint }) => (
  <div className="aspect-video w-full overflow-hidden rounded-lg bg-surface-overlay">
    {playing ? (
      <iframe
        className="size-full"
        src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_ID}?autoplay=1&rel=0`}
        title="Compass demo"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    ) : (
      <button
        type="button"
        className="c-focus-ring group relative size-full"
        onClick={onPlay}
      >
        <img
          className="size-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
          src={`https://i.ytimg.com/vi/${DEMO_VIDEO_ID}/hqdefault.jpg`}
          alt=""
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 font-medium text-sm text-text shadow-lg">
            <PlayIcon weight="fill" aria-hidden />
            Watch Compass in action
            {hint}
          </span>
        </span>
      </button>
    )}
  </div>
);
