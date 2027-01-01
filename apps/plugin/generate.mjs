import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
const { outputFiles } = await build({
  stdin: {
    contents: `
 export {parameters,value} from '@cz/platform/parameters'
 export {defaults,categories} from '@cz/presets/patchLibrary'
 export {KF,kinds,seq} from '@cz/cz-core/model'
 export {target,speed} from '@cz/synthesis/phase'
 export {curve} from '@cz/sysex/codec'
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const {
  parameters,
  value,
  defaults,
  categories,
  KF,
  kinds,
  seq,
  target,
  speed,
  curve,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const tone = defaults[0];
const table = (name, values) =>
  "inline constexpr double " + name + "[] = {" + values.join(",") + "};";
const header = `#pragma once
#include <array>
namespace cz {
struct Spec { const char* id; int min,max,initial; };
inline constexpr Spec specs[] = {
${parameters.map(({ id, min, max }) => `{"${id}",${min},${max},${value(tone.patch, id)}}`).join(",\n")}
};
using Values = std::array<int, std::size(specs)>;
template<class Patch> void assign(Patch& p, const Values& v) {
${parameters.map(({ id }, i) => "p." + id.replace(/\.(\d+)/g, "[$1]") + " = v[" + i + "];").join("\n")}
}
inline constexpr auto initialTone = R"cz(${JSON.stringify({ ...tone, base: [...tone.base] })})cz";
inline constexpr const char* categories[] = {${categories.map((x) => JSON.stringify(x))}};
${table("ampFollow", KF.DCA)}
${table("waveFollow", KF.DCW)}
${["rate", "depth", "delay"]
  .map((k) =>
    table(
      k + "Curve",
      seq(100).map((i) => curve(i, k)),
    ),
  )
  .join("\n")}
${kinds
  .map(
    (k) =>
      table(
        k + "Target",
        seq(100).map((i) => target(k, i)),
      ) +
      "\n" +
      table(
        k + "Speed",
        seq(100).map((i) => speed(k, i)),
      ),
  )
  .join("\n")}
}
`;
mkdirSync("generated", { recursive: true });
writeFileSync("generated/Schema.h", header);
