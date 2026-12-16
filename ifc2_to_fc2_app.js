(function () {
  "use strict";

  const core = window.Fc2Core;
  const $ = (id) => document.getElementById(id);
  const t = (key, params) => window.I18N.t(key, params);
  const logEl = $("log");

  let ifc2Text = null;
  let ifc2Name = "";
  let lastResult = null;
  let busy = false;
  let parseToken = 0;

  let worker = null;
  let nextWorkerId = 1;
  const pending = new Map();

  function log(msg, cls) {
    const d = document.createElement("div");
    if (cls) d.className = cls;
    d.textContent = msg;
    logEl.appendChild(d);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function logClear(msg, cls) {
    logEl.innerHTML = "";
    if (msg) log(msg, cls);
  }

  function setKpi(id, val, cls) {
    const el = $(id);
    if (!el) return;
    el.textContent = val;
    el.className = "v" + (cls ? " " + cls : "");
  }

  const KPI_IDS = ["kpiN", "kpiNat", "kpiConv", "kpiHerm", "kpiAsr", "kpiLines", "kpiZ", "kpiTime"];
  function resetKpis() {
    KPI_IDS.forEach((id) => setKpi(id, "—"));
  }

  function setBusy(state) {
    busy = state;
    $("btnCancel").hidden = !state;
    $("btnConvert").disabled = state || !ifc2Text;
    if (state) {
      $("btnDownload").disabled = true;
      $("btnCopy").disabled = true;
      $("btnBorn").disabled = true;
    }
  }

  function updateEnabled() {
    $("btnConvert").disabled = busy || !ifc2Text;
  }

  function invalidateResult(reason) {
    if (!lastResult) return;
    lastResult = null;
    $("btnDownload").disabled = true;
    $("btnCopy").disabled = true;
    $("btnBorn").disabled = true;
    $("outputPreview").value = "";
    resetKpis();
    if (reason) log(reason, "warn");
  }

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

  function preview(parsed, head) {
    $("metaOut").value = [
      `File: ${ifc2Name}`,
      `nat=${parsed.nat}  ntyp=${parsed.ntyp}  ibrav=${parsed.ibrav}`,
      `mesh=${parsed.mesh.join("x")}  ncell=${parsed.ncell}  N=${parsed.N}`,
      `ifc blocks=${parsed.nBlocks}  lrigid=${parsed.hasZ}  lattice rows=${parsed.latticeRows}`,
      "---- first lines ----",
      head,
    ].join("\n");
  }

  function onFile(file) {
    if (!file) return;
    parseToken += 1;
    const token = parseToken;
    const sizeMb = file.size / 1024 / 1024;
    log(t("msg.reading", { name: file.name, size: sizeMb.toFixed(2) }));
    if (sizeMb > 50) log(t("msg.tooLarge", { size: sizeMb.toFixed(1) }), "warn");
    const r = new FileReader();
    r.onload = () => {
      if (token !== parseToken) return;
      ifc2Text = String(r.result);
      ifc2Name = file.name;
      $("fileName").textContent = file.name;
      invalidateResult();
      $("metaOut").value = t("msg.parsing");
      log(t("msg.parsing"));
      const head = ifc2Text.split(/\r?\n/).slice(0, 14).join("\n");
      if (ensureWorker()) {
        workerCall("parse-ifc2", { text: ifc2Text })
          .then((res) => {
            if (token !== parseToken || !res) return;
            preview(res, res.head);
            log(
              t("msg.parseOkIfc2", {
                nat: res.nat,
                mesh: res.mesh.join("x"),
                N: res.N,
                blocks: res.nBlocks,
              }),
              "ok"
            );
            updateEnabled();
          })
          .catch((e) => {
            if (token !== parseToken) return;
            if (e && e.code === "E_CANCELED") return;
            log(t("msg.parseFailIfc2", { msg: e.message || e }), "err");
            updateEnabled();
          });
      } else {
        try {
          const parsed = core.parseIfc2(ifc2Text);
          preview(parsed, head);
          log(
            t("msg.parseOkIfc2", {
              nat: parsed.nat,
              mesh: parsed.mesh.join("x"),
              N: parsed.N,
              blocks: parsed.nBlocks,
            }),
            "ok"
          );
        } catch (e) {
          log(t("msg.parseFailIfc2", { msg: e.message || e }), "err");
        }
        updateEnabled();
      }
    };
    r.onerror = () => log(t("msg.fileReadFail"), "err");
    r.readAsText(file);
  }

  function handleResult(res) {
    lastResult = res;
    const i = res.info;
    setKpi("kpiN", String(i.N));
    setKpi("kpiNat", `${i.nat} / ${i.mesh.join("×")}`);
    setKpi("kpiConv", i.convention);
    setKpi(
      "kpiHerm",
      i.hermiticityError.toExponential(3),
      i.hermiticityError < 1e-8 ? "ok" : i.hermiticityError < 1e-4 ? "warn" : "err"
    );
    setKpi(
      "kpiAsr",
      i.maxAsr.toExponential(3),
      i.maxAsr < 1e-6 ? "ok" : i.maxAsr < 1e-2 ? "warn" : "err"
    );
    setKpi("kpiLines", String(i.nLines));
    setKpi("kpiZ", i.hasZ ? "T (Z* present)" : "F");
    setKpi("kpiTime", i.elapsedMs + " ms");

    log(
      t("msg.doneRev", {
        N: i.N,
        conv: i.convention,
        onsite: i.onsiteXX.toExponential(6),
      }),
      "ok"
    );
    log(
      t("msg.hermAsrRev", {
        herm: i.hermiticityError.toExponential(3),
        asr: i.maxAsr.toExponential(3),
        onsite: i.onsiteXX.toExponential(6),
      }),
      i.hermiticityError < 1e-8 ? "ok" : "warn"
    );
    for (const w of i.warnings || []) log(t("msg.warn", { msg: w }), "warn");

    $("outputPreview").value =
      res.text.split("\n").slice(0, 36).join("\n") +
      `\n\n… (${i.nLines} lines total; download for full file)`;
    $("btnDownload").disabled = false;
    $("btnCopy").disabled = false;
    $("btnBorn").disabled = !res.bornText;
  }

  function doConvert() {
    if (!ifc2Text) {
      log(t("msg.noIfc2"), "err");
      return;
    }
    let options;
    try {
      const unitFactor = Number($("unitFactor").value);
      if (!Number.isFinite(unitFactor) || unitFactor <= 0) throw new Error(t("msg.parseUnit"));
      options = {
        convention: $("convSelect").value,
        unitFactor,
        includeNacMeta: true,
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
      workerCall("convert-ifc2-to-fc2", { ifc2Text, options })
        .then((res) => {
          if (res) handleResult(res);
        })
        .catch((e) => {
          if (e && e.code === "E_CANCELED") log(t("msg.canceled"), "warn");
          else log(t("msg.fail", { msg: (e && e.message) || e }), "err");
        })
        .finally(() => {
          setBusy(false);
          updateEnabled();
        });
    } else {
      setTimeout(() => {
        try {
          const res = core.convertIfc2ToFc2(ifc2Text, options);
          handleResult(res);
        } catch (e) {
          log(t("msg.fail", { msg: e.message || e }), "err");
        } finally {
          setBusy(false);
          updateEnabled();
        }
      }, 20);
    }
  }

  function cancelConvert() {
    cancelWorker();
    log(t("msg.canceled"), "warn");
    setBusy(false);
    updateEnabled();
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
    const name = $("outName").value.trim() || t("rev.outname.default");
    triggerDownload(lastResult.text, name);
    log(t("msg.downloaded", { name }), "ok");
  }

  function downloadBorn() {
    if (!lastResult || !lastResult.bornText) {
      log(t("msg.bornNone"), "err");
      return;
    }
    triggerDownload(lastResult.bornText, "BORN");
    log(t("msg.bornDownloaded"), "ok");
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

  function loadSample() {
    ifc2Text = core.generateSampleIfc2();
    ifc2Name = "sample_ifc2_2atom_2x2x2.fc";
    $("fileName").textContent = ifc2Name;
    try {
      const parsed = core.parseIfc2(ifc2Text);
      preview(parsed, ifc2Text.split(/\r?\n/).slice(0, 14).join("\n"));
    } catch (e) {
      $("metaOut").value = String(e.message || e);
    }
    invalidateResult();
    logClear(t("msg.sampleIfcLoaded"), "ok");
    updateEnabled();
  }

  function clearAll() {
    parseToken += 1;
    cancelWorker();
    ifc2Text = null;
    ifc2Name = "";
    lastResult = null;
    $("ifc2File").value = "";
    $("fileName").textContent = t("fwd.noFile");
    $("metaOut").value = "";
    $("outputPreview").value = "";
    $("btnDownload").disabled = true;
    $("btnCopy").disabled = true;
    $("btnBorn").disabled = true;
    setBusy(false);
    resetKpis();
    logClear(t("msg.cleared"));
    updateEnabled();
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

  window.I18N.init();
  logClear(t("msg.readyRev"));
  ensureWorker();

  setupDrop($("ifc2Drop"), onFile);
  $("ifc2File").addEventListener("change", (e) => onFile(e.target.files && e.target.files[0]));
  $("convSelect").addEventListener("change", () => invalidateResult(t("msg.stale")));
  $("unitFactor").addEventListener("input", () => invalidateResult(t("msg.stale")));
  $("btnConvert").addEventListener("click", doConvert);
  $("btnCancel").addEventListener("click", cancelConvert);
  $("btnDownload").addEventListener("click", download);
  $("btnBorn").addEventListener("click", downloadBorn);
  $("btnCopy").addEventListener("click", copyOutput);
  $("btnSample").addEventListener("click", loadSample);
  $("btnClear").addEventListener("click", clearAll);

  window.I18N.onChange(() => {
    if (!ifc2Text) $("fileName").textContent = t("fwd.noFile");
    updateEnabled();
  });

  resetKpis();
  updateEnabled();
})();
