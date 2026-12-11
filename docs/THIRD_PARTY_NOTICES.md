# Third-party notices / 第三方归属

[返回首页](../README.md) · [公开依赖许可证文本](THIRD_PARTY_LICENSES.txt)

Curia is an independently maintained derivative of [Antumi](https://github.com/flyhero/antumi) v0.22.3, source revision [`0e8f6737feb6c807ee729710136512e792ac267b`](https://github.com/flyhero/antumi/commit/0e8f6737feb6c807ee729710136512e792ac267b). The upstream and derivative source are distributed under [Apache-2.0](../LICENSE); see [the attribution notice](../NOTICE-Lite.txt) and [modified-file index](../MODIFICATIONS.md). Third-party files and assets retain their respective license and copyright notices.

Curia 保留上游及第三方的许可归属，独立维护，不代表 Antumi、DeepSeek、OpenAI 或 Microsoft 的官方产品。第三方名称和标志只用来标识所支持或适配的软件、模型和素材来源，不表示赞助、授权或官方背书。

## Directly attributed materials / 直接使用与适配的素材

| Material | Source and treatment | License / notice retained in this repository |
|---|---|---|
| Lobe Icons static SVG brand assets | [LobeHub, pinned revision](https://github.com/lobehub/lobe-icons/tree/34270bc208d7122778dc00b30bd460f97ea03216/packages/static-svg/icons). Model/vendor identification; third-party marks are not themselves covered by an MIT trademark grant. | [Model brand notice (MIT)](../packages/desktop/src/renderer/public/licenses/model-brands.txt) |
| Fluent Emoji agent avatars | [Microsoft, pinned source](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets). Alpha trimming/resizing, transparent canvas and WebP encoding. | [MIT license](../packages/desktop/src/renderer/src/assets/agent-avatars/LICENSE) · [Source and processing information](../packages/desktop/src/renderer/src/assets/agent-avatars/SOURCES.md) |
| Fluent System Icons team avatars | [Microsoft, pinned source](https://github.com/microsoft/fluentui-system-icons/tree/e4d15eae757a9b04c9b22186c0b1806f7a7134cc). Ten collaboration motifs, ten colour treatments; geometry preserved. | [MIT license](../packages/desktop/src/renderer/src/assets/team-avatars/LICENSE) · [Sources and transformations](../packages/desktop/src/renderer/src/assets/team-avatars/SOURCES.md) |
| dsh-wsl-folder | [LyuYuxin/dsh-wsl-folder](https://github.com/LyuYuxin/dsh-wsl-folder), 1.1.1. Directory-picker layout, navigation semantics and glyphs adapted for Curia. | [MIT notice](../packages/desktop/src/renderer/src/local-adapters/dsh-wsl-folder.LICENSE.txt) |
| dsh-dev-runner | [dsh-dev-runner, v0.3.2 package](https://www.npmjs.com/package/dsh-dev-runner/v/0.3.2), [source](https://github.com/1020252969/dsh-dev-runner). Adapted locally hosted client integration. | [MIT notice](../packages/desktop/src/renderer/src/local-adapters/dsh-dev-runner.LICENSE.txt) · [Bundled host license](../packages/desktop/build/local-adapters/dsh-dev-runner/LICENSE) |
| DeepSeek deliverables notice | [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Retained DeepSeek attribution for the adapted integration. | [MIT notice](../packages/desktop/src/renderer/src/local-adapters/dsh-deliverables.LICENSE.txt) |
| Material Icon Theme | [Material Extensions](https://github.com/material-extensions/vscode-material-icon-theme). | [MIT notice](../packages/desktop/src/renderer/public/licenses/material-icon-theme.txt) |
| Solar Icons | [480 Design / Solar Icons](https://solar-icons.dev/icons). Linear icon geometry adapted into React components using inherited colour and size. | [CC BY 4.0 attribution](../packages/desktop/src/renderer/public/licenses/solar-icons.txt) |
| SheetJS SSF | [SheetJS/ssf](https://github.com/SheetJS/ssf), 0.11.2. Spreadsheet formatting. | [Apache-2.0 license](../packages/desktop/src/renderer/public/licenses/spreadsheet-formatter.txt) |

## Packaged runtime and other dependencies / 运行时依赖

- [Electron](https://github.com/electron/electron) and its Chromium components provide the desktop runtime. The installed distribution carries Electron's `LICENSE.electron.txt` and Chromium's `LICENSES.chromium.html`.
- [node-pty](https://github.com/microsoft/node-pty) is a separately packaged native backend dependency; its license accompanies that dependency.
- [Playwright](https://github.com/microsoft/playwright) package notices, [PDF.js](https://github.com/mozilla/pdf.js) and its font/CMap notices, and the Geist Mono font license accompany the relevant package files.
- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) is independently installed by the user. The verified CLI version's [MIT license](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/LICENSE) belongs to that product, while Curia's runtime adapter is part of this derivative.

The additional [third-party license archive](THIRD_PARTY_LICENSES.txt) records public package names, versions and license or attribution texts from the locked dependency installation used to prepare this source build. It includes development dependencies and platform-specific modules beyond the runtime bundle; this is not an exact list of binary contents. Where a package did not ship a separate license file, the archive identifies recovered public source/README notices or states the gap and points to its package source. The package's metadata is not a replacement for its copyright or license terms.

The current archive records 933 installed packages, 915 with a separate license text or a complete public README license section, and 18 with only a short notice or no separately recovered versioned text. Review of the actual backend bundler input, the locked dependency paths and ExcelJS's browser-package source map found no observed Windows runtime use of those 18 entries (they belong to installer/build/test tooling, unused dependencies or Node-only ExcelJS branches). This is a scope-limited dependency audit, not a claim that the archive is an exact runtime module manifest or a formal legal clearance.

Public assets and package dependencies are listed without any maintainer account, project or runtime data. The independent upstream author and named third-party licensors retain their rights.

安装版中可查找 `resources/LICENSE-Curia.txt`、`resources/NOTICE-Lite.txt`、`resources/licenses/` 及对应依赖的原始许可文件。分发修改版时不得丢弃这些归属声明；详细修改路径见 [MODIFICATIONS.md](../MODIFICATIONS.md)。
