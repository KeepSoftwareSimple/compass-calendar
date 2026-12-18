import {
  MEET_SCENE_BOOKED,
  MEET_SCENE_DAYS,
  MEET_SCENE_HOST,
  MEET_SCENE_INVITE,
  MEET_SCENE_MEETING,
  MEET_SCENE_TIME_ZONE,
  MEET_SCENE_TITLE,
  MEET_SCENE_WAITING,
} from "@booking-web/landing/meet-landing.copy";
import { PixelIcon } from "@booking-web/landing/PixelIcon";
import { type CSSProperties } from "react";
import { CompassRose } from "@web/landing/marketing/CompassRose";

const depth = (value: number) => ({ "--depth": value }) as CSSProperties;

/**
 * The hero illustration: a booking window where a guest picks a time, the
 * slot fills and an invite goes out. Decorative; the copy beside it says it.
 */
export function MeetHeroScene() {
  return (
    <div className="meet-scene" aria-hidden="true">
      <div className="meet-layer meet-layer-rose" style={depth(-0.6)}>
        <CompassRose className="meet-rose" />
      </div>

      <div className="meet-layer meet-layer-window" style={depth(0.25)}>
        <div className="meet-win">
          <div className="meet-tb">
            <span className="meet-tb-box" />
            <span className="meet-stripes" />
            <span className="meet-tbt">{MEET_SCENE_TITLE}</span>
            <span className="meet-stripes" />
          </div>
          <div className="meet-scene-body">
            <div className="meet-scene-host">
              <span className="meet-avatar">AC</span>
              <span>
                <span className="meet-scene-name">{MEET_SCENE_HOST}</span>
                <span className="meet-scene-meta">{MEET_SCENE_MEETING}</span>
              </span>
            </div>
            <div className="meet-days">
              {MEET_SCENE_DAYS.map(({ day, slots }) => (
                <div key={day} className="meet-day">
                  <span className="meet-day-label">{day}</span>
                  {slots.map((slot, index) =>
                    slot ? (
                      <span
                        key={slot}
                        className={
                          slot === MEET_SCENE_BOOKED.time
                            ? "meet-slot is-target"
                            : "meet-slot"
                        }
                      >
                        {slot}
                        {slot === MEET_SCENE_BOOKED.time ? (
                          <PixelIcon
                            name="cursor"
                            scale={2}
                            className="meet-cursor"
                          />
                        ) : null}
                      </span>
                    ) : (
                      // biome-ignore lint/suspicious/noArrayIndexKey: busy slots have no other identity.
                      <span key={index} className="meet-slot is-busy" />
                    ),
                  )}
                </div>
              ))}
            </div>
            <div className="meet-scene-status">
              <span className="meet-scene-waiting">
                <span className="meet-pulse" />
                {MEET_SCENE_WAITING}
              </span>
              <div className="meet-toast">
                <PixelIcon name="check" scale={2} />
                {MEET_SCENE_BOOKED.label}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="meet-layer meet-layer-zone" style={depth(0.7)}>
        <span className="meet-chip meet-chip-zone">{MEET_SCENE_TIME_ZONE}</span>
      </div>

      <div className="meet-layer meet-layer-invite" style={depth(1)}>
        <span className="meet-chip meet-chip-invite">
          <PixelIcon name="envelope" scale={2} />
          {MEET_SCENE_INVITE}
        </span>
      </div>
    </div>
  );
}
