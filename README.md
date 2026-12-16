# qe-phonopy-fc2-converter

**Quantum ESPRESSO `ifc2` ⇄ phonopy `FC2` 双向力常数格式转换器**  
**Bidirectional converter between Quantum ESPRESSO `ifc2` and phonopy `FC2` force-constant formats**

[![CI](https://github.com/Zxy-1104/qe-phonopy-fc2-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/Zxy-1104/qe-phonopy-fc2-converter/actions/workflows/ci.yml)
[![GitHub Pages](https://img.shields.io/badge/online-GitHub%20Pages-blue)](https://zxy-1104.github.io/qe-phonopy-fc2-converter/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Version](https://img.shields.io/badge/version-2.0.0-blue)](CHANGELOG.md)

**在线使用 / Online demo:** <https://zxy-1104.github.io/qe-phonopy-fc2-converter/>

[简体中文](#简体中文) · [English](#english)

---

## 简体中文

在浏览器或命令行中，把 **phonopy / 有限差分 `FC2`**（`FORCE_CONSTANTS`、`FORCE_CONSTANTS_2ND` 文本格式）与 **Quantum ESPRESSO `ifc2`** 实空间二阶力常数（`.fc` / `q2r` 格式）互相转换。全部计算在本地完成，不上传任何文件。

### 功能特性

- **两个方向，同一套核心**：
  - `FC2 → IFC2`：上传 phonopy FC2，粘贴表头（或上传完整 ifc2 自动提取表头），生成完整 ifc2 文件
  - `IFC2 → FC2`：上传完整 ifc2，展开为 phonopy `FORCE_CONSTANTS`
- **在线 + 离线**：GitHub Pages 直接可用；也可下载本仓库后双击 `index.html` 本地离线运行
- **中英双语界面**：页面右上角一键切换，无任何外部 CDN、字体或统计脚本
- **完整格式支持**：
  - `ibrav ≠ 0`（不要求晶格行）与 `ibrav = 0`（首行后 3 行显式晶格矢量）
  - `lrigid = T/F`、`.TRUE./.FALSE.`；`T` 时解析并透传 ε∞ 与 Born 有效电荷 `Z*`
  - CRLF、空行、`#` / `!` 注释行
  - 严格整数/浮点校验，错误信息带真实文件行号与错误码
  - 重复块、缺失块、重复 R 点、多余数据、截断文件均会明确报错
- **单位换算（CODATA 2018）**：
  - `eV/Å² → Ry/bohr²`：`(1/13.605693122994)/(1/0.529177210903)² ≈ 0.020581716639325204`
  - `Ry/bohr² → eV/Å²`：`48.58681214614109`
- **超胞与排序**：
  - 自动分解 `N/nat → n1×n2×n3`（可手动指定异向超胞）
  - 按 Hermiticity 自动识别 `basis-outer` / `cell-outer`，同时给出两种候选误差；低置信度时明确警告
  - 反向默认使用 phonopy 的 `basis-outer` 排序
- **ASR 修正**：
  - `symmetric`（默认）：在 Hermitian 部分上做 `P F P` 投影，**同时严格保持 Hermiticity 与声学和规则**，适用于一般多原子体系
  - `simple`：只修改 on-site `R=0` 块，等价 QE `asr='simple'`；若破坏 Hermiticity 会给出警告
- **NAC 元数据**：反向转换可额外导出 phonopy `BORN` 文件（ε∞ + `Z*`）
- **大文件友好**：Web Worker 后台计算、取消按钮、文件大小提示、结果失效保护；432 原子体系约 0.8 s 完成正向转换
- **命令行工具**：`cli.js` 支持批量/脚本化转换与 JSON 诊断
- **可复现验证**：29 项单元测试、5 项浏览器端到端测试、独立 Python 物理验证脚本、性能基准脚本

### 快速开始

#### 在线使用

打开 <https://zxy-1104.github.io/qe-phonopy-fc2-converter/>：

- **FC2 → IFC2**：上传 FC2 文件 → 粘贴 ifc2 表头（或上传完整 ifc2 自动提取）→ 选择选项 → 执行转换 → 下载
- **IFC2 → FC2**：上传完整 ifc2 文件 → 执行转换 → 下载 `FORCE_CONSTANTS`（若 `lrigid=T` 可另存 `BORN`）

页面内置合成样例（2 原子 × 2×2×2 超胞）和可下载样例文件，可直接试用。

<img src="docs/screenshot-fc2-to-ifc2.png" width="760" alt="FC2 → IFC2 页面截图" />
<img src="docs/screenshot-ifc2-to-fc2.png" width="760" alt="IFC2 → FC2 页面截图" />

#### 本地离线使用

直接双击 `index.html` 即可（Chrome / Edge / Firefox / Safari 现代版本）。  
如需通过 HTTP 运行（例如测试 Web Worker 路径）：

```bash
npm run serve
# 打开 http://127.0.0.1:4173/
```

### 命令行使用

```bash
# FC2 → IFC2（header 可以是表头文件，也可以是完整 ifc2 文件）
node cli.js fc2-to-ifc2 FORCE_CONSTANTS header.txt -o espresso.ifc2 \
  --dims "4 4 4" --asr --asr-method symmetric --json

# IFC2 → FC2，并导出 phonopy BORN
node cli.js ifc2-to-fc2 espresso.ifc2 -o FORCE_CONSTANTS --born BORN --json

# 查看 ifc2 摘要
node cli.js info espresso.ifc2 --json
```

安装为全局命令后也可使用 `qe-fc2-convert`：

```bash
npm install -g .
qe-fc2-convert fc2-to-ifc2 FORCE_CONSTANTS header.txt -o espresso.ifc2
```

常用选项：

| 命令          | 选项                           | 说明                                                 |
| ------------- | ------------------------------ | ---------------------------------------------------- |
| 通用          | `-h, --help` / `-v, --version` | 帮助 / 版本                                          |
| 通用          | `-o, --out <file>`             | 输出路径；`-` 表示标准输出                           |
| 通用          | `--json`                       | 向标准输出打印 JSON 诊断（`ok`、`info`、`warnings`） |
| `fc2-to-ifc2` | `--dims <n1 n2 n3>`            | 指定超胞尺寸（默认自动）                             |
| `fc2-to-ifc2` | `--convention <name>`          | `auto`（默认）/ `basis-outer` / `cell-outer`         |
| `fc2-to-ifc2` | `--asr` / `--no-asr`           | 是否做 ASR 修正（默认关闭）                          |
| `fc2-to-ifc2` | `--asr-method <name>`          | `symmetric`（默认）/ `simple`                        |
| `fc2-to-ifc2` | `--unit-factor <number>`       | 覆盖默认单位因子                                     |
| `ifc2-to-fc2` | `--convention <name>`          | `basis-outer`（默认，phonopy）/ `cell-outer`         |
| `ifc2-to-fc2` | `--born <file>`                | 导出 phonopy `BORN` 文件                             |
| `ifc2-to-fc2` | `--no-nac`                     | 不生成 BORN 元数据                                   |

退出码：`0` 成功；`1` 失败（错误码与行号输出到 stderr，或在 `--json` 模式下输出到 stdout）。

### 转换逻辑

正向——把超胞 FC2 按 `(κ, R)` 约化到原胞：

```text
Φ_{αβ}(κ, κ′; R) = Φ_sc((0κ), (Rκ′)) × (1/13.605693122994) / (1/0.529177210903)²
```

反向——同一映射展开为完整超胞 `N×N` 矩阵：

```text
Φ_sc((0κ), (Rκ′)) = Φ_{αβ}(κ, κ′; R) × 13.605693122994 / (0.529177210903)²
```

- `Φ` 不含质量；质量只在 phonopy / matdyn 构造 `D(q)` 时引入。
- 点群无关的格式映射；超胞原子排序由 Hermiticity 自动判别，也可手动指定。
- ifc2 表头中的 ε∞、Born 有效电荷只用于 matdyn 的 NAC，正向原样透传，反向不写进 FC2；可另行导出 `BORN` 文件。
- `symmetric` ASR 在 Hermitian 部分上做投影 `F' = P F P`（`P = I − 11ᵀ/N`），同时满足 `Σ Φ = 0` 与 `Φ_αβ(κ,κ′;R) = Φ_βα(κ′,κ;−R)`；`simple` 仅修改 on-site `R=0` 块，等价 QE `asr='simple'`。

详细格式与推导见 [`docs/FORMAT.md`](docs/FORMAT.md) 与 [`docs/PHYSICS.md`](docs/PHYSICS.md)。

### 文件结构

| 文件                                      | 作用                                                       |
| ----------------------------------------- | ---------------------------------------------------------- |
| `core.js`                                 | 共享核心：解析、校验、单位换算、ASR、正反向转换、BORN 导出 |
| `converter.js`                            | `FC2 → IFC2` 兼容入口（导出 `Fc2Ifc2`）                    |
| `ifc2_to_fc2.js`                          | `IFC2 → FC2` 兼容入口（导出 `Ifc2Fc2`）                    |
| `cli.js`                                  | 命令行工具                                                 |
| `index.html` / `app.js`                   | `FC2 → IFC2` 页面与交互                                    |
| `ifc2_to_fc2.html` / `ifc2_to_fc2_app.js` | `IFC2 → FC2` 页面与交互                                    |
| `i18n.js`                                 | 中英双语界面                                               |
| `worker.js`                               | Web Worker 后台解析/转换                                   |
| `styles.css`                              | 共用样式                                                   |
| `samples/`                                | 可复现合成样例（FC2、ifc2、表头）                          |
| `tests/`                                  | Node 单元测试与 Playwright 端到端测试                      |
| `scripts/`                                | 样例生成与本地静态服务器                                   |
| `validation/validate_physics.py`          | 独立 Python 物理验证（动力学矩阵/特征值/声学模）           |
| `bench/benchmark.js`                      | 性能基准脚本                                               |

### 支持范围

| 项目                                                   | 支持情况                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| phonopy `FORCE_CONSTANTS` / `FORCE_CONSTANTS_2ND` 文本 | ✅                                                                        |
| phonopy HDF5 / XML 等二进制或 XML 格式                 | ❌ 明确报错，仅支持文本                                                   |
| QE ifc2 `ibrav = 0–14` 及变体 `-3,-5,-9,-12,-13,91`    | ✅                                                                        |
| `ibrav = 0` 的 3 行显式晶格                            | ✅                                                                        |
| `lrigid = T/F`、`.TRUE./.FALSE.`、`.T./.F.`            | ✅                                                                        |
| CRLF / 空行 / `#`、`!` 注释                            | ✅                                                                        |
| 任意超胞矩阵 / 任意原子重排                            | ❌ 仅支持 `basis-outer` 与 `cell-outer` 两种常见排序                      |
| 异向超胞（如 `2×2×4`）                                 | ✅ 手动填写 `n1 n2 n3`                                                    |
| 反向导出 `BORN`                                        | ✅ 写出 ifc2 中全部原子；phonopy 仅接受对称性独立原子，需按 `-v` 输出删减 |

### 错误码

错误信息格式：`[E_CODE] message (line N)`，行号为原始文件真实行号（跳过空行/注释也保持准确）。

| 错误码                        | 含义                                                 |
| ----------------------------- | ---------------------------------------------------- |
| `E_INT` / `E_FLOAT`           | 整数/浮点数格式非法（如 `1abc`）                     |
| `E_FORMAT`                    | 字段数量或行格式不符合格式规范                       |
| `E_VALUE`                     | 数值越界或不一致（如块下标、网格尺寸、N/nat 不整除） |
| `E_IBRAV`                     | 不支持的 `ibrav`                                     |
| `E_LRIGID`                    | 缺少 `T/F` 行或内容无法识别                          |
| `E_TRUNCATED`                 | 文件在表头/块/矩阵行处截断                           |
| `E_DUP_BLOCK` / `E_DUP_R`     | 重复的力常数块 / 同一块内重复的 R 点                 |
| `E_MISSING_BLOCK`             | 缺少力常数块（会列出缺失项）                         |
| `E_EXTRA_DATA`                | 所有块结束后仍有多余数据                             |
| `E_NAC`                       | 请求导出 BORN 但 `lrigid=F`                          |
| `E_IO` / `E_CLI` / `E_WORKER` | 文件读写、命令行参数或 Worker 错误                   |

### 验证与测试

```bash
npm install
npm test                     # 28 项 Node 单元测试
npm run lint                 # ESLint
npm run format:check         # Prettier
npm run test:e2e             # 5 项 Playwright 浏览器端到端测试
npm run validate:physics     # 独立 Python 物理验证（需要 numpy）
npm run bench -- --full      # 性能基准（16–432 原子）
```

- **单元测试**覆盖：`ibrav=0` 表头与完整文件、样例一致性、缺失/重复块、严格校验与行号、CRLF/注释、ASR 保 Hermiticity、非 Hermitian 输入警告、双向往返、NAC/BORN 导出、CLI 与错误码。
- **独立物理验证**（`validation/validate_physics.py`，与 JS 核心完全独立的 Python 解析路径）：在公度 q 点比较由 FC2 与 ifc2 得到的质量加权动力学矩阵与特征值。当前样例结果：`max |Φ_FC2 − Φ_ifc2| ≈ 4.7×10⁻¹² Ry/bohr²`，动力学矩阵最大差 `≈ 1.3×10⁻¹³`，特征值最大差 `≈ 7.9×10⁻¹⁴`，Γ 点声学模 `≈ 2.0×10⁻¹⁴`。
- **往返精度**：`FC2 → IFC2 → FC2` 最大差 `≈ 2×10⁻¹⁰ eV/Å²`（ifc2 文本输出精度）；`IFC2 → FC2 → IFC2` 最大差 `< 10⁻⁶ Ry/bohr²`（格式化精度）。
- **性能基准**（`npm run bench -- --full`，本机参考值）：256 原子正向 `≈ 0.3 s` / 反向 `≈ 0.2 s`；432 原子正向 `≈ 0.8 s` / 反向 `≈ 0.7 s`，峰值堆内存约 `240 MB`。实际耗时取决于硬件。

### 物理假设与限制

- 两种格式都是能量对位移的二阶导，**不包含质量**；质量只在构造动力学矩阵时引入。
- 短程格式转换本身对应 `lrigid=F` 的物理内容；NAC 元数据不会写入 FC2。
- 有限超胞 FC2 只在**与超胞网格公度**的 q 点给出严格 Hermitian 的动力学矩阵。
- 自动超胞尺寸采用最均匀分解；异向超胞请手动填写 `n1 n2 n3`。
- 自动排序只在 `basis-outer` / `cell-outer` 间选择；若两者 Hermiticity 误差都接近零或都偏大，会标记低置信度并警告。
- 浏览器端处理超大文件受内存限制；建议 > 100 MB 的 FC2 使用 CLI。

### 常见问题

**Q：与 phonopy 无 LO–TO 结果对比时要注意什么？**  
A：表头用 `F`，或 matdyn 侧统一关闭 NAC（`loto_disable`）。

**Q：Γ 点 LO–TO 需要什么？**  
A：表头用 `T` 并提供 ε∞ 与 `Z*`；若短程来自机器学习势，则属于「短程模型 + DFT 长程」的混合方案。

**Q：反向输出的 `BORN` 为什么 phonopy 报原子行数过多？**  
A：phonopy 只读取对称性独立原子。若原胞有对称性，请用 `phonopy -v` 查看独立原子并只保留对应行。

**Q：`ibrav=0` 的文件怎么给表头？**  
A：首行后保留 3 行显式晶格矢量，再写物种/原子行与 `T/F`；页面或解析器会自动识别。

**Q：浏览器转换卡住怎么办？**  
A：大文件在 Worker 中运行，可点击「取消」；若浏览器不支持 Worker（如某些 `file://` 环境），会自动回退到同步计算。

### 开发与贡献

欢迎提交 Issue / PR，详见 [`CONTRIBUTING.md`](CONTRIBUTING.md)、[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) 与 [`CHANGELOG.md`](CHANGELOG.md)。  
引用信息见 [`CITATION.cff`](CITATION.cff)。

### 相关链接

- Quantum ESPRESSO：<https://www.quantum-espresso.org/>
- phonopy：<https://phonopy.github.io/phonopy/>
- phonopy 输入文件格式（含 `BORN`）：<https://phonopy.github.io/phonopy/input-files.html>
- Quantum ESPRESSO `q2r.x` / `matdyn.x` 文档：<https://www.quantum-espresso.org/Doc/INPUT_Q2R.html>、<https://www.quantum-espresso.org/Doc/INPUT_MATDYN.html>

### 许可

MIT，见 [LICENSE](LICENSE)。

[↑ 返回顶部](#qe-phonopy-fc2-converter)

---

## English

Convert **phonopy / finite-displacement `FC2`** (`FORCE_CONSTANTS`, `FORCE_CONSTANTS_2ND` text format) and **Quantum ESPRESSO `ifc2`** real-space second-order force constants (`.fc` / `q2r` format) in either direction, in the browser or from the command line. Everything runs locally; no file is uploaded.

### Features

- **Both directions, one shared core**:
  - `FC2 → IFC2`: upload a phonopy FC2, paste the header (or upload a complete ifc2 to extract the header), generate a complete ifc2 file
  - `IFC2 → FC2`: upload a complete ifc2, expand it to phonopy `FORCE_CONSTANTS`
- **Online + offline**: use the GitHub Pages demo, or download the repository and open `index.html` locally
- **Bilingual UI**: Chinese / English toggle in the top-right corner; no external CDNs, fonts, or analytics
- **Format support**:
  - `ibrav ≠ 0` (no lattice rows required) and `ibrav = 0` (3 explicit lattice lines after line 1)
  - `lrigid = T/F`, `.TRUE./.FALSE.`, `.T./.F.`; `T` parses and preserves ε∞ and Born effective charges `Z*`
  - CRLF, blank lines, `#` / `!` comments
  - Strict integer/float validation; error messages include the original file line number and an error code
  - Duplicate blocks, missing blocks, duplicate R points, extra data, and truncated files are all reported explicitly
- **Unit conversion (CODATA 2018)**:
  - `eV/Å² → Ry/bohr²`: `(1/13.605693122994)/(1/0.529177210903)² ≈ 0.020581716639325204`
  - `Ry/bohr² → eV/Å²`: `48.58681214614109`
- **Supercell and ordering**:
  - Automatic factorization `N/nat → n1×n2×n3` (manual override for anisotropic cells)
  - Automatic `basis-outer` / `cell-outer` detection via Hermiticity, with both candidate errors shown and an explicit warning at low confidence
  - Reverse conversion defaults to phonopy's `basis-outer` ordering
- **ASR correction**:
  - `symmetric` (default): projects the Hermitian part via `P F P`, **preserving both Hermiticity and the acoustic sum rule exactly** for general multi-atom cells
  - `simple`: modifies only the on-site `R=0` block, equivalent to QE `asr='simple'`; warns if Hermiticity is degraded
- **NAC metadata**: reverse conversion can export a phonopy `BORN` file (ε∞ + `Z*`)
- **Large-file friendly**: Web Worker execution, cancel button, file-size warning, stale-result protection; a 432-atom system converts forward in ~0.8 s
- **CLI**: `cli.js` for scripting and JSON diagnostics
- **Reproducible verification**: 29 Node unit tests, 5 browser end-to-end tests, an independent Python physics validation script, and a performance benchmark

### Quick start

#### Online

Open <https://zxy-1104.github.io/qe-phonopy-fc2-converter/>:

- **FC2 → IFC2**: upload FC2 → paste ifc2 header (or upload a complete ifc2 to extract it) → choose options → Convert → Download
- **IFC2 → FC2**: upload a complete ifc2 → Convert → download `FORCE_CONSTANTS` (and `BORN` if `lrigid=T`)

A synthetic sample (2-atom primitive cell × 2×2×2 supercell) and downloadable sample files are bundled on the pages.

<img src="docs/screenshot-fc2-to-ifc2.png" width="760" alt="FC2 → IFC2 page screenshot" />
<img src="docs/screenshot-ifc2-to-fc2.png" width="760" alt="IFC2 → FC2 page screenshot" />

#### Local offline use

Open `index.html` directly (modern Chrome / Edge / Firefox / Safari). To run over HTTP (e.g., to test the Web Worker path):

```bash
npm run serve
# open http://127.0.0.1:4173/
```

### Command line

```bash
# FC2 -> IFC2 (header can be a header file or a complete ifc2 file)
node cli.js fc2-to-ifc2 FORCE_CONSTANTS header.txt -o espresso.ifc2 \
  --dims "4 4 4" --asr --asr-method symmetric --json

# IFC2 -> FC2 with phonopy BORN export
node cli.js ifc2-to-fc2 espresso.ifc2 -o FORCE_CONSTANTS --born BORN --json

# Inspect an ifc2 file
node cli.js info espresso.ifc2 --json
```

After `npm install -g .`, the `qe-fc2-convert` command is also available.

Options:

| Command       | Option                         | Description                                                 |
| ------------- | ------------------------------ | ----------------------------------------------------------- |
| General       | `-h, --help` / `-v, --version` | Help / version                                              |
| General       | `-o, --out <file>`             | Output path; `-` for stdout                                 |
| General       | `--json`                       | Print JSON diagnostics (`ok`, `info`, `warnings`) to stdout |
| `fc2-to-ifc2` | `--dims <n1 n2 n3>`            | Supercell dimensions (default: auto)                        |
| `fc2-to-ifc2` | `--convention <name>`          | `auto` (default) / `basis-outer` / `cell-outer`             |
| `fc2-to-ifc2` | `--asr` / `--no-asr`           | Enable / disable ASR correction (default: off)              |
| `fc2-to-ifc2` | `--asr-method <name>`          | `symmetric` (default) / `simple`                            |
| `fc2-to-ifc2` | `--unit-factor <number>`       | Override the default unit factor                            |
| `ifc2-to-fc2` | `--convention <name>`          | `basis-outer` (default, phonopy) / `cell-outer`             |
| `ifc2-to-fc2` | `--born <file>`                | Write a phonopy `BORN` file                                 |
| `ifc2-to-fc2` | `--no-nac`                     | Do not generate BORN metadata                               |

Exit code: `0` on success, `1` on failure (error code and line number go to stderr, or stdout with `--json`).

### Conversion logic

Forward — reduce supercell FC2 to primitive cells `(κ, R)`:

```text
Φ_{αβ}(κ, κ′; R) = Φ_sc((0κ), (Rκ′)) × (1/13.605693122994) / (1/0.529177210903)²
```

Reverse — expand the same mapping into the full `N×N` supercell:

```text
Φ_sc((0κ), (Rκ′)) = Φ_{αβ}(κ, κ′; R) × 13.605693122994 / (0.529177210903)²
```

- `Φ` contains no masses; masses enter only when building `D(q)` in phonopy / matdyn.
- Point-group-independent format mapping; supercell atom ordering is detected by Hermiticity or can be fixed manually.
- ε∞ and Born effective charges in the ifc2 header are for matdyn NAC only: passed through in the forward direction, not written into FC2 in the reverse direction (a `BORN` file can be exported separately).
- `symmetric` ASR projects the Hermitian part via `F' = P F P` (`P = I − 11ᵀ/N`), satisfying both `Σ Φ = 0` and `Φ_αβ(κ,κ′;R) = Φ_βα(κ′,κ;−R)`; `simple` modifies only the on-site `R=0` block, equivalent to QE `asr='simple'`.

See [`docs/FORMAT.md`](docs/FORMAT.md) and [`docs/PHYSICS.md`](docs/PHYSICS.md) for details.

### Files

| File                                      | Role                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `core.js`                                 | Shared core: parsing, validation, unit conversion, ASR, both conversions, BORN export |
| `converter.js`                            | `FC2 → IFC2` compatibility entry (`Fc2Ifc2`)                                          |
| `ifc2_to_fc2.js`                          | `IFC2 → FC2` compatibility entry (`Ifc2Fc2`)                                          |
| `cli.js`                                  | Command-line tool                                                                     |
| `index.html` / `app.js`                   | `FC2 → IFC2` page and UI                                                              |
| `ifc2_to_fc2.html` / `ifc2_to_fc2_app.js` | `IFC2 → FC2` page and UI                                                              |
| `i18n.js`                                 | Chinese / English UI strings                                                          |
| `worker.js`                               | Web Worker parsing / conversion                                                       |
| `styles.css`                              | Shared styles                                                                         |
| `samples/`                                | Reproducible synthetic samples (FC2, ifc2, headers)                                   |
| `tests/`                                  | Node unit tests and Playwright end-to-end tests                                       |
| `scripts/`                                | Sample generator and local static server                                              |
| `validation/validate_physics.py`          | Independent Python physics validation (dynamical matrix, eigenvalues, acoustic modes) |
| `bench/benchmark.js`                      | Performance benchmark                                                                 |

### Scope

| Item                                                       | Support                                                                                               |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| phonopy `FORCE_CONSTANTS` / `FORCE_CONSTANTS_2ND` text     | ✅                                                                                                    |
| phonopy HDF5 / XML or other binary/XML formats             | ❌ explicit error; text only                                                                          |
| QE ifc2 `ibrav = 0–14` and variants `-3,-5,-9,-12,-13,91`  | ✅                                                                                                    |
| `ibrav = 0` 3 explicit lattice rows                        | ✅                                                                                                    |
| `lrigid = T/F`, `.TRUE./.FALSE.`, `.T./.F.`                | ✅                                                                                                    |
| CRLF / blank lines / `#`, `!` comments                     | ✅                                                                                                    |
| Arbitrary supercell matrices / arbitrary atom permutations | ❌ only `basis-outer` and `cell-outer`                                                                |
| Anisotropic supercells (e.g., `2×2×4`)                     | ✅ specify `n1 n2 n3` manually                                                                        |
| Reverse `BORN` export                                      | ✅ writes all atoms in ifc2; phonopy expects symmetry-independent atoms only — reduce rows using `-v` |

### Error codes

Format: `[E_CODE] message (line N)`, where the line number refers to the original file (accurate even with blank/comment lines).

| Code                          | Meaning                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `E_INT` / `E_FLOAT`           | Malformed integer / float (e.g., `1abc`)                               |
| `E_FORMAT`                    | Wrong field count or line format                                       |
| `E_VALUE`                     | Out-of-range or inconsistent value (block index, mesh, N/nat mismatch) |
| `E_IBRAV`                     | Unsupported `ibrav`                                                    |
| `E_LRIGID`                    | Missing or unrecognized `T/F` line                                     |
| `E_TRUNCATED`                 | File ends inside the header / block / matrix                           |
| `E_DUP_BLOCK` / `E_DUP_R`     | Duplicate force-constant block / duplicate R point in a block          |
| `E_MISSING_BLOCK`             | Missing force-constant blocks (missing keys are listed)                |
| `E_EXTRA_DATA`                | Extra data after all blocks                                            |
| `E_NAC`                       | BORN export requested with `lrigid=F`                                  |
| `E_IO` / `E_CLI` / `E_WORKER` | File I/O, CLI argument, or Worker error                                |

### Tests and verification

```bash
npm install
npm test                     # 29 Node unit tests
npm run lint                 # ESLint
npm run format:check         # Prettier
npm run test:e2e             # 5 Playwright browser end-to-end tests
npm run validate:physics     # independent Python physics validation (needs numpy)
npm run bench -- --full      # performance benchmark (16–432 atoms)
```

- **Unit tests** cover `ibrav=0` headers and complete files, sample consistency, missing/duplicate blocks, strict validation and line numbers, CRLF/comments, Hermiticity-preserving ASR, non-Hermitian input warnings, bidirectional round trips, NAC/BORN export, CLI and error codes.
- **Independent physics validation** (`validation/validate_physics.py`, separate Python parser path): compares mass-weighted dynamical matrices and eigenvalues from FC2 and ifc2 at commensurate q-points. Current sample results: `max |Φ_FC2 − Φ_ifc2| ≈ 4.7×10⁻¹² Ry/bohr²`, max dynamical-matrix difference `≈ 1.3×10⁻¹³`, max eigenvalue difference `≈ 7.9×10⁻¹⁴`, Γ acoustic modes `≈ 2.0×10⁻¹⁴`.
- **Round-trip accuracy**: `FC2 → IFC2 → FC2` max difference `≈ 2×10⁻¹⁰ eV/Å²` (ifc2 text precision); `IFC2 → FC2 → IFC2` max difference `< 10⁻⁶ Ry/bohr²` (formatting precision).
- **Benchmark** (`npm run bench -- --full`, reference values on our machine): 256 atoms forward `≈ 0.3 s` / reverse `≈ 0.2 s`; 432 atoms forward `≈ 0.8 s` / reverse `≈ 0.7 s`, peak heap `≈ 240 MB`. Actual timing depends on hardware.

### Physical assumptions and limitations

- Both formats store second derivatives of energy with respect to displacements, **without masses**; masses enter only when building the dynamical matrix.
- The short-range format conversion corresponds to the `lrigid=F` physical content; NAC metadata is not written into FC2.
- A finite-supercell FC2 gives a strictly Hermitian dynamical matrix only at q-points commensurate with the supercell mesh.
- Automatic supercell factorization picks the most isotropic decomposition; specify `n1 n2 n3` manually for anisotropic cells.
- Automatic ordering only chooses between `basis-outer` and `cell-outer`; if both Hermiticity errors are near zero or both large, the result is marked low-confidence with a warning.
- Very large files in the browser are memory-limited; prefer the CLI for FC2 files above ~100 MB.

### FAQ

**How do I compare with phonopy results without LO–TO?**  
Use header `F`, or disable NAC consistently on the matdyn side (`loto_disable`).

**What is needed for Γ-point LO–TO?**  
A `T` header with ε∞ and `Z*`. If the short-range part comes from a machine-learned potential, this is a hybrid short-range model + DFT long-range scheme.

**Why does phonopy complain about too many atom rows in the exported `BORN`?**  
phonopy reads only symmetry-independent atoms. Use `phonopy -v` and keep only the corresponding rows if your primitive cell has symmetry.

**How do I provide a header for `ibrav=0`?**  
Keep the 3 explicit lattice-vector lines after line 1, followed by species/atom lines and `T/F`; the parser handles them automatically.

**The browser conversion seems stuck.**  
Large files run in a Worker and can be canceled. If Workers are unavailable (e.g., some `file://` setups), the page falls back to synchronous execution.

### Contributing

Issues and PRs are welcome. See [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), and [`CHANGELOG.md`](CHANGELOG.md). Citation metadata is in [`CITATION.cff`](CITATION.cff).

### Related links

- Quantum ESPRESSO: <https://www.quantum-espresso.org/>
- phonopy: <https://phonopy.github.io/phonopy/>
- phonopy input file formats (including `BORN`): <https://phonopy.github.io/phonopy/input-files.html>
- Quantum ESPRESSO `q2r.x` / `matdyn.x` docs: <https://www.quantum-espresso.org/Doc/INPUT_Q2R.html>, <https://www.quantum-espresso.org/Doc/INPUT_MATDYN.html>

### License

MIT — see [LICENSE](LICENSE).

[↑ Back to top](#qe-phonopy-fc2-converter)
