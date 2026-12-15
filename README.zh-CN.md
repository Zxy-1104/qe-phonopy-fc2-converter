# FC2_to_ifc2

[English](README.md) | [简体中文](README.zh-CN.md)

**FC2 ⇄ IFC2 双向转换器**：把 **phonopy / 有限差分 FC2**（`FORCE_CONSTANTS`、`FORCE_CONSTANTS_2ND`）与 **Quantum ESPRESSO ifc2** 实空间二阶力常数（`.fc` / q2r 格式）互相转换的纯本地浏览器工具。

## 功能

- **两个方向，同一仓库**：
  - `FC2 → IFC2`：上传 phonopy FC2 + 粘贴 ifc2 表头，生成完整 ifc2 文件
  - `IFC2 → FC2`：上传完整 ifc2 文件，展开为 phonopy `FORCE_CONSTANTS`
- **FC2 输入**：仅支持文件上传（数据量大，不支持粘贴）
- **IFC2 输入**：完整 ifc2（表头 + `n1 n2 n3` + 全部力常数块）
- 单位换算（CODATA）：
  - `eV/Å² → Ry/bohr²`：`(1/13.60569)/(1/0.529177)² ≈ 0.0205817`
  - `Ry/bohr² → eV/Å²`：`13.60569/(0.529177)² ≈ 48.5868`
- 超胞自动分解：`N / nat → n1×n2×n3`（可手动指定）
- 用 **Hermiticity** 自动识别超胞原子排序（`basis-outer` / `cell-outer`）
- 正向可选 **ASR** 修正：只修改 on-site `R=0` 块（等价 QE `asr='simple'`），不破坏 Hermiticity
- 输出前显示 Hermiticity / ASR 自检；纯本地计算，不上传服务器

## 文件

| 文件 | 作用 |
|------|------|
| `index.html` | FC2 → IFC2 页面（含物理说明） |
| `ifc2_to_fc2.html` | IFC2 → FC2 页面 |
| `converter.js` | FC2 → IFC2 核心逻辑 |
| `app.js` | FC2 → IFC2 页面交互 |
| `ifc2_to_fc2.js` | IFC2 → FC2 核心逻辑 |
| `ifc2_to_fc2_app.js` | IFC2 → FC2 页面交互 |
| `styles.css` | 共用样式 |
| `test_header_ibrav.js` | 正向测试（表头解析、合成转换、ASR） |
| `test_ifc2_to_fc2.js` | 反向测试与双向往返测试 |
| `samples/` | 合成小体系 FC2 与表头示例 |

## 使用方法

两个页面顶部都有方向切换导航，可直接一键跳转。

### FC2 → IFC2

1. 用现代浏览器打开 `index.html`（双击或拖入浏览器均可）。
2. 上传 phonopy **FC2** 文本文件。
3. 粘贴 **ifc2 表头**（`n1 n2 n3` 网格行与力常数块之前的部分）。
4. 若自动识别的超胞尺寸不对，请手动填写（例如 `4 4 4`）。
5. 点击**执行转换**，然后**下载 ifc2 文件**。

页面提供「载入合成样例」（2 原子 × 2×2×2）便于快速试用。

### IFC2 → FC2

1. 打开 `ifc2_to_fc2.html`。
2. 上传**完整 ifc2 文件**（或点「载入合成示例 ifc2」）。
3. 选择输出 FC2 的原子排序（默认 `auto`，按 Hermiticity 判断；通常为 `basis-outer`）。
4. 点击**执行转换**，然后**下载 FORCE_CONSTANTS**。

## 转换逻辑（摘要）

正向——把超胞 FC2 按 \((\kappa,R)\) 约化到原胞：

\[
\Phi_{\alpha\beta}(\kappa,\kappa';R)
=
\Phi^{\rm sc}\big((0\kappa),(R\kappa')\big)
\times
\frac{(1/13.60569)}{(1/0.529177)^2}
\]

反向——同一映射展开为完整超胞 \(N\times N\) 矩阵：

\[
\Phi^{\rm sc}\big((0\kappa),(R\kappa')\big)
=
\Phi_{\alpha\beta}(\kappa,\kappa';R)
\times
\frac{13.60569}{(0.529177)^2}
\]

- `Φ` 不含质量；质量只在 phonopy / matdyn 构造 \(D(q)\) 时引入。
- ifc2 表头中的 ε∞、Born 有效电荷只用于 matdyn 的 NAC，**原样透传**（正向），不写进 FC2（反向）；短程格式转换本身对应 `lrigid=F` 的物理内容。
- 点群无关的格式映射；超胞原子排序由 Hermiticity 自动判别，也可手动指定。
- 正向 `enforceAsr` 只改每个 κ 的 `R=0` on-site 3×3 块：`Φ(κ,κ;0) -= Σ_{κ',R} Φ(κ,κ';R)`，使声学和规则严格成立。

## 验证

```bash
node test_header_ibrav.js
node test_ifc2_to_fc2.js
```

- 前向：TaN / GaN 样例表头（含 `ibrav≠0` 无晶格行、`F`/`T` 分支、ε∞ + Born 块）解析、合成转换、ASR 修正与 Hermiticity 保持；
- 反向：合成 ifc2 解析与转换、块数/行数检查；
- 双向往返：`FC2 → IFC2 → FC2` 最大差约 `1.6×10⁻¹⁰ eV/Å²`（ifc2 文本输出精度）；`IFC2 → FC2 → IFC2` 最大差约 `2×10⁻⁹ Ry/bohr²`（格式化精度）；
- 另用真实数据核验：GaN 256 原子、TaN 432 原子 ifc2 往返误差约 `5×10⁻¹² Ry/bohr²`；GaN MACE 256 原子 FC2 往返约 `2×10⁻¹⁰ eV/Å²`。

## 使用注意

- 与 phonopy **无 LO–TO** 结果对比时：表头用 `F`，或 matdyn 侧统一 `loto_disable`。
- Γ 点 **LO–TO** 需要表头 `T` + Z* + ε；若短程来自 MACE，则属于「MACE 短程 + DFT 长程」的混合方案。
- 正向超胞尺寸 auto 采用最均匀分解；若实际超胞各向异性（如 `2×2×4`），请手动填写 `n1 n2 n3`。
- 反向要求输入为完整 ifc2；表头 `T/F`、ε∞、Born 块需与 QE `q2r.x` 输出格式一致。
- 不支持 phonopy 的 `FORCE_CONSTANTS_2ND` HDF5 等二进制格式；仅支持文本格式。

## 许可

MIT，见 [LICENSE](LICENSE)。
