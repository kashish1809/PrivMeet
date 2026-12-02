import { useEffect, useState } from "react";

import { listTemplates } from "../api";
import { Select } from "../ui";

/**
 * Which note template the summary follows. Shown only with the `templates` flag. Starts on
 * `wanted` (from #/new?template=<id>) when the server knows it, else on the default one.
 */
export function TemplatePicker({ value, onChange, wanted, disabled }) {
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    listTemplates()
      .then((data) => {
        if (!alive) return;
        const list = data.templates || [];
        setTemplates(list);
        const start = list.find((t) => t.id === wanted) || list.find((t) => t.is_default) || list[0];
        onChange(start?.id || "");
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // Once per arrival on the page; onChange is a state setter.
  }, [wanted, onChange]);

  if (error) {
    // Not fatal: an upload without a template gets the default one.
    return <p className="text-xs text-zinc-500 dark:text-zinc-400">Templates could not be loaded, so the default one is used.</p>;
  }
  if (!templates?.length) return null;

  return (
    <Select
      label="Note template"
      hint={templates.find((t) => t.id === value)?.description}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      options={templates.map((t) => ({ value: t.id, label: t.is_default ? `${t.name} (default)` : t.name }))}
    />
  );
}
