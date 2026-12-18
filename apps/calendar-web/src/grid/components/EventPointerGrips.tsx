import { GRID_POINTER_GRIP } from "@web/grid/interaction/grid-pointer-geometry";

export function EventPointerGrips({
  kind,
  start = true,
  end = true,
}: {
  kind: "all-day" | "timed";
  start?: boolean;
  end?: boolean;
}) {
  const timed = kind === "timed";
  return (
    <>
      {start && (
        <span
          aria-hidden="true"
          {...{ [GRID_POINTER_GRIP]: "start" }}
          className={
            timed
              ? "absolute inset-x-1 top-0 z-10 h-1.5 max-h-[32%] cursor-ns-resize hover:border-current hover:border-t-2"
              : "absolute inset-y-0 left-0 z-10 w-1.5 cursor-ew-resize hover:border-current hover:border-l-2"
          }
        />
      )}
      {end && (
        <span
          aria-hidden="true"
          {...{ [GRID_POINTER_GRIP]: "end" }}
          className={
            timed
              ? "absolute inset-x-1 bottom-0 z-10 h-1.5 max-h-[32%] cursor-ns-resize hover:border-current hover:border-b-2"
              : "absolute inset-y-0 right-0 z-10 w-1.5 cursor-ew-resize hover:border-current hover:border-r-2"
          }
        />
      )}
    </>
  );
}
