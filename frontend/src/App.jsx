// The hash router and the app frame: a #/ path to a page, AppShell around it, and the
// navigate() and useRoute() exports the pages use.

import { useEffect, useState } from "react";

import { SearchX } from "lucide-react";

import { getSystem } from "./api";
import AppShell from "./layout/AppShell";
import Home from "./pages/Home";
import MeetingDetail from "./pages/MeetingDetail";
import MeetingList from "./pages/MeetingList";
import Models from "./pages/Models";
import NewMeeting from "./pages/NewMeeting";
import RecordLive from "./pages/RecordLive";
import Settings from "./pages/Settings";
import Templates from "./pages/Templates";
import { EmptyState } from "./ui";

/** Go to a route. Hash routing only, so there is no server rewrite to worry about. */
export function navigate(to) {
  window.location.hash = to;
}

/** Current route as { path, params }; re-renders on hashchange and keeps "?t=" for the detail page. */
export function useRoute() {
  const read = () => {
    const raw = window.location.hash.replace(/^#/, "") || "/";
    const [path, query = ""] = raw.split("?");
    return { path: path || "/", query: new URLSearchParams(query) };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

/** Replaces an old route with Home, without leaving the dead link in the history. */
function GoHome() {
  useEffect(() => {
    window.location.replace("#/");
  }, []);
  return null;
}

/** Route table: every hash route from docs/TASKS.md "Routes". `page` is the path without slashes. */
function Page({ page }) {
  if (page === "") return <Home />;
  if (page === "meetings") return <MeetingList />;
  if (page === "new") return <NewMeeting />;
  if (page.startsWith("m/")) return <MeetingDetail id={page.slice(2)} />;
  if (page === "record") return <RecordLive />;
  if (page === "settings") return <Settings />;
  if (page === "templates") return <Templates />;
  if (page === "models") return <Models />;
  // History and the Tools pages are gone in v2; an old bookmark lands on Home.
  if (page === "history" || page === "tools" || page.startsWith("tools/")) return <GoHome />;
  // every page has one h1 for screen readers; EmptyState's own title is an h3
  return (
    <>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState icon={SearchX} title="Page not found">
        <code className="font-mono">#/{page}</code> is not a PrivMeet page.{" "}
        <a href="#/" className="text-primary-600 hover:underline dark:text-primary-400">Go home</a>
      </EmptyState>
    </>
  );
}

export default function App() {
  const { path } = useRoute();
  const [system, setSystem] = useState(null);
  const [error, setError] = useState("");

  // One call on load: reports the tier and, on the same response, sets the CSRF cookie.
  // Settings sends "pm:system" with a fresh answer after a save, so the sidebar card and the
  // top bar's AI pill follow a switch to a cloud provider (or back) without a reload.
  useEffect(() => {
    getSystem().then(setSystem).catch((e) => setError(e.message));
    const onSystem = (e) => {
      if (e.detail) {
        setSystem(e.detail);
        setError("");
      }
    };
    window.addEventListener("pm:system", onSystem);
    return () => window.removeEventListener("pm:system", onSystem);
  }, []);

  const page = path.replace(/^\/+|\/+$/g, "");

  return (
    <AppShell page={page} system={system} error={error}>
      <Page page={page} />
    </AppShell>
  );
}
