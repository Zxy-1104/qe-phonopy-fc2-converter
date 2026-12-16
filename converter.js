/* FC2 (phonopy) -> IFC2 (QE) compatibility entry point. */
(function (global) {
  "use strict";
  const core =
    typeof module !== "undefined" && module.exports ? require("./core.js") : global.Fc2Core;
  if (!core) throw new Error("core.js must be loaded before converter.js");
  const api = Object.assign({}, core, {
    convert: core.convertFc2ToIfc2,
  });
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.Fc2Ifc2 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
