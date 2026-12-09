// New Meeting: the upload card with its file queue, template and language options, and the
// Record instead card.

import { useCallback, useEffect, useRef, useState } from "react";
import { FileAudio, Mic, Sparkles, Upload, Users } from "lucide-react";

import { api, upload, useFeatures } from "../api";
import { navigate, useRoute } from "../App";
import ConnectionBanner from "../components/ConnectionBanner";
import PageBoundary from "../components/PageBoundary";
import ShortcutsDialog from "../components/ShortcutsDialog";
import UploadDropzone, { checkFile } from "../components/UploadDropzone";
import { LanguagePicker, TemplatePicker } from "../components/UploadOptions";
import UploadQueue from "../components/UploadQueue";
import { Button, Card, CardHeader, Input } from "../ui";

let nextId = 1; // queue row ids; two files may share a name

/** The three stages the worker runs, so people know what the wait is for. */
const STAGES = [
  { icon: FileAudio, title: "Transcribe", text: "Whisper turns the audio into text on this machine." },
  { icon: Users, title: "Label speakers", text: "Diarization groups the lines by who said them." },
  { icon: Sparkles, title: "Write notes", text: "A local model adds the summary and action items." },
];

/**
 * "New meeting": drop or pick recordings, then upload them one after another. One file opens
 * its meeting, which shows the processing; several go to the Meetings list. A file that fails
 * stays in the queue with its error, and nothing navigates away from it.
 */
function UploadPage() {
  const { query } = useRoute();
  const features = useFeatures();
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("");
  const [language, setLanguage] = useState(""); // "" = detect
  const [translate, setTranslate] = useState(false);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const queue = useRef(items); // the upload loop outlives the render it started in
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Nothing else on this page asks the server anything until an upload, so ask once on arrival.
  const check = useCallback(() => {
    api("/api/system/")
      .then(() => setOffline(false))
      .catch((e) => setOffline(!!e.offline));
  }, []);
  useEffect(check, [check]);

  function update(next) {
    queue.current = next;
    setItems(next);
  }

  const patch = (id, fields) => update(queue.current.map((item) => (item.id === id ? { ...item, ...fields } : item)));

  function add(files) {
    update([
      ...queue.current,
      ...files.map((file) => {
        const error = checkFile(file) || "";
        return { id: nextId++, file, status: error ? "failed" : "waiting", progress: 0, error, final: !!error };
      }),
    ]);
  }

  async function send(item) {
    patch(item.id, { status: "uploading", progress: 0, error: "" });
    const form = new FormData();
    form.append("file", item.file);
    if (title.trim() && queue.current.length === 1) form.append("title", title.trim());
    if (template) form.append("template", template);
    if (language) form.append("language", language);
    if (translate) form.append("translate", "1");
    try {
      const meeting = await upload("/api/meetings/", form, (progress) => patch(item.id, { progress }));
      patch(item.id, { status: "done", meeting });
    } catch (err) {
      patch(item.id, { status: "failed", error: err.message });
      if (err.offline) setOffline(true);
    }
  }

  /** Upload these items in order, then leave the page if every file in the queue made it. */
  async function run(todo) {
    setBusy(true);
    for (const item of todo) await send(item);
    if (!mounted.current) return; // the user went elsewhere; the uploads still finished
    setBusy(false);
    if (!queue.current.every((item) => item.status === "done")) return;
    navigate(queue.current.length === 1 ? `/m/${queue.current[0].meeting.id}` : "/meetings");
  }

  function onSubmit(e) {
    e.preventDefault();
    run(queue.current.filter((item) => item.status === "waiting"));
  }

  const waiting = items.filter((item) => item.status === "waiting").length;
  const uploaded = items.filter((item) => item.status === "done").length;

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <ConnectionBanner offline={offline} onRetry={check} />

      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">New meeting</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Add a recording and get a transcript, speaker labels and notes, all on this machine.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="px-5 py-5">
          <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={busy}>
            <UploadDropzone onSelect={add} disabled={busy} compact={items.length > 0} />

            {items.length > 0 && (
              <UploadQueue
                items={items}
                busy={busy}
                onRetry={(id) => run(queue.current.filter((item) => item.id === id))}
                onRemove={(id) => update(queue.current.filter((item) => item.id !== id))}
              />
            )}

            {items.length < 2 && (
              <Input
                label="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Team sync"
                hint="Optional. The file name is used when this is blank."
                maxLength={200}
                disabled={busy}
              />
            )}

            {features.has("templates") && (
              <TemplatePicker value={template} onChange={setTemplate} wanted={query.get("template") || ""} disabled={busy} />
            )}

            {features.has("language") && (
              <LanguagePicker
                language={language}
                onLanguage={setLanguage}
                translate={translate}
                onTranslate={setTranslate}
                disabled={busy}
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" icon={Upload} disabled={busy || !waiting}>
                {busy ? "Uploading…" : waiting > 1 ? `Upload ${waiting} files` : "Upload"}
              </Button>
              {items.length > 0 && !busy && (
                <Button variant="ghost" onClick={() => update([])}>
                  Clear
                </Button>
              )}
              {uploaded > 0 && !busy && (
                <Button variant="secondary" onClick={() => navigate("/meetings")}>
                  Go to Meetings
                </Button>
              )}
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Record instead" icon={Mic} />
            <div className="flex flex-col gap-3 px-5 pt-2 pb-5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Talk to your mic and stop when the meeting ends.
              </p>
              <Button
                variant="secondary"
                icon={Mic}
                className="w-full justify-center"
                disabled={busy}
                onClick={() => navigate("/record")}
              >
                Open the recorder
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="What happens next" icon={Sparkles} />
            <ol className="flex flex-col gap-3 px-5 pt-3 pb-5">
              {STAGES.map(({ icon: Icon, title: stage, text }, i) => (
                <li key={stage} className="flex gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {i + 1}. {stage}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <ShortcutsDialog page="new" />
    </section>
  );
}

export default function NewMeeting() {
  return (
    <PageBoundary>
      <UploadPage />
    </PageBoundary>
  );
}
