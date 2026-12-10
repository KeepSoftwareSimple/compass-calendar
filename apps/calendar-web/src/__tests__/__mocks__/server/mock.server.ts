import { FetchInterceptor } from "@mswjs/interceptors/fetch/web";
import { getResponse, type RequestHandler } from "msw";
import { InMemoryHandlersController } from "msw/experimental";
import { globalHandlers } from "./mock.handlers";

const handlers = new InMemoryHandlersController(globalHandlers);
const interceptor = new FetchInterceptor();

export const server = {
  enable() {
    // Bun's fetch bypasses Node socket hooks. Resolve requests directly
    // without a response observer, which would clone the mocked body stream.
    interceptor.apply();
    interceptor.on("request", async ({ request, controller }) => {
      const response = await getResponse(
        handlers.getHandlersByKind("request"),
        request,
      );
      if (response) {
        controller.respondWith(response);
      } else {
        controller.errorWith(
          new Error(
            `[MSW] Unhandled request: ${request.method} ${request.url}`,
          ),
        );
      }
    });
  },
  disable() {
    interceptor.dispose();
  },
  use(...overrides: RequestHandler[]) {
    handlers.use(overrides);
  },
  resetHandlers() {
    handlers.reset([]);
  },
};
