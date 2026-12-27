import { lazyRouteComponent } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { deferPhoneRoutePreload } from "./defer-phone-route-preload";
import { afterEach, describe, expect, it, mock } from "bun:test";

const originalUaData = Object.getOwnPropertyDescriptor(
  navigator,
  "userAgentData",
);

const setPhone = (mobile: boolean) => {
  Object.defineProperty(navigator, "userAgentData", {
    value: { mobile },
    configurable: true,
  });
};

afterEach(() => {
  if (originalUaData) {
    Object.defineProperty(navigator, "userAgentData", originalUaData);
  } else {
    Reflect.deleteProperty(navigator, "userAgentData");
  }
});

const createComponent = () => {
  const importer = mock(async () => ({ View: () => <div>Week grid</div> }));
  const View = deferPhoneRoutePreload(lazyRouteComponent(importer, "View"));
  return { importer, View };
};

describe("deferPhoneRoutePreload", () => {
  it("retains the normal desktop preload and component", async () => {
    setPhone(false);
    const { View, importer } = createComponent();
    await View.preload?.();
    expect(importer).toHaveBeenCalledTimes(1);
    render(<View />);
    expect(screen.getByText("Week grid")).toBeInTheDocument();
  });

  it("skips phone preloading but can still load if the outlet renders", async () => {
    setPhone(true);
    const { View, importer } = createComponent();
    await View.preload?.();
    expect(importer).not.toHaveBeenCalled();
    await act(async () => {
      render(
        <Suspense fallback={<div>Loading week</div>}>
          <View />
        </Suspense>,
      );
    });
    expect(screen.getByText("Week grid")).toBeInTheDocument();
    expect(importer).toHaveBeenCalledTimes(1);
  });
});
