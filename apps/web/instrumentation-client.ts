import { initObserve } from "@nestjs/observe-browser/next";

console.log("[Observe] instrumentation-client запущен");

initObserve({
  publicKey: (process.env.NEXT_OBSERVE_FRONT) as string,
  debug: true,
}); 