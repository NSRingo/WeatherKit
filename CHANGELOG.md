### 🆕 New Features
  * WeatherKit 接入[官网偏好面板](https://nsringo.github.io/preferences/)。启用脚本模块和 HTTPS 解密后，在同一设备上打开面板，选择显示版本号的 WeatherKit，即可调整天气数据源、空气质量算法、天气预警和 API 凭据。修改会自动保存，并与 BoxJs 共用。
  * 新增 Shadowrocket 脚本版，现与 Surge、Loon、Quantumult X、Stash 和 Egern 一同支持偏好面板。纯 Rewrite 订阅仍可独立使用，不提供面板。

### ‼️ Breaking Changes
  * 配置类型默认改为 `PersistentStore`，依次读取持久化设置、模块参数和脚本默认值。已选 `Argument` 的用户仍以模块参数为准，如需优先使用面板或 BoxJs 的设置，请在模块参数中切换为 `PersistentStore`。`database` 只使用脚本默认值。
  * Loon 开发版订阅从 `.plugin` 迁移到 [`.lpx`](https://gist.githubusercontent.com/VirgilClyne/862db28df04be7523476d10b61b128f2/raw/iRingo.WeatherKit.dev.lpx)。使用旧开发版订阅的用户请重新订阅，正式版地址不变。

### 🔄 Other Changes
  * 正式版偏好面板和 BoxJs 提供相同的 11 项设置，覆盖 6 个数据集。开发版面板保留 21 项设置和 10 个数据集，并新增 Egern 开发版模块。
  * 模块随版本加载对应的面板配置。更新脚本模块后，可在面板首页查看安装的版本。

### 🔣 Dependencies
  * 参数构建器从 `@iringo/arguments-builder` 1.8.5 迁移至 `@nsnanocat/arguments-builder` 1.8.7。
  * 将 `@nsnanocat/arguments-builder` 从 `1.8.7` 升级至 `2.0.1` 并锁定版本。新版构建器可直接生成偏好面板和 BoxJs 设置。
