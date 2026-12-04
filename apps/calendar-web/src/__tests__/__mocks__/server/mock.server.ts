import { type FetchInterceptor as NodeFetchInterceptor } from "@mswjs/interceptors/fetch";
import { FetchInterceptor } from "@mswjs/interceptors/fetch/web";
import { defineNetwork, InterceptorSource } from "msw/experimental";
import { globalHandlers } from "./mock.handlers";

// Bun's fetch bypasses the Node socket hooks used by MSW's Node preset.
// The web interceptor wraps fetch directly. Its browser and Node builds
// expose the same interface but declare separate private members.
const fetchInterceptor =
  new FetchInterceptor() as unknown as NodeFetchInterceptor;

export const server = defineNetwork({
  handlers: globalHandlers,
  sources: [new InterceptorSource({ interceptors: [fetchInterceptor] })],
  onUnhandledFrame: "error",
  context: { quiet: true },
});
