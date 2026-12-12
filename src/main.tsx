import { createRoot } from "react-dom/client";
import { App } from "./App";
import { midi, persist, wire } from "./store";
const interval = Number(localStorage.getItem("interval"));
if ([125, 250, 500, 1000].includes(interval)) {
  wire.scheduler.interval = interval;
  midi({ interval });
}
void persist();
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(console.warn);
