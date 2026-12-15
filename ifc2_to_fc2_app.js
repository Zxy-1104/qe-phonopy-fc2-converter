(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  let ifc2Text = null;
  let lastResult = null;

  function log(msg, cls) {
    const d = document.createElement("div");
    if (cls) d.className = cls;
    d.textContent = msg;
    logEl.appendChild(d);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function logClear(msg) {
    logEl.innerHTML = "";
    if (msg) log(msg);
  }
  function setKpi(id, val, cls) {
    const el = $(id);
    el.textContent = val;
    el.className = "v" + (cls ? " " + cls : "");
  }
  function resetKpis() {
    ["kpiN", "kpiNat", "kpiConv", "kpiHerm", "kpiAsr", "kpiLines", "kpiZ", "kpiTime"].forEach((id) =>
      setKpi(id, "—")
    );
  }
  function updateEnabled() {
    $("btnConvert").disabled = !ifc2Text;
  }

  function preview(text, name, info) {
    const head = text.split(/\r?\n/).slice(0, 14).join("\n");
    $("metaOut").value =
      `文件: ${name}\n` +
      `nat=${info.nat}  ntyp=${info.ntyp}  ibrav=${info.ibrav}\n` +
      `mesh=${info.mesh.join("x")}  ncell=${info.ncell}  N=${info.N}\n` +
      `ifc 块数=${info.nBlocksIfc}  lrigid=${info.hasZ}\n` +
      `---- 文件开头 ----\n` + head;
  }

  function onFile(file) {
    if (!file) return;
    log(`读取 ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)…`);
    const r = new FileReader();
    r.onload = () => {
      try {
        ifc2Text = String(r.result);
        const parsed = Ifc2Fc2.parseIfc2(ifc2Text);
        $("fileName").textContent = file.name;
        preview(ifc2Text, file.name, parsed);
        log(`ifc2 解析成功：nat=${parsed.nat} mesh=${parsed.mesh.join("x")} N=${parsed.N} 块=${parsed.nBlocksIfc}`, "ok");
        updateEnabled();
      } catch (e) {
        ifc2Text = null;
        $("fileName").textContent = "解析失败";
        $("metaOut").value = String(e.message || e);
        log("解析失败: " + (e.message || e), "err");
        updateEnabled();
      }
    };
    r.onerror = () => log("文件读取失败", "err");
    r.readAsText(file);
  }

  function doConvert() {
    if (!ifc2Text) {
      log("请先载入 ifc2", "err");
      return;
    }
    logClear("开始 IFC2 → FC2 …");
    resetKpis();
    $("btnConvert").disabled = true;
    $("btnDownload").disabled = true;
    setTimeout(() => {
      try {
        const unitFactor = Number($("unitFactor").value);
        if (!Number.isFinite(unitFactor) || unitFactor <= 0) throw new Error("单位因子无效");
        const res = Ifc2Fc2.convert(ifc2Text, {
          convention: $("convSelect").value,
          unitFactor,
        });
        lastResult = res;
        const i = res.info;
        setKpi("kpiN", String(i.N));
        setKpi("kpiNat", `${i.nat} / ${i.mesh.join("×")}`);
        setKpi("kpiConv", i.convention);
        setKpi("kpiHerm", i.hermiticityError.toExponential(3),
          i.hermiticityError < 1e-8 ? "ok" : i.hermiticityError < 1e-4 ? "warn" : "err");
        setKpi("kpiAsr", i.maxAsr.toExponential(3),
          i.maxAsr < 1e-6 ? "ok" : i.maxAsr < 1e-2 ? "warn" : "err");
        setKpi("kpiLines", String(i.nLines));
        setKpi("kpiZ", i.hasZ ? "T（表头含 Z*）" : "F");
        setKpi("kpiTime", i.elapsedMs + " ms");
        log(`完成：N=${i.N} 排序=${i.convention} Φxx(I=1)=${i.onsiteXX.toExponential(6)} eV/Å²`, "ok");
        if (i.conventionErrors) {
          for (const [k, v] of Object.entries(i.conventionErrors)) {
            log(`  候选 ${k}: Herm=${v.toExponential(3)}`);
          }
        }
        $("outputPreview").value =
          res.text.split("\n").slice(0, 36).join("\n") +
          `\n\n…（共 ${i.nLines} 行）`;
        $("btnDownload").disabled = false;
      } catch (e) {
        log("转换失败: " + (e.message || e), "err");
        console.error(e);
      } finally {
        $("btnConvert").disabled = false;
        updateEnabled();
      }
    }, 20);
  }

  function download() {
    if (!lastResult) return;
    const blob = new Blob([lastResult.text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "FORCE_CONSTANTS_from_ifc2";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    log("已下载 FORCE_CONSTANTS_from_ifc2", "ok");
  }

  function loadSample() {
    ifc2Text = Ifc2Fc2.generateSampleIfc2();
    $("fileName").textContent = "sample_ifc2_2atom_2x2x2.fc";
    try {
      const parsed = Ifc2Fc2.parseIfc2(ifc2Text);
      preview(ifc2Text, "sample_ifc2_2atom_2x2x2.fc", parsed);
    } catch (e) {
      $("metaOut").value = String(e.message || e);
    }
    logClear("已载入合成 ifc2 示例（2 原子，mesh 2×2×2）", "ok");
    updateEnabled();
  }

  function clearAll() {
    ifc2Text = null;
    lastResult = null;
    $("ifc2File").value = "";
    $("fileName").textContent = "未选择";
    $("metaOut").value = "";
    $("outputPreview").value = "";
    $("btnDownload").disabled = true;
    resetKpis();
    logClear("已清空");
    updateEnabled();
  }

  $("ifc2File").addEventListener("change", (e) => onFile(e.target.files && e.target.files[0]));
  $("btnConvert").addEventListener("click", doConvert);
  $("btnDownload").addEventListener("click", download);
  $("btnSample").addEventListener("click", loadSample);
  $("btnClear").addEventListener("click", clearAll);
  resetKpis();
})();
