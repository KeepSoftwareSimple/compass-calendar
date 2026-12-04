import { FetchInterceptor } from "@mswjs/interceptors/fetch/web";
import { defineNetwork, InterceptorSource } from "msw/experimental";
import { globalHandlers } from "./mock.handlers";

// Bun's fetch bypasses the Node socket hooks used by MSW's Node preset.
// The web interceptor wraps fetch directly and works with our jsdom setup.
export const server = defineNetwork({
  handlers: globalHandlers,
  sources: [new InterceptorSource({ interceptors: [new FetchInterceptor()] })],
  onUnhandledFrame: "error",
  context: { quiet: true },
});
