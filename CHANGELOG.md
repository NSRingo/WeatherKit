### 🛠️ Bug Fixes
  * 修复 WK2「未来一小时降水」遗漏小雪（`FLURRIES`）、可能有小雪（`POSSIBLE_FLURRIES`）、冰雹（`HAIL`）和可能有冰雹（`POSSIBLE_HAIL`）四种提示的问题。WK3 已支持这四种提示。
  * 修复 WK2 逐小时预报中降雪强度与降雪量互换的问题。
  * 修复 WK3 返回 JSON 时，彩云天气和和风天气误用 v2 数据源图标的问题。

### 🔣 Dependencies
  * `@nsringo/weatherkit` 从 `2.2.1` 更新至 `3.0.0`。
    * WK2 和 WK3 现均支持 12 种分钟降水提示，包括毛毛雨、雨、大雨、小雪、雪、大雪、雨夹雪和冰雹，以及毛毛雨、小雪、雨夹雪和冰雹对应的四种「可能」提示。
    * WK2 分段摘要新增对通用降水（`PRECIPITATION`）的识别。两版摘要均可区分无降水、雨、雪、雨夹雪、冰雹、通用降水和混合降水（`MIXED`）。
    * WK2 天气状况代码补齐冻雨、冰雹、雨夹雪、晴间阵雨、晴间飘雪、局地阵雨、零散阵雨、局地阵雪和零散阵雪等类型。

### 🔄 Other Changes

#### 未来一小时降水

WK2 和 WK3 恢复了提交 [`34192a4`](https://github.com/NSRingo/WeatherKit/commit/34192a408eedd0cb12138135e83c2a2b403a8dce) 之前 [`ForecastNextHour v1.6.4`](https://github.com/NSRingo/WeatherKit/blob/fa4bb4af033325db549c102242d404ed4134468a/src/class/ForecastNextHour.mjs#L255) 的启停判断逻辑，与主项目 `v3.1.0` 的规则一致。脚本按各段有无降水（`summary.clear`）的先后顺序匹配八种组合，再根据各段的起止时间生成提示。

| 有无降水 | 预报情景 | 各段提示（`forecastToken`） |
| --- | --- | --- |
| 无 | 全程无降水 | `CLEAR` |
| 有 | 持续降水 | `CONSTANT` |
| 无 → 有 | 降水即将开始 | `START` → `CONSTANT` |
| 有 → 无 | 降水即将停止 | `STOP` → `CLEAR` |
| 无 → 有 → 无 | 降水开始后又停止 | `START_STOP` → `STOP` → `CLEAR` |
| 有 → 无 → 有 | 降水停止后再次开始 | `STOP_START` → `START` → `CONSTANT` |
| 无 → 有 → 无 → 有 | 降水开始，短暂停歇后恢复 | `START_STOP` → `STOP_START` → `START` → `CONSTANT` |
| 有 → 无 → 有 → 无 | 降水暂停，恢复后再次停止 | `STOP_START` → `START_STOP` → `STOP` → `CLEAR` |

`START_STOP` 同时给出预计开始和停止时间，`STOP_START` 同时给出预计停止和再次开始的时间。

当前脚本只匹配上表中的八种组合。摘要超过四段时，脚本保留分钟预报和分段摘要，不生成启停提示。

#### 响应处理

  * WK2 和 WK3 共用 FlatBuffer 编解码与响应处理逻辑，仅写回有变化的数据。某项数据解析失败时，保留该项的 Apple 原始数据，其他数据仍可更新。
  * WK2 补齐新闻操作链接、地点副名称、预警区域和多语言文本。无法解析的旧版预警原样保留。
