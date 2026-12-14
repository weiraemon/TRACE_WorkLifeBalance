# Android 本地版：构建、预览与验收

Android 使用 Capacitor 7 承载现有 React 界面。共享 `WorkspaceService`、`Workspace`、领域契约、Markdown 与 Notes 实现直接编译到本机运行时，不启动 Windows 服务，不复制业务规则，日常本地工作不依赖网络。

Android 图形与 `apps/web/public/chaos.svg` 的 C 形路径、29 单位笔画及金色圆点一致。Android 8 及以上使用 `mipmap-anydpi-v26/chaos_launcher.xml` 自适应图标，暖绿底色与透明 `drawable/chaos_mark.xml` 分离，旧系统通过 `mipmap-anydpi/chaos_launcher.xml` 引用 `drawable/chaos_icon.xml`。启动页使用整屏暖绿和透明标志，系统栏同色，并在 WebView 首帧可绘制后移交页面。HTML 启动占位也使用同色背景和网页 logo。修改品牌图形时需同步网页 SVG 与这两个原生矢量资源。测试截图、复制的网页资产、构建目录、工具链和签名凭据继续留在忽略目录；正常源码图片不作全局忽略。

## 手机界面

底部五个入口为「编辑、已做、待做、空间、回顾」，默认打开「待做」。手机界面、字体、输入与返回行为见[界面设计原则](../architecture/frontend.md)，具体操作见[使用指南](../product/usage.md)。

- 草稿按目录和对象保存在本机，恢复时仍校验起始版本。保存成功或明确清空后移除，草稿不参与统计或设备交换。
- 日常操作使用会话索引和受影响文件的 SHA-256 校验。首次连接、前台恢复及手动刷新会核对目录。恢复授权、目录归属与未完成批次后，允许在「编辑」输入实际草稿。文件核对前不开放保存、计划修改和时间选择。启动时只读预览最多 12 个同目录、当天未完成的安排标题，预览不参与业务命令。
- 已转换的目录并行枚举 UUID 子目录。原生端仍核验完整字节的 SHA-256，首次显示只传 Markdown 文件头，版本相同的文件不再传文本。应用私有 WebView Cache Storage 只保留最近一份可丢弃的结构解析缓存，按目录、模型版本、完整性校验、标准路径和原文件 SHA-256 复用，不含批注正文、实际记录或回顾。缓存损坏、缺失或不可用时仍可单靠原文件启动。旧目录转换和设备交换读取完整原文。
- 手机点开详情或指定节点笔记才请求正文，收起后卸载正文。多节点的业务线不再一次读取每个节点。读取和交换保留进度与取消能力。
- 设备间支持用户发起的 Wi-Fi 配对和离线 JSON 交换，见[交换协议](../architecture/exchange.md)。消息接入、AI 和附件等限制见[Android 能力边界](android-feature-coverage.md)。

## 文件能力与限制

- 通过系统 `ACTION_OPEN_DOCUMENT_TREE` 选择目录并记住持久授权，不要求全盘权限。
- 首版只接受内部存储的 `com.android.externalstorage.documents` 本地提供方。SD 卡和云盘提供方明确拒绝，不能把 URI 转换成磁盘绝对路径。
- 启动时在原生串行队列恢复目录，同时加载 WebView。先检查持久读写授权、运行锁、设备标记与发布日志。首次连接、接管和恢复中断批次前验证创建、严格读取、fsync、无覆盖重命名及删除能力。已有本机标记且无需恢复时，把这些临时文件操作推迟到本次会话第一次写入或手动备份前。文件原文 SHA-256 作为 revision，非法 UTF-8、重复 ID 与外部修改均明确诊断。
- 同一目录使用进程文件锁与设备归属标记。所有文件请求在单线程执行器中串行；快照与共享业务读写还经过 Workspace 串行边界。
- 多文件修改先发布 `.atlas/pending.json`。版本 2 日志一次记录整批原文与新文的暂存路径，独立文件最多四路并行发布，逐文件继续校验内容版本，整批结束前阻止其他业务读取。旧版数组日志与 `.atlas/android-swap.json` 仅在恢复既有未完成发布时沿用。中断后重新连接恢复，发现第三种内容则停止，不覆盖。未完成批次期间拒绝其他写入。
- 日志的 `.preparing` 文件尚未授权业务写入，重连时清理；已发布日志与原文暂存保留到操作完成。这些只用于未完成操作恢复，不是自动备份或操作历史。
- 备份仍由用户手动创建，最多三份；只包含受管 Markdown。恢复按稳定 UUID 定位当前文件并校验预期版本。
- “导出完整目录”通过系统文件选择器写 ZIP，包含普通工作文件和附件，排除运行锁、发布日志、内部配置、`.git`、`.obsidian`、node_modules。导出前必须不存在未完成批次；它不承担增量同步或覆盖导入。
- 资源打开沿用授权边界与文档类型限制。其他设备上的绝对路径不能在 Android 打开；手机也需要安装能打开相应文件的应用。
- 配置只存本机 SharedPreferences；系统自动备份关闭。Capacitor 调用日志关闭，避免将工作正文记录到平台日志。开发 APK 的调试桥仅用于本机验收；正式发布需另行签名。

