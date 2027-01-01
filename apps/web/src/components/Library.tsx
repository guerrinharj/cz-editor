import { ConfirmButton } from "./ConfirmButton";
import { platform } from "../platform";
import { HardwareButton, HardwareLCD, PanelDiagrams } from "@cz/ui/Hardware";
import { MidiNotice } from "./MidiNotice";
import { Matrix } from "@cz/ui/Matrix";
import { useState, useRef, useLayoutEffect } from "react";
import {
  categories,
  defaults,
  isFactory,
  factoryBank,
  mergeLibrary,
  userBank,
  type Tone,
} from "../lib/storage";
import { decode, parse } from "@cz/sysex/codec";
import { randomPatch } from "@cz/cz-core/model";
import {
  host,
  usePatch,
  useUI,
  useMidi,
  source,
  ui,
  change,
  recall,
  bytes,
  historyMove,
  persist,
} from "../store";
const download: typeof platform.files.save = (name, data) =>
  (host?.save ?? platform.files.save)(name, data);
function newId() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
function fresh(t: Tone, name: string) {
  return {
    ...structuredClone(t),
    id: newId(),
    name,
    favorite: false,
  };
}
function save(t: Tone) {
  if (isFactory(t)) return;
  const list = useUI.getState().tones;
  void persist(
    list.some((x) => x.id === t.id)
      ? list.map((x) => (x.id === t.id ? t : x))
      : [...list, t],
  );
}
async function load(file: File) {
  try {
    const content = await platform.files.read(file);
    if (typeof content === "string") {
      const data = JSON.parse(content);
      const previous = useUI.getState().tones;
      const merged = mergeLibrary(previous, data);
      if (
        merged.length === previous.length &&
        merged.every((t, i) => t === previous[i])
      ) {
        ui({ notice: "Library already up to date" });
      } else await persist(merged);
      ui({ tab: "Patch Library" });
      return;
    }
    const entries = parse(new Uint8Array(content)).map((base, i, all) => ({
      ...fresh(
        defaults[0],
        file.name.replace(/\.[^.]+$/, "") +
          (all.length > 1 ? " " + (i + 1) : ""),
      ),
      base,
      patch: decode(base),
    }));
    if (!entries.length) throw Error("No valid CZ patches");
    recall(entries[0]);
    await persist([...useUI.getState().tones, ...entries]);
    if (entries.length > 1) ui({ tab: "Patch Library" });
  } catch (e) {
    ui({ notice: String(e) });
  }
}
function CategorySelect({
  value,
  onSelect,
  label = "Category",
}: {
  value: string;
  onSelect: (category: string) => void;
  label?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onSelect(e.target.value)}
    >
      {categories.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  );
}
function PatchNameButton({
  tone,
  rename = false,
  disabled = false,
}: {
  tone: Tone;
  rename?: boolean;
  disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (open) {
      dialog.current?.showModal();
      input.current?.select();
    }
  }, [open]);
  const [draft, setDraft] = useState(tone.name);
  const [category, setCategory] = useState(tone.category);
  const name = draft.trim();
  const action = rename ? "Rename" : "Save";
  const factory = isFactory(tone);
  function commit(copy = false) {
    if (!name || (factory && !copy)) return;
    const current = usePatch.getState().tone;
    const saved = copy
      ? { ...structuredClone(tone), id: newId(), name, category }
      : { ...tone, name, category };
    if (!rename || current.id === tone.id) {
      const next = rename
        ? {
            ...current,
            name,
            category: category === tone.category ? current.category : category,
          }
        : saved;
      if (
        copy ||
        next.name !== current.name ||
        next.category !== current.category
      )
        change(next);
    }
    save(saved);
    dialog.current?.close();
  }
  return (
    <>
      <HardwareButton
        disabled={disabled}
        aria-label={rename ? "Rename " + tone.name : "Save"}
        onClick={() => {
          setDraft(tone.name);
          setCategory(tone.category);
          setOpen(true);
        }}
      >
        {action}
      </HardwareButton>
      {open && (
        <dialog
          onClose={() => setOpen(false)}
          className="patchNameDialog"
          ref={dialog}
          aria-label={action + " patch"}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commit(factory);
            }}
          >
            <label>
              {action} patch
              <input
                aria-label="Patch name"
                ref={input}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoComplete="off"
                required
              />
            </label>
            <label>
              Category
              <CategorySelect value={category} onSelect={setCategory} />
            </label>
            {factory && <p>Factory patch · Save a copy in User Patches.</p>}
            <div className="tools">
              {!factory && (
                <HardwareButton type="submit" disabled={!name}>
                  {rename ? "Rename" : "Save patch"}
                </HardwareButton>
              )}
              {!rename && (
                <HardwareButton
                  type={factory ? "submit" : "button"}
                  disabled={!name}
                  onClick={factory ? undefined : () => commit(true)}
                >
                  Save as copy
                </HardwareButton>
              )}
              <HardwareButton onClick={() => dialog.current?.close()}>
                Cancel
              </HardwareButton>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
function matchesMemory(saved: Tone, current: Tone) {
  return (
    saved.id === current.id &&
    saved.name === current.name &&
    saved.category === current.category &&
    saved.patch === current.patch &&
    saved.base === current.base
  );
}
function EditorTitle() {
  return (
    <strong className="brand">
      <svg role="img" aria-label="CZ EDITOR" viewBox="0 0 748 122.05">
        <text
          x="0 107 202 225 313 419 451 545 648"
          y="88"
          transform="scale(1 1.21)"
        >
          CZ EDITOR
        </text>
      </svg>
    </strong>
  );
}
function HostClock() {
  const bpm = useMidi((s) => s.hostBpm);
  const sync = useMidi((s) => s.hostClock);
  return (
    <div className="soundSource">
      <small>{sync ? "Host clock" : "Internal clock"}</small>
      <HardwareButton
        style={{ gridColumn: "1/-1" }}
        onClick={() => ui({ tab: "Sequencer" })}
      >
        {+bpm.toFixed(2)} BPM
      </HardwareButton>
    </div>
  );
}
export function Top() {
  const { tone, past, future } = usePatch(),
    { tones, ready } = useUI(),
    virtual = useMidi((s) => s.virtual),
    output = useMidi((s) => s.output),
    file = useRef<HTMLInputElement>(null);
  const at = tones.findIndex((x) => x.id === tone.id);
  const edited = at >= 0 && !matchesMemory(tones[at], tone);
  function step(n: number) {
    const index =
      at < 0
        ? n > 0
          ? 0
          : tones.length - 1
        : (at + n + tones.length) % tones.length;
    recall(tones[index]);
  }
  return (
    <header>
      <EditorTitle />
      <PanelDiagrams />
      {host ? (
        <HostClock />
      ) : (
        <div className="soundSource" role="group" aria-label="Sound source">
          <small>Sound source</small>
          <HardwareButton aria-pressed={virtual} onClick={() => source(true)}>
            Virtual
          </HardwareButton>
          <HardwareButton
            title="With Live Send and an output selected, this loads the patch into the temporary CZ buffer"
            aria-pressed={!virtual}
            onClick={() => source(false)}
          >
            Hardware
          </HardwareButton>
        </div>
      )}
      <div className="preset">
        <HardwareButton
          disabled={!tones.length}
          aria-label="Previous"
          onClick={() => step(-1)}
        >
          ◀
        </HardwareButton>
        <HardwareLCD className="patchDisplay">
          <Matrix
            text={
              at < 0 || edited
                ? "EDIT"
                : "MEMORY " +
                  String(at + 1).padStart(2, "0") +
                  (tone.favorite ? "   FAVORITE" : "")
            }
          />
          <Matrix text={tone.name} />
          <select
            title={tone.name}
            aria-label="Preset"
            value={edited ? "" : tone.id}
            onChange={(e) => {
              const selected = tones.find((x) => x.id === e.target.value);
              if (selected) recall(selected);
            }}
          >
            {edited && (
              <option value="" disabled>
                {tone.name} · Edit
              </option>
            )}
            {at < 0 && <option value={tone.id}>{tone.name}</option>}
            {[true, false].map((factory) => (
              <optgroup
                key={String(factory)}
                label={factory ? "Factory Patches" : "User Patches"}
              >
                {tones
                  .filter((t) => isFactory(t) === factory)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.favorite ? " ★" : ""}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </HardwareLCD>
        <HardwareButton
          disabled={!tones.length}
          aria-label="Next"
          onClick={() => step(1)}
        >
          ▶
        </HardwareButton>
      </div>
      <HardwareButton disabled={!past.length} onClick={() => historyMove()}>
        Undo
      </HardwareButton>
      <HardwareButton
        disabled={!future.length}
        onClick={() => historyMove(true)}
      >
        Redo
      </HardwareButton>
      <PatchNameButton tone={tone} disabled={!ready} />
      <input
        type="file"
        ref={file}
        hidden
        accept=".syx,.bin,.json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void load(f);
          e.target.value = "";
        }}
      />
      <HardwareButton disabled={!ready} onClick={() => file.current?.click()}>
        Import
      </HardwareButton>
      <HardwareButton
        onClick={() => download((tone.name || "CZ101") + ".syx", bytes())}
      >
        Export .syx
      </HardwareButton>
      <HardwareButton
        indicator={!!host || !!output}
        className="status"
        onClick={() => ui({ tab: "Settings" })}
      >
        {host ? "HOST MIDI" : output ? "MIDI OUT" : "MIDI offline"}
      </HardwareButton>
      <MidiNotice />
    </header>
  );
}
function duplicate(t: Tone) {
  const copy = fresh(t, t.name + " copy");
  change(copy);
  save(copy);
}
function exportBank(tones: Tone[], factory = false) {
  const data = factory ? factoryBank(tones) : userBank(tones);
  download(
    factory ? "factory-patches.json" : "CZ-library.json",
    JSON.stringify(data, null, 2) + "\n",
  );
}
export function Library() {
  const file = useRef<HTMLInputElement>(null);
  const ready = useUI((s) => s.ready);
  const tones = useUI((s) => s.tones),
    t = usePatch((s) => s.tone);
  const [q, query] = useState(""),
    [cat, filter] = useState(""),
    [fav, favorites] = useState(false);
  return (
    <article>
      <h2>Patch Library · {tones.length}</h2>
      <div className="tools">
        <input
          aria-label="Patch name"
          value={t.name}
          onChange={(e) => change({ ...t, name: e.target.value })}
        />
        <CategorySelect
          value={t.category}
          onSelect={(category) => change({ ...t, category })}
        />
        <HardwareButton
          disabled={!ready || !t.name.trim()}
          onClick={() => {
            const named = isFactory(t)
              ? fresh(t, t.name.trim())
              : { ...t, name: t.name.trim() };
            if (named.id !== t.id || named.name !== t.name) change(named);
            save(named);
          }}
        >
          {isFactory(t) ? "Save as copy" : "Save patch"}
        </HardwareButton>
        <HardwareButton onClick={() => change(fresh(defaults[0], "New Tone"))}>
          New
        </HardwareButton>
        <HardwareButton disabled={!ready} onClick={() => duplicate(t)}>
          Duplicate
        </HardwareButton>
        <HardwareButton
          onClick={() =>
            change({
              ...fresh(t, "Random Tone"),
              patch: randomPatch(),
              base: undefined,
            })
          }
        >
          Random
        </HardwareButton>
        <HardwareButton disabled={!ready} onClick={() => exportBank(tones)}>
          Export Library
        </HardwareButton>
        <input
          ref={file}
          type="file"
          aria-label="Library JSON"
          hidden
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
        <HardwareButton disabled={!ready} onClick={() => file.current?.click()}>
          Import Library
        </HardwareButton>
        {import.meta.env.DEV && (
          <HardwareButton
            disabled={!ready}
            title="Export factory and saved user patches for packages/presets/factory-patches.json"
            onClick={() => exportBank(tones, true)}
          >
            Export Factory JSON
          </HardwareButton>
        )}
      </div>
      <div className="tools">
        <input
          type="search"
          placeholder="Search patches"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select
          aria-label="Filter category"
          value={cat}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <HardwareButton aria-pressed={fav} onClick={() => favorites(!fav)}>
          ★ Favorites
        </HardwareButton>
      </div>
      {[true, false].map((factory) => {
        const rows = tones
          .filter((x) => isFactory(x) === factory)
          .filter(
            (x) =>
              (!cat || x.category === cat) &&
              (!fav || x.favorite) &&
              x.name.toLowerCase().includes(q.toLowerCase()),
          );
        return (
          <section key={String(factory)}>
            <h2>
              {factory ? "Factory Patches" : "User Patches"} · {rows.length}
            </h2>
            {!rows.length && (
              <p>
                {!factory && !q && !cat && !fav
                  ? "Save a copy or import a library to add user patches."
                  : "No matching patches."}
              </p>
            )}
            {rows.map((x) => (
              <div className="entry" key={x.id}>
                <HardwareButton
                  disabled={!ready}
                  aria-label={"Favorite " + x.name}
                  onClick={() => {
                    void persist(
                      tones.map((item) =>
                        item === x
                          ? { ...item, favorite: !item.favorite }
                          : item,
                      ),
                    );
                    if (x.id === t.id) change({ ...t, favorite: !x.favorite });
                  }}
                >
                  {x.favorite ? "★" : "☆"}
                </HardwareButton>
                <HardwareButton
                  aria-pressed={matchesMemory(x, t)}
                  onClick={() => {
                    recall(x);
                    ui({ tab: "Synthesis" });
                  }}
                >
                  {x.name}
                </HardwareButton>
                {factory ? (
                  <>
                    {x.category}
                    <HardwareButton
                      aria-label={"Duplicate " + x.name}
                      disabled={!ready}
                      onClick={() => duplicate(x)}
                    >
                      Duplicate
                    </HardwareButton>
                  </>
                ) : (
                  <>
                    <CategorySelect
                      label={"Category · " + x.name}
                      value={x.category}
                      onSelect={(category) => {
                        save({ ...x, category });
                        if (t.id === x.id) change({ ...t, category });
                      }}
                    />
                    <PatchNameButton tone={x} rename />
                    <ConfirmButton
                      label="Delete"
                      question={"Delete " + x.name + "?"}
                      accept={() =>
                        void persist(tones.filter((v) => v.id !== x.id))
                      }
                    />
                  </>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </article>
  );
}
