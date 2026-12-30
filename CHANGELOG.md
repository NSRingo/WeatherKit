### 🆕 New Features
  * 新增 WeatherKit v3 天气接口支持：当前天气、逐日与逐小时预报、下一小时降水、气象预警和空气质量均可替换或补齐，行为与 v2 对齐。
  * Surge、Loon、Quantumult X、Stash 与 Egern 正式版模块新增 `api.v3.weather` 响应规则，与 v2 拆分匹配。
  * 兼容 v3 接口返回 JSON 时的数据替换，不修改请求 Accept。
  * 各平台模块的 QUIC 拦截规则排除 Apple Relay（`mask-api.icloud.com`）；Quantumult X 不支持复合规则语法，维持原样。

### 🛠️ Bug Fixes
  * 修复下一小时持续降水可能不显示的问题。WK2 与 WK3 均省略末段结束时间，保留实际停雨时间。
  * 修复彩云云量分数未换算为百分比即取整的问题。 @hhh2210
  * 修复和风天气 CO 浓度的重复换算问题：仅在明确标注 mg/m3 时换算为 µg/m3。 @hhhoratioxu
  * 修复空气质量指数在边界值附近可能被错误分类的问题。 @hhhoratioxu
  * 修复 Quantumult X 响应状态处理异常。
  * 修复 iOS 27.3 上当前天气、逐日与逐小时预报无法替换的问题。
  * 修复彩云与和风数据源在 v3 接口下天气替换失败的问题，并完善彩云风向兼容。
  * 改进 v3 异常天气产品的处理：单个产品读取失败时保留 Apple 原始数据，不影响其他产品。
  * 补齐仓库托管数据源的 v3 图标资源与 WAQI v3 图标分支。
  * 修复 v3 请求中经纬度类型错误导致和风天气的实况、逐日预报、逐小时预报和下一小时降水无法替换的问题（[#117](https://github.com/NSRingo/WeatherKit/pull/117) @s3qazx）。
  * 修复 Shadowrocket Rewrite 订阅模块未转发 v3 天气请求的问题（[#119](https://github.com/NSRingo/WeatherKit/pull/119) @wiiiind），并补齐 `v1/airQualityScale` 转发规则。

### 🔣 Dependencies
  * `@nsringo/weatherkit` 从 `2.2.0` 更新至 `2.2.1`。
  * 更新 `@nsnanocat/flatbuffer-root` 至 `1.1.0`。
  * 更新 `@nsnanocat/util` 至 `2.7.5`。

### ‼️ Breaking Changes
  * none

### 🔄 Other Changes
  * `Storage` 选项仅可通过 `$argument` 设置（BoxJs 不再显示），默认值为 `Argument`：配置优先级 database -> PersistentStore (BoxJs) -> $argument；不支持 $argument 的平台不受此选项影响。
  * 移除天气地图拦截规则。
