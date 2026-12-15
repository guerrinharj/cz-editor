import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Editor, type EditorBindings } from "@cz/ui/Editor";
import { EnvelopePanel } from "@cz/ui/EnvelopePanel";
import { LinePanel } from "@cz/ui/Synthesis";
import { makePatch } from "@cz/cz-core/model";

test("editor panels render with injected bindings without the web store or DOM", () => {
  const patch = makePatch();
  const unexpected = () => {
    throw Error("Unexpected side effect");
  };
  const bindings: EditorBindings = {
    usePatch: (select) => select({ tone: { patch } }),
    useMidi: (select) =>
      select({
        virtual: false,
        output: "",
        live: false,
        reading: false,
        vibPending: false,
      }),
    useUI: (select) => select({ native: true }),
    begin: unexpected,
    finish: unexpected,
    edit: unexpected,
    turn: unexpected,
    send: unexpected,
  };
  const html = renderToStaticMarkup(
    <Editor.Provider value={bindings}>
      <LinePanel i={0} />
      <EnvelopePanel i={0} large />
    </Editor.Provider>,
  );
  expect(html).toContain("Wave form");
  expect(html).toContain("DCO");
  expect(html).toContain("DCW");
});
