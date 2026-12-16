/* IFC2 (QE .fc) -> FC2 (phonopy FORCE_CONSTANTS) compatibility entry point. */
(function (global) {
  "use strict";
  const core =
    typeof module !== "undefined" && module.exports ? require("./core.js") : global.Fc2Core;
  if (!core) throw new Error("core.js must be loaded before ifc2_to_fc2.js");
  const api = Object.assign({}, core, {
    convert: core.convertIfc2ToFc2,
    SAMPLE_HEADER_NOTE: "Input is a complete ifc2 file (header + n1 n2 n3 + force-constant blocks)",
  });
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.Ifc2Fc2 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
