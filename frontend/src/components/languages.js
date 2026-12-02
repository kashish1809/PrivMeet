/**
 * The ISO codes Whisper knows (whisper.cpp's g_lang). Names come from the browser, so this
 * list stays short and the names follow the visitor's own language.
 */
const CODES =
  "af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ha haw he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo yue zh".split(
    " ",
  );

/** [{ value, label }] for a <select>, by name, with automatic detection first. */
export function languageOptions() {
  let names = null;
  try {
    names = new Intl.DisplayNames(undefined, { type: "language" });
  } catch {
    // a webview without Intl.DisplayNames shows the codes themselves
  }
  const label = (code) => {
    try {
      return names?.of(code) || code;
    } catch {
      return code;
    }
  };
  const options = CODES.map((code) => ({ value: code, label: label(code) }));
  options.sort((a, b) => a.label.localeCompare(b.label));
  return [{ value: "", label: "Detect automatically" }, ...options];
}
