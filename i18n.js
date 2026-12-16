/* Minimal bilingual UI helper (zh-CN / en) with no external dependencies. */
(function (global) {
  "use strict";

  const DICT = {
    zh: {
      "nav.aria": "转换方向",
      "nav.fwd": "FC2 → IFC2",
      "nav.rev": "IFC2 → FC2",
      "lang.toggle": "EN",
      "lang.label": "切换到英文",

      "fwd.title": "FC2 → IFC2 转换器 · phonopy ⇄ Quantum ESPRESSO",
      "fwd.h1": "FC2 <span>→</span> IFC2 转换器",
      "fwd.sub":
        "将 phonopy / 有限差分的超胞二阶力常数（FORCE_CONSTANTS_2ND）约化为 Quantum ESPRESSO DFPT 实空间力常数（ifc2 / .fc）格式。",
      "fwd.badge": "Ry/bohr² · Hermiticity 自检 · 本地计算",
      "fwd.theory.h": "转换逻辑（物理）",
      "fwd.theory.p1":
        "<strong>FC2</strong>（phonopy 文本格式）存的是<strong>超胞原子对</strong>之间的 3×3 力常数矩阵 <code>Φ<sub>αβ</sub>(I, J)</code>，共 <code>N×N</code> 块，单位通常为 <code>eV/Å²</code>。<strong>IFC2</strong>（QE q2r / matdyn 的 <code>.fc</code>）存的是<strong>原胞基元原子</strong>在格矢 <code>R</code> 上的力常数 <code>Φ<sub>αβ</sub>(κ, κ′; R)</code>，单位为 <code>Ry/bohr²</code>。",
      "fwd.theory.p2":
        "转换的物理本质是<strong>晶体平移对称性约化</strong>：把超胞中每一对原子分解为「基元指标 + 胞平移」，再按格矢归并。对基元原子 κ 固定在原点胞、κ′ 位于胞 R 的情形，有",
      "fwd.theory.formula":
        "Φ<sub>αβ</sub>(κ, κ′; R) = Φ<sub>αβ</sub>( 超胞原子(0,κ), 超胞原子(R,κ′) ) × (eV/Å² → Ry/bohr²)",
      "fwd.theory.p3":
        "单位换算因子（CODATA 2018）：<code>(1/13.605693122994) / (1/0.529177210903)² ≈ 0.0205817166</code>。无需再乘质量——两种格式都是能量对位移的二阶导，质量在声子求解时才引入。",
      "fwd.theory.p4":
        "<strong>对称性约束</strong>用于校验与自动识别原子排序，而不是凭空生成数据：Hessian 对称性 <code>Φ<sub>αβ</sub>(κ,κ′;R) = Φ<sub>βα</sub>(κ′,κ;−R)</code>，以及声学和规则 <code>Σ<sub>κ′,R</sub> Φ(κ,κ′;R) = 0</code>。工具会比较两种常见超胞原子排序（basis-outer / cell-outer），取 Hermiticity 误差更小者，并在置信度低时给出警告。",
      "fwd.pipe.1t": "解析 FC2",
      "fwd.pipe.1d": "读入 N×N 的 3×3 矩阵块",
      "fwd.pipe.2t": "识别超胞",
      "fwd.pipe.2d": "由 N/nat 分解 n1×n2×n3",
      "fwd.pipe.3t": "指标映射",
      "fwd.pipe.3d": "(I,J) → (κ,κ′,R) 并检 Hermiticity",
      "fwd.pipe.4t": "写出 IFC2",
      "fwd.pipe.4d": "表头 + 3×3×nat×nat 块，单位换算",

      "fwd.panel1.h": "① FC2 文件接口",
      "fwd.panel1.hint":
        "接受文件上传或拖拽（力常数数据量大，不支持粘贴）。格式：首行 <code>N  N</code>，随后每对 <code>i j</code> + 3×3 矩阵。仅支持文本格式，不支持 HDF5。",
      "fwd.drop": "拖拽 FC2 文件到此处，或点击选择",
      "fwd.choose": "选择 FC2 文件",
      "fwd.noFile": "未选择",
      "fwd.metaLabel": "文件摘要 / 预览（只读）",
      "fwd.metaPlaceholder": "上传后显示原子数、块数与前几行…",
      "fwd.sample": "载入合成样例 FC2",
      "fwd.sampleHeader": "载入合成表头样例",
      "fwd.sampleDownload": "下载样例 FC2",
      "fwd.sampleHeaderDownload": "下载样例表头",

      "fwd.panel2.h": "② IFC2 表头接口",
      "fwd.panel2.hint":
        "粘贴 QE ifc2 的<strong>表头部分</strong>（ntyp/nat/ibrav、物种、原子位置、T/F；若 <code>T</code> 则再含 <strong>ε∞ 与 Born Z*</strong>）。<strong>ibrav≠0 不要求晶格矢量</strong>；<code>ibrav=0</code> 时首行后需有 3 行显式晶格。<code>F</code> 时表头在 T/F 行结束。不含 <code>n1 n2 n3</code> 网格行与力常数块；也可直接上传完整 ifc2 自动提取表头。",
      "fwd.headerLabel": "表头文本",
      "fwd.headerPlaceholder":
        "示例（F 表头）：\n2    2   1  5.6700000  0.0000000  1.0000000  0.0000000  0.0000000  0.0000000\n           1  'A '    40.0000000000\n           2  'B '    20.0000000000\n    1    1      0.0000000000      0.0000000000      0.0000000000\n    2    1      0.5000000000      0.5000000000      0.5000000000\n F",
      "fwd.uploadFull": "上传完整 ifc2 提取表头",

      "fwd.opt.h": "转换选项",
      "fwd.opt.hint":
        "超胞尺寸可留空自动分解；原子排序默认 auto（按 Hermiticity 选择，低置信度会警告）。",
      "fwd.dims.label": "超胞 n1 n2 n3（空格分隔，空=自动）",
      "fwd.dims.placeholder": "例如 4 4 4",
      "fwd.conv.label": "超胞原子排序",
      "fwd.conv.auto": "auto（推荐）",
      "fwd.conv.basis": "basis-outer（phonopy）",
      "fwd.conv.cell": "cell-outer",
      "fwd.unit.label": "单位因子 eV/Å²→Ry/bohr²",
      "fwd.asr.label": "强制声学和规则（ASR 修正）",
      "fwd.asr.methodLabel": "ASR 方法",
      "fwd.asr.symmetric": "symmetric（保 Hermiticity，推荐）",
      "fwd.asr.simple": "simple（仅改 on-site，等价 QE）",
      "fwd.btn.convert": "执行转换",
      "fwd.btn.cancel": "取消",
      "fwd.btn.download": "下载 ifc2 文件",
      "fwd.btn.copy": "复制输出",
      "fwd.btn.clear": "清空",
      "fwd.outname.label": "输出文件名",
      "fwd.outname.default": "FORCE_CONSTANTS_ifc2.fc",

      "status.h": "转换状态",
      "kpi.n": "超胞原子",
      "kpi.nat": "原胞原子 nat",
      "kpi.dims": "超胞尺寸",
      "kpi.conv": "原子排序",
      "kpi.herm": "Hermiticity 误差",
      "kpi.asr": "最大 |ASR|",
      "kpi.lines": "输出行数",
      "kpi.time": "耗时",
      "kpi.lrigid": "lrigid",
      "kpi.nRev": "超胞原子 N",
      "kpi.natRev": "nat / mesh",
      "kpi.convRev": "排序",
      "kpi.hermRev": "Herm 误差",
      "fwd.preview.h": "IFC2 输出预览",
      "fwd.preview.hint": "完整文件请点「下载 ifc2 文件」。预览仅显示开头若干行。",
      "fwd.card1.h": "FC2 文本格式（输入）",
      "fwd.card2.h": "IFC2 / .fc 格式（输出）",
      "footer.local":
        "本地纯前端计算 · 不上传数据 · 适用于 phonopy FORCE_CONSTANTS / phono3py FORCE_CONSTANTS_2ND → QE ifc2",
      "footer.revLink": "反向转换见 IFC2 → FC2",

      "rev.title": "IFC2 → FC2 转换器 · Quantum ESPRESSO ⇄ phonopy",
      "rev.h1": "IFC2 <span>→</span> FC2 转换器",
      "rev.sub":
        "将 Quantum ESPRESSO ifc2 / q2r 实空间力常数（.fc）反推为 phonopy 超胞文本格式 FORCE_CONSTANTS（FC2）。",
      "rev.badge": "Ry/bohr² → eV/Å² · basis-outer · Hermiticity 自检",
      "rev.theory.h": "反向转换逻辑（物理）",
      "rev.theory.p1":
        "正向（FC2 → IFC2）把超胞原子对约化成 (κ, κ′; R)。本页面是它的<strong>逆操作</strong>：读入完整 ifc2（表头 + n1 n2 n3 + 全部力常数块），按指标映射展开为超胞 <code>N×N</code> 块，并做反向单位换算。",
      "rev.formula":
        "Φ_sc( (0,κ), (R,κ′) )<sub>αβ</sub>\n  = Φ_ifc2<sub>αβ</sub>(κ,κ′;R) × (Ry/bohr² → eV/Å²)\n  = Φ_ifc2 × 13.605693122994 × (1/0.529177210903)²   ≈ × 48.58681215",
      "rev.theory.p2":
        "超胞原子数 N = nat × n1 × n2 × n3。默认使用 phonopy 的 <strong>basis-outer</strong> 排序：<code>idx = s·(n1 n2 n3) + l0 + n1·l1 + n1 n2·l2 + 1</code>（1-based），R 网格下标 <code>1 → R=0</code>。也可选择 cell-outer。",
      "rev.pipe.1t": "解析 ifc2",
      "rev.pipe.1d": "表头 + 3×3×nat×nat 块",
      "rev.pipe.2t": "校验对称性",
      "rev.pipe.2d": "Hermiticity / ASR 诊断",
      "rev.pipe.3t": "展开超胞",
      "rev.pipe.3d": "(κ,κ′,R) → (I,J)",
      "rev.pipe.4t": "单位换算",
      "rev.pipe.4d": "Ry/bohr² → eV/Å²，写出 FC2",
      "rev.note":
        "说明：ifc2 表头中的 ε∞ / Born 有效电荷（<code>lrigid=T</code>）只用于 matdyn 的 NAC，不会写进 phonopy 的短程 FC2。本页面可另外导出 phonopy BORN 文件；phonopy 要求只保留对称性独立原子，若原胞有对称性请按 phonopy <code>-v</code> 的输出删减对应行。",
      "rev.panel1.h": "① ifc2 文件接口",
      "rev.panel1.hint":
        "上传<strong>完整 ifc2 文件</strong>（含表头、可选 Z*/ε、<code>n1 n2 n3</code> 与全部力常数块）。支持拖拽；数据量大，仅支持文件上传。",
      "rev.drop": "拖拽 ifc2 / .fc 文件到此处，或点击选择",
      "rev.choose": "选择 ifc2 / .fc 文件",
      "rev.metaLabel": "解析摘要 / 预览（只读）",
      "rev.metaPlaceholder": "上传后显示 nat、mesh、块数…",
      "rev.sample": "载入合成示例 ifc2",
      "rev.sampleDownload": "下载样例 ifc2",
      "rev.opt.h": "② 转换选项",
      "rev.opt.hint":
        "ifc2 中的 <code>n1 n2 n3</code> 直接决定超胞尺寸，无需手动填写。输出 FC2 默认使用 phonopy 的 basis-outer 排序。",
      "rev.conv.label": "输出 FC2 原子排序",
      "rev.conv.basis": "basis-outer（phonopy，推荐）",
      "rev.conv.cell": "cell-outer",
      "rev.unit.label": "单位因子 Ry/bohr² → eV/Å²",
      "rev.btn.download": "下载 FORCE_CONSTANTS",
      "rev.btn.born": "下载 BORN（NAC 元数据）",
      "rev.outname.label": "输出文件名",
      "rev.outname.default": "FORCE_CONSTANTS",
      "rev.preview.h": "FC2 输出预览",
      "rev.preview.hint": "完整文件请点「下载 FORCE_CONSTANTS」。预览仅显示开头若干行。",
      "rev.card1.h": "ifc2 输入（QE）",
      "rev.card2.h": "FC2 输出（phonopy 文本）",
      "footer.revLocal": "本地纯前端计算 · 不上传数据 · 适用于 QE ifc2 → phonopy FORCE_CONSTANTS",
      "footer.fwdLink": "正向转换见 FC2 → IFC2",

      "msg.reading": "读取 {name}（{size} MB）…",
      "msg.tooLarge": "文件较大（{size} MB），浏览器内转换可能需要较长时间与内存。",
      "msg.parsing": "解析中…",
      "msg.parseOkFc2": "FC2 解析成功：N={n}，块={blocks}",
      "msg.parseFailFc2": "FC2 解析失败: {msg}",
      "msg.parseOkIfc2": "ifc2 解析成功：nat={nat} mesh={mesh} N={N} 块={blocks}",
      "msg.parseFailIfc2": "解析失败: {msg}",
      "msg.fileReadFail": "文件读取失败",
      "msg.noFc2": "请先上传 FC2 文件",
      "msg.noHeader": "请粘贴 ifc2 表头",
      "msg.noIfc2": "请先载入 ifc2",
      "msg.converting": "开始转换…",
      "msg.busy": "正在转换，请稍候…",
      "msg.doneFwd": "转换完成：nat={nat}，超胞={dims}，排序={conv}",
      "msg.doneRev": "完成：N={N} 排序={conv} Φxx(I=1)={onsite} eV/Å²",
      "msg.fail": "转换失败: {msg}",
      "msg.stale": "输入已变更，请重新转换。",
      "msg.canceled": "已取消。",
      "msg.copied": "已复制到剪贴板。",
      "msg.copyFail": "复制失败，请手动选择文本复制。",
      "msg.downloaded": "已触发下载 {name}",
      "msg.bornDownloaded": "已下载 BORN（NAC 元数据）",
      "msg.bornNone": "该 ifc2 无 lrigid=T 的 NAC 元数据。",
      "msg.noResult": "尚无可用结果",
      "msg.sampleLoaded": "已载入合成样例：2 原子原胞 × 2×2×2 超胞（N=16）",
      "msg.sampleHeaderLoaded": "已载入立方 2 原子表头样例（nat=2, ibrav=1, F）",
      "msg.headerExtracted": "已从完整 ifc2 提取表头（{lines} 行）",
      "msg.headerExtractFail": "提取表头失败: {msg}",
      "msg.cleared": "已清空",
      "msg.readyFwd": "就绪：上传 FC2 + 粘贴 ifc2 表头，或先点「载入合成样例」。",
      "msg.readyRev": "就绪：上传完整 ifc2，或点「载入合成示例」。",
      "msg.sampleIfcLoaded": "已载入合成 ifc2 示例（2 原子，mesh 2×2×2）",
      "msg.candidate": "  排序候选 {name}: Herm err = {err}",
      "msg.hermAsrFwd": "Hermiticity={herm} | max|ASR|={asr} | Φxx(κ=1,R=0)={onsite} Ry/bohr²",
      "msg.hermAsrRev": "Hermiticity={herm} | max|ASR|={asr} | Φxx(I=1)={onsite} eV/Å²",
      "msg.warn": "警告: {msg}",
      "msg.parseUnit": "单位因子无效",
      "msg.dimsInvalid": "超胞尺寸应为三个正整数，例如 4 4 4",
      "msg.asrChanged": "ASR 方法已切换，请重新转换。",
      "msg.langChanged": "界面语言已切换。",
    },
    en: {
      "nav.aria": "Conversion direction",
      "nav.fwd": "FC2 → IFC2",
      "nav.rev": "IFC2 → FC2",
      "lang.toggle": "中文",
      "lang.label": "Switch to Chinese",

      "fwd.title": "FC2 → IFC2 Converter · phonopy ⇄ Quantum ESPRESSO",
      "fwd.h1": "FC2 <span>→</span> IFC2 Converter",
      "fwd.sub":
        "Reduce phonopy / finite-displacement supercell second-order force constants (FORCE_CONSTANTS_2ND) to Quantum ESPRESSO DFPT real-space force constants (ifc2 / .fc).",
      "fwd.badge": "Ry/bohr² · Hermiticity checks · local only",
      "fwd.theory.h": "Conversion logic (physics)",
      "fwd.theory.p1":
        "<strong>FC2</strong> (phonopy text format) stores 3×3 force-constant matrices <code>Φ<sub>αβ</sub>(I, J)</code> between <strong>supercell atom pairs</strong>, with <code>N×N</code> blocks, usually in <code>eV/Å²</code>. <strong>IFC2</strong> (QE q2r / matdyn <code>.fc</code>) stores force constants between <strong>primitive-cell basis atoms</strong> at lattice vectors <code>R</code>: <code>Φ<sub>αβ</sub>(κ, κ′; R)</code> in <code>Ry/bohr²</code>.",
      "fwd.theory.p2":
        "The conversion is a reduction by <strong>crystal translational symmetry</strong>: each supercell atom pair is decomposed into a basis index plus a cell translation, then grouped by lattice vector. With basis atom κ fixed in the home cell and κ′ in cell R:",
      "fwd.theory.formula":
        "Φ<sub>αβ</sub>(κ, κ′; R) = Φ<sub>αβ</sub>( supercell atom (0,κ), supercell atom (R,κ′) ) × (eV/Å² → Ry/bohr²)",
      "fwd.theory.p3":
        "Unit factor (CODATA 2018): <code>(1/13.605693122994) / (1/0.529177210903)² ≈ 0.0205817166</code>. Masses are not folded into Φ; they enter only when building D(q).",
      "fwd.theory.p4":
        "<strong>Symmetry constraints</strong> are used for validation and automatic atom-ordering detection, not for generating data: Hessian symmetry <code>Φ<sub>αβ</sub>(κ,κ′;R) = Φ<sub>βα</sub>(κ′,κ;−R)</code> and the acoustic sum rule <code>Σ<sub>κ′,R</sub> Φ(κ,κ′;R) = 0</code>. The tool compares the two common supercell orderings (basis-outer / cell-outer), picks the smaller Hermiticity error, and warns when confidence is low.",
      "fwd.pipe.1t": "Parse FC2",
      "fwd.pipe.1d": "Read N×N blocks of 3×3 matrices",
      "fwd.pipe.2t": "Detect supercell",
      "fwd.pipe.2d": "Factor N/nat into n1×n2×n3",
      "fwd.pipe.3t": "Index mapping",
      "fwd.pipe.3d": "(I,J) → (κ,κ′,R) + Hermiticity check",
      "fwd.pipe.4t": "Write IFC2",
      "fwd.pipe.4d": "Header + 3×3×nat×nat blocks, unit conversion",

      "fwd.panel1.h": "① FC2 file input",
      "fwd.panel1.hint":
        "Upload or drag a file (large matrices; no paste). Format: first line <code>N  N</code>, then each pair <code>i j</code> followed by a 3×3 matrix. Text format only; HDF5 is not supported.",
      "fwd.drop": "Drop an FC2 file here, or click to choose",
      "fwd.choose": "Choose FC2 file",
      "fwd.noFile": "No file selected",
      "fwd.metaLabel": "File summary / preview (read-only)",
      "fwd.metaPlaceholder": "Atom count, block count and first lines appear here…",
      "fwd.sample": "Load synthetic FC2 sample",
      "fwd.sampleHeader": "Load synthetic header sample",
      "fwd.sampleDownload": "Download sample FC2",
      "fwd.sampleHeaderDownload": "Download sample header",

      "fwd.panel2.h": "② IFC2 header input",
      "fwd.panel2.hint":
        "Paste the <strong>header part</strong> of a QE ifc2 file (ntyp/nat/ibrav, species, atomic positions, T/F; if <code>T</code>, also <strong>ε∞ and Born Z*</strong>). <strong>ibrav≠0 needs no lattice vectors</strong>; <code>ibrav=0</code> requires 3 explicit lattice lines after line 1. With <code>F</code> the header ends at the T/F line. Do not include the <code>n1 n2 n3</code> mesh line or force-constant blocks; alternatively upload a complete ifc2 file to extract the header.",
      "fwd.headerLabel": "Header text",
      "fwd.headerPlaceholder":
        "Example (F header):\n2    2   1  5.6700000  0.0000000  1.0000000  0.0000000  0.0000000  0.0000000\n           1  'A '    40.0000000000\n           2  'B '    20.0000000000\n    1    1      0.0000000000      0.0000000000      0.0000000000\n    2    1      0.5000000000      0.5000000000      0.5000000000\n F",
      "fwd.uploadFull": "Upload complete ifc2 to extract header",

      "fwd.opt.h": "Conversion options",
      "fwd.opt.hint":
        "Leave supercell dimensions empty for auto factorization; atom ordering defaults to auto (Hermiticity-based, warns on low confidence).",
      "fwd.dims.label": "Supercell n1 n2 n3 (space-separated, empty = auto)",
      "fwd.dims.placeholder": "e.g. 4 4 4",
      "fwd.conv.label": "Supercell atom ordering",
      "fwd.conv.auto": "auto (recommended)",
      "fwd.conv.basis": "basis-outer (phonopy)",
      "fwd.conv.cell": "cell-outer",
      "fwd.unit.label": "Unit factor eV/Å² → Ry/bohr²",
      "fwd.asr.label": "Enforce acoustic sum rule (ASR correction)",
      "fwd.asr.methodLabel": "ASR method",
      "fwd.asr.symmetric": "symmetric (preserves Hermiticity, recommended)",
      "fwd.asr.simple": "simple (on-site only, QE-equivalent)",
      "fwd.btn.convert": "Convert",
      "fwd.btn.cancel": "Cancel",
      "fwd.btn.download": "Download ifc2",
      "fwd.btn.copy": "Copy output",
      "fwd.btn.clear": "Clear",
      "fwd.outname.label": "Output file name",
      "fwd.outname.default": "FORCE_CONSTANTS_ifc2.fc",

      "status.h": "Status",
      "kpi.n": "Supercell atoms",
      "kpi.nat": "Primitive nat",
      "kpi.dims": "Supercell",
      "kpi.conv": "Ordering",
      "kpi.herm": "Hermiticity error",
      "kpi.asr": "max |ASR|",
      "kpi.lines": "Output lines",
      "kpi.time": "Time",
      "kpi.lrigid": "lrigid",
      "kpi.nRev": "Supercell atoms N",
      "kpi.natRev": "nat / mesh",
      "kpi.convRev": "Ordering",
      "kpi.hermRev": "Herm error",
      "fwd.preview.h": "IFC2 output preview",
      "fwd.preview.hint":
        "Use “Download ifc2” for the complete file. Preview shows the first lines only.",
      "fwd.card1.h": "FC2 text format (input)",
      "fwd.card2.h": "IFC2 / .fc format (output)",
      "footer.local":
        "Local-only browser computation · no data uploaded · phonopy FORCE_CONSTANTS / phono3py FORCE_CONSTANTS_2ND → QE ifc2",
      "footer.revLink": "Reverse conversion: IFC2 → FC2",

      "rev.title": "IFC2 → FC2 Converter · Quantum ESPRESSO ⇄ phonopy",
      "rev.h1": "IFC2 <span>→</span> FC2 Converter",
      "rev.sub":
        "Expand Quantum ESPRESSO ifc2 / q2r real-space force constants (.fc) into phonopy text FORCE_CONSTANTS (FC2).",
      "rev.badge": "Ry/bohr² → eV/Å² · basis-outer · Hermiticity checks",
      "rev.theory.h": "Reverse conversion logic (physics)",
      "rev.theory.p1":
        "The forward direction (FC2 → IFC2) reduces supercell atom pairs to (κ, κ′; R). This page is its <strong>inverse</strong>: read a complete ifc2 file (header + n1 n2 n3 + all force-constant blocks), expand to supercell <code>N×N</code> blocks, and apply the inverse unit conversion.",
      "rev.formula":
        "Φ_sc( (0,κ), (R,κ′) )<sub>αβ</sub>\n  = Φ_ifc2<sub>αβ</sub>(κ,κ′;R) × (Ry/bohr² → eV/Å²)\n  = Φ_ifc2 × 13.605693122994 × (1/0.529177210903)²   ≈ × 48.58681215",
      "rev.theory.p2":
        "Number of supercell atoms N = nat × n1 × n2 × n3. The default is phonopy's <strong>basis-outer</strong> ordering: <code>idx = s·(n1 n2 n3) + l0 + n1·l1 + n1 n2·l2 + 1</code> (1-based), with R index <code>1 → R=0</code>. cell-outer is also available.",
      "rev.pipe.1t": "Parse ifc2",
      "rev.pipe.1d": "Header + 3×3×nat×nat blocks",
      "rev.pipe.2t": "Validate symmetry",
      "rev.pipe.2d": "Hermiticity / ASR diagnostics",
      "rev.pipe.3t": "Expand supercell",
      "rev.pipe.3d": "(κ,κ′,R) → (I,J)",
      "rev.pipe.4t": "Unit conversion",
      "rev.pipe.4d": "Ry/bohr² → eV/Å², write FC2",
      "rev.note":
        "Note: ε∞ / Born effective charges in the ifc2 header (<code>lrigid=T</code>) are only for matdyn NAC and are not written into phonopy short-range FC2. This page can export a phonopy BORN file separately; phonopy expects only symmetry-independent atoms, so reduce the rows according to phonopy <code>-v</code> if your cell has symmetry.",
      "rev.panel1.h": "① ifc2 file input",
      "rev.panel1.hint":
        "Upload a <strong>complete ifc2 file</strong> (header, optional Z*/ε, <code>n1 n2 n3</code> and all force-constant blocks). Drag-and-drop is supported; file upload only.",
      "rev.drop": "Drop an ifc2 / .fc file here, or click to choose",
      "rev.choose": "Choose ifc2 / .fc file",
      "rev.metaLabel": "Parse summary / preview (read-only)",
      "rev.metaPlaceholder": "nat, mesh and block count appear here…",
      "rev.sample": "Load synthetic ifc2 sample",
      "rev.sampleDownload": "Download sample ifc2",
      "rev.opt.h": "② Conversion options",
      "rev.opt.hint":
        "The <code>n1 n2 n3</code> mesh in ifc2 fixes the supercell size. Output FC2 defaults to phonopy's basis-outer ordering.",
      "rev.conv.label": "Output FC2 atom ordering",
      "rev.conv.basis": "basis-outer (phonopy, recommended)",
      "rev.conv.cell": "cell-outer",
      "rev.unit.label": "Unit factor Ry/bohr² → eV/Å²",
      "rev.btn.download": "Download FORCE_CONSTANTS",
      "rev.btn.born": "Download BORN (NAC metadata)",
      "rev.outname.label": "Output file name",
      "rev.outname.default": "FORCE_CONSTANTS",
      "rev.preview.h": "FC2 output preview",
      "rev.preview.hint":
        "Use “Download FORCE_CONSTANTS” for the complete file. Preview shows the first lines only.",
      "rev.card1.h": "ifc2 input (QE)",
      "rev.card2.h": "FC2 output (phonopy text)",
      "footer.revLocal":
        "Local-only browser computation · no data uploaded · QE ifc2 → phonopy FORCE_CONSTANTS",
      "footer.fwdLink": "Forward conversion: FC2 → IFC2",

      "msg.reading": "Reading {name} ({size} MB)…",
      "msg.tooLarge":
        "Large file ({size} MB): in-browser conversion may take a while and use significant memory.",
      "msg.parsing": "Parsing…",
      "msg.parseOkFc2": "FC2 parsed: N={n}, blocks={blocks}",
      "msg.parseFailFc2": "FC2 parse failed: {msg}",
      "msg.parseOkIfc2": "ifc2 parsed: nat={nat} mesh={mesh} N={N} blocks={blocks}",
      "msg.parseFailIfc2": "Parse failed: {msg}",
      "msg.fileReadFail": "File read failed",
      "msg.noFc2": "Please upload an FC2 file first",
      "msg.noHeader": "Please paste an ifc2 header",
      "msg.noIfc2": "Please load an ifc2 file first",
      "msg.converting": "Converting…",
      "msg.busy": "Converting, please wait…",
      "msg.doneFwd": "Done: nat={nat}, supercell={dims}, ordering={conv}",
      "msg.doneRev": "Done: N={N} ordering={conv} Φxx(I=1)={onsite} eV/Å²",
      "msg.fail": "Conversion failed: {msg}",
      "msg.stale": "Inputs changed; convert again.",
      "msg.canceled": "Canceled.",
      "msg.copied": "Copied to clipboard.",
      "msg.copyFail": "Copy failed; select and copy manually.",
      "msg.downloaded": "Download triggered: {name}",
      "msg.bornDownloaded": "BORN (NAC metadata) downloaded",
      "msg.bornNone": "This ifc2 has no lrigid=T NAC metadata.",
      "msg.noResult": "No result yet",
      "msg.sampleLoaded": "Synthetic sample loaded: 2-atom primitive × 2×2×2 supercell (N=16)",
      "msg.sampleHeaderLoaded": "Cubic 2-atom header sample loaded (nat=2, ibrav=1, F)",
      "msg.headerExtracted": "Header extracted from complete ifc2 ({lines} lines)",
      "msg.headerExtractFail": "Header extraction failed: {msg}",
      "msg.cleared": "Cleared",
      "msg.readyFwd": "Ready: upload FC2 + paste ifc2 header, or load the synthetic sample.",
      "msg.readyRev": "Ready: upload a complete ifc2 file, or load the synthetic sample.",
      "msg.sampleIfcLoaded": "Synthetic ifc2 sample loaded (2 atoms, mesh 2×2×2)",
      "msg.candidate": "  ordering candidate {name}: Herm err = {err}",
      "msg.hermAsrFwd": "Hermiticity={herm} | max|ASR|={asr} | Φxx(κ=1,R=0)={onsite} Ry/bohr²",
      "msg.hermAsrRev": "Hermiticity={herm} | max|ASR|={asr} | Φxx(I=1)={onsite} eV/Å²",
      "msg.warn": "Warning: {msg}",
      "msg.parseUnit": "Invalid unit factor",
      "msg.dimsInvalid": "Supercell dimensions must be three positive integers, e.g. 4 4 4",
      "msg.asrChanged": "ASR method changed; convert again.",
      "msg.langChanged": "UI language switched.",
    },
  };

  let currentLang = "zh";
  const listeners = [];

  function detectLang() {
    try {
      const saved = global.localStorage && global.localStorage.getItem("fc2conv-lang");
      if (saved === "zh" || saved === "en") return saved;
    } catch (e) {
      /* ignore */
    }
    try {
      const q = new URLSearchParams(global.location.search).get("lang");
      if (q === "zh" || q === "en") return q;
    } catch (e) {
      /* ignore */
    }
    const nav =
      (global.navigator && (global.navigator.language || global.navigator.userLanguage)) || "zh";
    return String(nav).toLowerCase().startsWith("zh") ? "zh" : "en";
  }

  function t(key, params) {
    const table = DICT[currentLang] || DICT.zh;
    let s = Object.prototype.hasOwnProperty.call(table, key)
      ? table[key]
      : DICT.zh[key] !== undefined
        ? DICT.zh[key]
        : key;
    if (params) {
      s = s.replace(/\{(\w+)\}/g, (m, name) =>
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : m
      );
    }
    return s;
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    scope.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = t(el.getAttribute("data-i18n-html"));
    });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    if (document.documentElement) {
      document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
    }
    const toggle = document.getElementById("langToggle");
    if (toggle) {
      toggle.textContent = t("lang.toggle");
      toggle.setAttribute("aria-label", t("lang.label"));
    }
  }

  function setLang(lang) {
    currentLang = lang === "en" ? "en" : "zh";
    try {
      global.localStorage && global.localStorage.setItem("fc2conv-lang", currentLang);
    } catch (e) {
      /* ignore */
    }
    apply();
    listeners.forEach((fn) => {
      try {
        fn(currentLang);
      } catch (e) {
        /* ignore */
      }
    });
  }

  function init() {
    currentLang = detectLang();
    apply();
    const toggle = document.getElementById("langToggle");
    if (toggle) {
      toggle.addEventListener("click", () => {
        setLang(currentLang === "zh" ? "en" : "zh");
      });
    }
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  global.I18N = {
    t,
    apply,
    init,
    setLang,
    onChange,
    get lang() {
      return currentLang;
    },
    dict: DICT,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.I18N;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
