import { platform } from "./platform";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { midi, persist, wire, restoreConnections } from "./store";
let interval = 250;
try {
  interval = platform.persistence.interval();
} catch {
  /* Storage access is reported by persist. */
}
if ([125, 250, 500, 1000].includes(interval)) {
  wire.scheduler.interval = interval;
  midi({ interval });
}
void persist();
restoreConnections();
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(console.warn);
