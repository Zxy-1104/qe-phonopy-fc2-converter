(function () {
  "use strict";

  const core = window.Fc2Core;
  const $ = (id) => document.getElementById(id);
  const t = (key, params) => window.I18N.t(key, params);
  const logEl = $("log");

  let fc2Text = null;
  let fc2Name = "";
  let lastResult = null;
  let busy = false;
  let parseToken = 0;

  let worker = null;
  let nextWorkerId = 1;
  const pending = new Map();

  function log(msg, cls) {
    const line = document.createElement("div");
    if (cls) line.className = cls;
    line.textContent = msg;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function logClear(msg, cls) {
    logEl.innerHTML = "";
    if (msg) log(msg, cls);
  }

  function setKpi(id, value, cls) {
    const el = $(id);
    if (!el) return;
    el.textContent = value;
    el.className = "v" + (cls ? " " + cls : "");
  }

  const KPI_IDS = [
    "kpiN",
    "kpiNat",
    "kpiDims",
    "kpiConv",
    "kpiHerm",
    "kpiAsr",
    "kpiLines",
    "kpiTime",
  ];
  function resetKpis() {
    KPI_IDS.forEach((id) => setKpi(id, "—"));
  }

  function setBusy(state) {
    busy = state;
    $("btnCancel").hidden = !state;
    $("btnConvert").disabled = state || !isReady();
    if (state) {
      $("btnDownload").disabled = true;
      $("btnCopy").disabled = true;
    }
  }

  function isReady() {
    return !!fc2Text && $("headerInput").value.trim().length > 0;
  }

  function updateConvertEnabled() {
    $("btnConvert").disabled = busy || !isReady();
  }

  function invalidateResult(reason) {
    if (!lastResult) return;
    lastResult = null;
    $("btnDownload").disabled = true;
    $("btnCopy").disabled = true;
    $("outputPreview").value = "";
    resetKpis();
    if (reason) log(reason, "warn");
  }

  // -------------------------------------------------------------------------
  // Worker plumbing (falls back to synchronous execution on file:// or if blocked)
  // -------------------------------------------------------------------------

  function ensureWorker() {
    if (worker) return worker;
    if (typeof Worker === "undefined") return null;
    try {
      worker = new Worker("worker.js");
      worker.onmessage = (event) => {
        const msg = event.data || {};
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result);
        else p.reject(msg.error || { message: "worker error" });
      };
      worker.onerror = () => {
        const err = { code: "E_WORKER", message: "worker failed to load" };
        for (const p of pending.values()) p.reject(err);
        pending.clear();
        worker = null;
      };
    } catch (e) {
      worker = null;
    }
    return worker;
  }

  function workerCall(task, payload) {
    const w = ensureWorker();
    if (!w) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const id = nextWorkerId++;
      pending.set(id, { resolve, reject });
      w.postMessage(Object.assign({ id, task }, payload));
    });
  }

  function cancelWorker() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    for (const p of pending.values()) {
      p.reject({ code: "E_CANCELED", message: "canceled" });
    }
    pending.clear();
  }

  // -------------------------------------------------------------------------
  // FC2 input
  // -------------------------------------------------------------------------

  function previewFc2(summary) {
    const lines = [
      `File: ${fc2Name}`,
      `N = ${summary.n}`,
      `Blocks = ${summary.nBlocks} (expected ${summary.n * summary.n})`,
      `Max |FC2| = ${summary.maxAbs.toExponential(6)}`,
      `Unit assumption: eV/Å²`,
      "---- first 12 lines ----",
      summary.head,
    ];
    $("fc2Meta").value = lines.join("\n");
  }

  function parseFc2Preview(token) {
    const text = fc2Text;
    if (!text) return;
    if (ensureWorker()) {
      workerCall("parse-fc2", { text })
        .then((res) => {
          if (token !== parseToken || !res) return;
          previewFc2(res);
          log(t("msg.parseOkFc2", { n: res.n, blocks: res.nBlocks }), "ok");
          updateConvertEnabled();
        })
        .catch((e) => {
          if (token !== parseToken) return;
          if (e && e.code === "E_CANCELED") return;
          log(t("msg.parseFailFc2", { msg: e.message || e }), "err");
          updateConvertEnabled();
        });
    } else {
      try {
        const parsed = core.parseFc2(text);
        previewFc2({
          n: parsed.n,
          nBlocks: parsed.nBlocks,
          maxAbs: parsed.maxAbs,
          head: text.split(/\r?\n/).slice(0, 12).join("\n"),
        });
        log(t("msg.parseOkFc2", { n: parsed.n, blocks: parsed.nBlocks }), "ok");
      } catch (e) {
        log(t("msg.parseFailFc2", { msg: e.message || e }), "err");
      }
      updateConvertEnabled();
    }
  }

  function onFc2File(file) {
    if (!file) return;
    parseToken += 1;
    const token = parseToken;
    const sizeMb = file.size / 1024 / 1024;
    log(t("msg.reading", { name: file.name, size: sizeMb.toFixed(2) }));
    if (sizeMb > 50) log(t("msg.tooLarge", { size: sizeMb.toFixed(1) }), "warn");
    const reader = new FileReader();
    reader.onload = () => {
      if (token !== parseToken) return;
      fc2Text = String(reader.result);
      fc2Name = file.name;
      $("fc2FileName").textContent = file.name;
      invalidateResult();
      $("fc2Meta").value = t("msg.parsing");
      log(t("msg.parsing"));
      parseFc2Preview(token);
    };
    reader.onerror = () => {
      if (token !== parseToken) return;
      fc2Text = null;
      $("fc2FileName").textContent = t("fwd.noFile");
      log(t("msg.fileReadFail"), "err");
      updateConvertEnabled();
    };
    reader.readAsText(file);
  }

  function parseDims() {
    const raw = $("dimsInput").value.trim();
    if (!raw) return null;
    const parts = raw
      .split(/[\s,，xX×]+/)
      .filter(Boolean)
      .map(Number);
    if (parts.length !== 3 || parts.some((x) => !Number.isFinite(x) || x < 1)) {
      throw new Error(t("msg.dimsInvalid"));
    }
    return parts.map((x) => Math.round(x));
  }

  function handleConvertResult(result) {
    lastResult = result;
    const info = result.info;

    setKpi("kpiN", String(info.nSup));
    setKpi("kpiNat", String(info.nat));
    setKpi("kpiDims", info.dims.join("×"));
    setKpi("kpiConv", info.convention, info.lowConfidence ? "warn" : "");
    setKpi(
      "kpiHerm",
      info.hermiticityError.toExponential(3),
      info.hermiticityError < 1e-8 ? "ok" : info.hermiticityError < 1e-4 ? "warn" : "err"
    );
    setKpi(
      "kpiAsr",
      info.maxAsr.toExponential(3),
      info.maxAsr < 1e-8 ? "ok" : info.maxAsr < 1e-3 ? "warn" : "err"
    );
    setKpi("kpiLines", String(info.nLines));
    setKpi("kpiTime", info.elapsedMs + " ms");

    log(
      t("msg.doneFwd", { nat: info.nat, dims: info.dims.join("×"), conv: info.convention }),
      "ok"
    );
    log(
      t("msg.hermAsrFwd", {
        herm: info.hermiticityError.toExponential(3),
        asr: info.maxAsr.toExponential(3),
        onsite: info.onsiteXX.toExponential(6),
      }),
      info.hermiticityError < 1e-8 ? "ok" : "warn"
    );
    if (info.conventionErrors) {
      for (const [k, v] of Object.entries(info.conventionErrors)) {
        log(t("msg.candidate", { name: k, err: v.toExponential(3) }));
      }
    }
    for (const w of info.warnings || []) log(t("msg.warn", { msg: w }), "warn");

    const previewLines = result.text.split("\n").slice(0, 40).join("\n");
    $("outputPreview").value =
      previewLines + `\n\n… (${info.nLines} lines total; download for full file)`;
    $("btnDownload").disabled = false;
    $("btnCopy").disabled = false;
  }

  function doConvert() {
    if (!fc2Text) {
      log(t("msg.noFc2"), "err");
      return;
    }
    const headerText = $("headerInput").value;
    if (!headerText.trim()) {
      log(t("msg.noHeader"), "err");
      return;
    }
    let options;
    try {
      const unitFactor = Number($("unitFactor").value);
      if (!Number.isFinite(unitFactor) || unitFactor <= 0) throw new Error(t("msg.parseUnit"));
      options = {
        dims: parseDims(),
        convention: $("convSelect").value,
        unitFactor,
        enforceAsr: $("asrCheck").checked,
        asrMethod: $("asrMethod").value,
      };
    } catch (e) {
      log(t("msg.fail", { msg: e.message || e }), "err");
      return;
    }

    invalidateResult();
    logClear(t("msg.converting"));
    resetKpis();
    setBusy(true);

    if (ensureWorker()) {
      workerCall("convert-fc2-to-ifc2", {
        fc2Text,
        headerText,
        options,
      })
        .then((result) => {
          if (!result) return;
          handleConvertResult(result);
        })
        .catch((e) => {
          if (e && e.code === "E_CANCELED") log(t("msg.canceled"), "warn");
          else log(t("msg.fail", { msg: (e && e.message) || e }), "err");
        })
        .finally(() => {
          setBusy(false);
          updateConvertEnabled();
        });
    } else {
      setTimeout(() => {
        try {
          const result = core.convertFc2ToIfc2(fc2Text, headerText, options);
          handleConvertResult(result);
        } catch (e) {
          log(t("msg.fail", { msg: e.message || e }), "err");
        } finally {
          setBusy(false);
          updateConvertEnabled();
        }
      }, 20);
    }
  }

  function cancelConvert() {
    cancelWorker();
    log(t("msg.canceled"), "warn");
    setBusy(false);
    updateConvertEnabled();
  }

  function triggerDownload(text, filename) {
    const hasExt = /\.[A-Za-z0-9]+$/.test(filename);
    const blob = new Blob([text], {
      type: hasExt ? "text/plain;charset=utf-8" : "application/octet-stream",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function download() {
    if (!lastResult) {
      log(t("msg.noResult"), "err");
      return;
    }
    const name = $("outName").value.trim() || t("fwd.outname.default");
    triggerDownload(lastResult.text, name);
    log(t("msg.downloaded", { name }), "ok");
  }

  function copyOutput() {
    if (!lastResult) {
      log(t("msg.noResult"), "err");
      return;
    }
    const text = lastResult.text;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => log(t("msg.copied"), "ok"))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    ta.remove();
    log(ok ? t("msg.copied") : t("msg.copyFail"), ok ? "ok" : "err");
  }

  function loadSynthetic() {
    const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2], kOnsite: 8, kOff: -1 });
    fc2Text = syn.text;
    fc2Name = "synthetic_2atom_2x2x2.fc2";
    $("fc2FileName").textContent = fc2Name;
    const parsed = core.parseFc2(fc2Text);
    previewFc2({
      n: parsed.n,
      nBlocks: parsed.nBlocks,
      maxAbs: parsed.maxAbs,
      head: fc2Text.split(/\r?\n/).slice(0, 12).join("\n"),
    });
    $("headerInput").value = core.SAMPLE_HEADER_2ATOM;
    $("dimsInput").value = "2 2 2";
    invalidateResult();
    logClear(t("msg.sampleLoaded"), "ok");
    updateConvertEnabled();
  }

  function loadSampleHeader() {
    $("headerInput").value = core.SAMPLE_HEADER_2ATOM;
    invalidateResult(t("msg.stale"));
    log(t("msg.sampleHeaderLoaded"), "ok");
    updateConvertEnabled();
  }

  function onHeaderFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = core.parseIfc2Header(String(reader.result));
        $("headerInput").value = parsed.headerLines.join("\n") + "\n";
        invalidateResult(t("msg.stale"));
        log(t("msg.headerExtracted", { lines: parsed.headerLines.length }), "ok");
        updateConvertEnabled();
      } catch (e) {
        log(t("msg.headerExtractFail", { msg: e.message || e }), "err");
      }
    };
    reader.onerror = () => log(t("msg.fileReadFail"), "err");
    reader.readAsText(file);
  }

  function clearAll() {
    parseToken += 1;
    cancelWorker();
    fc2Text = null;
    fc2Name = "";
    lastResult = null;
    $("fc2File").value = "";
    $("ifc2HeaderFile").value = "";
    $("fc2FileName").textContent = t("fwd.noFile");
    $("fc2Meta").value = "";
    $("headerInput").value = "";
    $("dimsInput").value = "";
    $("outputPreview").value = "";
    $("btnDownload").disabled = true;
    $("btnCopy").disabled = true;
    setBusy(false);
    resetKpis();
    logClear(t("msg.cleared"));
    updateConvertEnabled();
  }

  function setupDrop(el, onFile) {
    if (!el) return;
    ["dragenter", "dragover"].forEach((ev) =>
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add("dragover");
      })
    );
    ["dragleave", "drop"].forEach((ev) =>
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove("dragover");
      })
    );
    el.addEventListener("drop", (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) onFile(files[0]);
    });
  }

  // -------------------------------------------------------------------------
  // Wiring
  // -------------------------------------------------------------------------

  window.I18N.init();
  logClear(t("msg.readyFwd"));
  ensureWorker();

  setupDrop($("fc2Drop"), onFc2File);
  $("fc2File").addEventListener("change", (e) => onFc2File(e.target.files && e.target.files[0]));
  $("ifc2HeaderFile").addEventListener("change", (e) =>
    onHeaderFile(e.target.files && e.target.files[0])
  );
  $("headerInput").addEventListener("input", () => {
    invalidateResult(t("msg.stale"));
    updateConvertEnabled();
  });
  $("dimsInput").addEventListener("input", () => invalidateResult(t("msg.stale")));
  $("convSelect").addEventListener("change", () => invalidateResult(t("msg.stale")));
  $("unitFactor").addEventListener("input", () => invalidateResult(t("msg.stale")));
  $("asrCheck").addEventListener("change", () => {
    $("asrMethod").disabled = !$("asrCheck").checked;
    invalidateResult(t("msg.stale"));
  });
  $("asrMethod").addEventListener("change", () => invalidateResult(t("msg.asrChanged")));
  $("btnConvert").addEventListener("click", doConvert);
  $("btnCancel").addEventListener("click", cancelConvert);
  $("btnDownload").addEventListener("click", download);
  $("btnCopy").addEventListener("click", copyOutput);
  $("btnLoadSample").addEventListener("click", loadSynthetic);
  $("btnLoadSampleHeader").addEventListener("click", loadSampleHeader);
  $("btnClear").addEventListener("click", clearAll);

  window.I18N.onChange(() => {
    if (!fc2Text) $("fc2FileName").textContent = t("fwd.noFile");
    updateConvertEnabled();
  });

  resetKpis();
  updateConvertEnabled();
})();
