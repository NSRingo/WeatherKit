#  iRingo: 🌤 WeatherKit

使用说明及安装链接见 [WeatherKit 指南](https://nsringo.github.io/guide/Weather/weather-kit)。

## 官网偏好面板

启用支持面板的脚本模块后，在同一设备上打开 [偏好面板](https://nsringo.github.io/preferences/)，选择显示版本号的 WeatherKit。设置自动保存在当前代理工具中，与 BoxJs 共用。模块已声明官网的 HTTPS 解密域名，请确保代理工具的 HTTPS 解密已启用。

- 新版默认使用 `PersistentStore`，依次读取持久化设置、模块参数和脚本默认值。
- 旧安装如已选择 `Argument`，模块参数仍优先。要使用面板设置，请在模块参数中改选 `PersistentStore`。`database` 只使用脚本默认值。
- v4.1.0 和纯 Rewrite 订阅不提供面板。开发版 Loon 用户请将原 `.plugin` 订阅更换为 [iRingo.WeatherKit.dev.lpx](https://gist.githubusercontent.com/VirgilClyne/862db28df04be7523476d10b61b128f2/raw/iRingo.WeatherKit.dev.lpx)。

协议包使用 `@nsringo/weatherkit` 3.0.0。