SAF 没有被当作 NTFS 原子替换。这里验证的是指定本地提供方上的可恢复发布；不能将模拟器测试视为任意厂商设备、任意存储提供方或真实断电的证明。

## 电脑上的快速界面预览

预览版使用手机界面和 Windows 文件适配。示例目录与正式版隔离，安装包、便携版和工具缓存留在本机。预览可以验证布局与交互，软键盘、系统返回、目录授权和文件恢复需用 APK 验证。

```powershell
npm run package:android:preview
npm run test:android:preview
```

开发时也可以不打包：

```powershell
npm ci
npm run preview:android
```

打开 http://127.0.0.1:4320/?ui=android。预览使用 `.test-vault/android-preview` 合成目录与单独配置，不连接用户的真实目录；Ctrl+C 退出。该入口使用真实共享业务服务，可验证页面交互，但不代替 Android 文件能力测试。

默认 `/` 继续打开 Windows 原界面；`?ui=android` 只选择手机页面组合，不改变后端业务规则。已有 React 表单、控件和查询直接复用，不通过工具自动生成另一套原生业务页面。

## 构建与 Android Studio

需要 Node >=22.12、JDK 21、Android SDK 35、平台工具与 Android Studio 模拟器。设置 `JAVA_HOME` 与 `ANDROID_HOME` 后：

```powershell
npm run package:android
npm run android:open
```

构建脚本也识别本机 `.android-tools/jdk`、`.android-tools/sdk` 和 `.android-tools/gradle`。这些工具、Gradle 缓存、本地 SDK 路径和开发签名全部被 Git 忽略。使用 Android Studio 的 Device Manager 启动 Android 35 模拟器后，可直接运行 App 并查看 Logcat、布局和 WebView。

开发产物为 `releases/CHAOS-Android-<版本>-debug.apk`，仅含应用代码和界面，不含工作目录。Gradle 默认只构建 `:app` 自身与其测试包，不构建 Capacitor 依赖内部的测试 App。

### 签名发行 APK

`npm run package:android:release` 构建 `releases/CHAOS-Android-<版本>.apk` 与 SHA-256 文件。脚本要求本机存在 `.android-tools/release-signing.properties`，字段为 `storeFile`、`storePassword`、`keyAlias`、`keyPassword`，路径相对 Android Gradle 根目录解析。配置与密钥容器都由 Git 忽略，构建时检查 APK 路径、应用版本、关闭调试标志与签名完整性。

覆盖升级需使用相同的安装证书并递增 `versionCode`，`versionName` 读取根目录 `package.json`。发行构建关闭应用调试、WebView 远程调试和调试故障注入。GitHub Actions 根据版本标签验收并发布 Windows ZIP，再将本机签名的 Android APK 和校验文件附加到同一 Release。

## 可重复的自动验收

```powershell
npm run check
npm run package:android
npm run test:android
```

`test:android` 默认只连接已启动的 `emulator-*` 设备；实体手机需显式指定 `ANDROID_SERIAL`。业务写入只允许使用 `Documents/CHAOS-Android-Test`，拒绝在已连接的个人目录运行写入测试；JSON 传输验收另创建带唯一标识的合成 Downloads 文件，并只删除本次创建的精确文件名。

闭环由现成工具组成：adb 安装／启动 APK；Playwright 通过调试 WebView 操作真实页面；系统 UI Automator 完成 SAF 授权；AndroidJUnitRunner 验证真实文件提供方。CDP 使用 `noDefaults`，避免向 WebView 发送其不支持的浏览器下载配置。

验收包含目录授权、项目／业务线／节点／待办创建、切线、Notes、关闭网络后的实际与完成联合保存、回顾、手动备份、强制终止后离线重启，以及真实 SAF 的 15 处发布中断恢复、第三种内容冲突、路径越界、严格 UTF-8 与目录独占。JSON 用系统选择器读取／保存并回传 Windows；Wi-Fi 使用模拟器网关验证原生 HTTP 密文双向收发和电脑确认。原生测试只在明确的合成目录内运行，故障注入样本验收后按固定、已解析的测试路径清理。

截图、原生测试输出与 JSON 结果写入 `test-results/android/`。浏览器手机回归见 `tests/e2e/mobile-ui.spec.ts`；共享业务适配回归见 `tests/android-runtime.test.ts`。没有执行的真机、磁盘满、实际断电和其他提供方测试必须在交付中区分说明。

用已有授权的目录测量离线冷启动。`report.json` 中的 `timings.coldLaunch` 从设备执行启动命令前计时，`draftMs` 记录可点「编辑」写草稿的首屏，目标 2 秒内；`indexMs` 记录完成文件核验、开放时间选择及保存的时刻。两项都包含进程与 WebView 启动，排除测试驱动连接时间。首次选择目录和中断恢复应单独验证。

修改 UI 后运行 `npm run android:sync` 复制网页资产；纯界面迭代也可先在预览入口闭环，再打 APK 进行键盘、系统栏、返回键和权限验证。

## 历史验收

[2026 年 11 月的构建、性能与恢复测试记录](https://github.com/weiraemon/TRACE_WorkLifeBalance/blob/4da703bb8e2e673f476111f63dc7bc3431b5ed6f/docs/development/android-local.md#2026-11-03-本机验证记录)按当时版本保留。新版本须单独列出本次验证范围。
