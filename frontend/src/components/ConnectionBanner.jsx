// The "Cannot reach PrivMeet" banner on the three meeting pages, retrying every 5 s.

import { useEffect, useRef } from "react";
import { WifiOff } from "lucide-react";

import { getSystem } from "../api";

const RETRY_MS = 5000;

/**
 * "Cannot reach PrivMeet", shown while `offline`. Calls `onRetry` every 5 s; the page clears
 * `offline` when that works, which takes the banner away again.
 */
export default function ConnectionBanner({ offline, onRetry }) {
  const retry = useRef(onRetry);
  useEffect(() => {
    retry.current = onRetry;
  });

  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => {
      // Also asked again: without an answer to this one the page has no feature flags.
      getSystem().catch(() => {});
      retry.current();
    }, RETRY_MS);
    return () => clearInterval(timer);
  }, [offline]);

  if (!offline) return null;
  return (
    <p
      role="alert"
      className="flex items-center gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-semibold">Cannot reach PrivMeet.</strong> Check that it is running. Trying again every 5
        seconds.
      </span>
    </p>
  );
}
