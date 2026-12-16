/* Web Worker entry point: runs parsing and conversion off the UI thread. */
"use strict";

importScripts("core.js");
const core = self.Fc2Core;

function preview(text, count) {
  return String(text).split(/\r?\n/).slice(0, count).join("\n");
}

self.onmessage = function (event) {
  const msg = event.data || {};
  const id = msg.id;
  try {
    if (msg.task === "parse-fc2") {
      const parsed = core.parseFc2(msg.text);
      self.postMessage({
        id,
        ok: true,
        result: {
          n: parsed.n,
          nBlocks: parsed.nBlocks,
          maxAbs: parsed.maxAbs,
          head: preview(msg.text, 12),
        },
      });
    } else if (msg.task === "parse-ifc2") {
      const parsed = core.parseIfc2(msg.text);
      self.postMessage({
        id,
        ok: true,
        result: {
          nat: parsed.nat,
          ntyp: parsed.ntyp,
          ibrav: parsed.ibrav,
          mesh: parsed.mesh,
          ncell: parsed.ncell,
          N: parsed.N,
          nBlocks: parsed.nBlocks,
          hasZ: parsed.hasZ,
          latticeRows: parsed.latticeLines.length,
          head: preview(msg.text, 14),
        },
      });
    } else if (msg.task === "convert-fc2-to-ifc2") {
      const result = core.convertFc2ToIfc2(msg.fc2Text, msg.headerText, msg.options);
      self.postMessage({ id, ok: true, result });
    } else if (msg.task === "convert-ifc2-to-fc2") {
      const result = core.convertIfc2ToFc2(msg.ifc2Text, msg.options);
      self.postMessage({ id, ok: true, result });
    } else {
      throw new core.ConverterError("E_WORKER", `unknown worker task: ${msg.task}`);
    }
  } catch (e) {
    self.postMessage({
      id,
      ok: false,
      error: {
        code: e && e.code ? e.code : "E_UNKNOWN",
        message: e && e.message ? e.message : String(e),
        line: e && e.line ? e.line : null,
      },
    });
  }
};
