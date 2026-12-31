# WeatherKit 参数构建与迁移指南

使用 Node.js 26 和 `npm ci` 安装锁定的 [`@nsnanocat/arguments-builder` 2.0.1](https://github.com/NSNanoCat/engineering-solutions/tree/2157957/packages/arguments-builder)。生成 Egern 时需提供 Puppeteer 可用的 Chrome。

在 `arguments-builder.full.config.ts` 维护共享字段。该文件只导出参数定义。正式版、开发版和 Rewrite 分别从中选择需要的字段，在各自的配置文件中声明有序的 `args` 和输出目标。同一键的文案、候选值或控件有差异时，可在数组中分别声明，用 `exclude` 互斥，确保每个输出只保留一项。

## 构建与发布

| 命令 | 参数配置 | 输出 |
| --- | --- | --- |
| `npm run build:release-args` | `release` | 正式版模块、面板和 BoxJs 设置 |
| `npm run build:dev-args` | `dev` | 开发版模块、面板和类型声明 |
| `npm run build:args:rewrite` | `rewrite` | 五种纯 Rewrite 模块 |
| `npm run dts` | `dev` | 仅更新 `src/types.d.ts` |

两个渠道分别生成 `dist/iRingo.WeatherKit.PreferencePanes.json`。正式版随 GitHub Release 发布，包含 11 项设置和 6 个数据集。正式版的 `dist/boxjs.settings.json` 与面板文件逐字节一致。开发版随 Gist 发布，包含 21 项设置和 10 个数据集。`Storage` 只在模块参数中提供。

切换渠道时先清空 `dist`，避免同名面板被另一渠道覆盖。正式版执行 `npm run clean && npm run build:args && npm run build`，开发版执行 `npm run dev`。两条命令都会先生成对应的面板，再由各自的 Rollup 配置构建响应脚本。

仅生成面板时执行 `npx --no-install arguments-builder preferences -c arguments-builder.dev.config.ts`。将文件名中的 `dev` 换为 `release` 即可生成正式面板。此命令只写入 `output.preferencePanes` 指定的文件。

## 构建变更记录

### [Unreleased]

- 将 `@nsnanocat/arguments-builder` 从 WeatherKit `v4.1.1` 使用的 `1.8.7` 直接升级到 `2.0.1`，并锁定该版本。
- 各渠道通过 `output.preferencePanes` 直接生成面板设置数组。正式版同时通过 `output.boxjs` 生成 BoxJs 设置，移除构建后的文件复制。
- Egern 由 `transformEgern.path` 指定输出。Rewrite 仅声明模块产物。

[Unreleased]: https://github.com/NSRingo/WeatherKit/compare/v4.1.1...dev
