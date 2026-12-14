<div align="center">

<img src="apps/web/public/chaos.svg" width="80" height="80" alt="CHAOS" />

# CHAOS

**从混乱中，明确下一步。**

[下载 Windows 版](https://github.com/weiraemon/TRACE_WorkLifeBalance/releases/latest/download/CHAOS-Windows-x64.zip) · [下载 Android 版](https://github.com/weiraemon/TRACE_WorkLifeBalance/releases/download/v1.1.0/CHAOS-Android-1.1.0.apk) · [快速开始](#快速开始) · [使用指南](docs/product/usage.md)

</div>

读研时，我常常一边做实验，一边赶项目、等材料、准备汇报。清单上写着「周五交报告」，可今天最该做的也许是找人确认指标。花了一下午推翻一个假设，清单上却一个勾都没有。

我做了 CHAOS，想让自己在几件事之间来回切换时，依然能回答两个问题。**接下来做什么？今天实际推进了什么？**

## 快速开始

1. **Windows**　完整解压 ZIP，双击 `CHAOS.exe`。
2. **Android**　安装 APK，打开 CHAOS。
3. **源码运行**　安装 Node.js 22.12 或更高版本，在 Windows 双击 `start-chaos.cmd`。
4. **首次使用**　选择本地文件夹作为工作目录，在「工作空间」新建项目和业务线。

## 从一次汇报开始

- **安排下一步。** 在「阶段报告」业务线上，给周五的汇报设一个节点。把「周二收集数据」「周三核对指标」拆成 TODO，暂时没定日期的想法放进待办池。
- **看今天要做什么。** 当天的安排会出现在「今日」。如果一项任务在等小王提供数据，联络清单里也会出现小王。
- **记下实际投入。** 选中一段时间，写下做了什么，保存后再长按已做记录关联事项。一段工作可以推进多项待办，时间只统计一次。确实做完时再勾选「本次完成」。
- **留下结论。** 点击工作空间中的节点或条目写批注，内容汇入业务线 Notes。周末打开「回顾」，查看投入、完成情况和每天的记录。

## 界面预览

### Android

底部有「编辑、已做、待做、空间、回顾」五个入口。点日期可改期，长按工作空间里的条目可编辑属性。

<p align="center">
  <img src="docs/media/android-today.png" width="31%" alt="待做页按时刻展示节点，按人归并联络事项" />
  <img src="docs/media/android-line.png" width="31%" alt="空间中的业务线、节点和待办池" />
  <img src="docs/media/android-node.png" width="31%" alt="新增节点时先写标题，再选归属和截止日期" />
</p>

### Windows 与网页

「今日」并排显示联络、计划与录入区。「工作空间」横向展开业务线，适合同时查看多个节点。

![工作空间中的阶段报告、仿真与验证两条业务线](docs/media/workspace.png)

[查看今日](docs/media/today.png) · [查看回顾](docs/media/review.png) · [静蓝主题](docs/media/android-blue.png) · [界面设计原则](docs/architecture/frontend.md)

## 数据与扩展

- 工作内容保存在本地 Markdown 文件夹，离线可用，Obsidian 可选。手动备份最多保留三份，普通附件请另行备份。[数据与安全](docs/architecture/data-and-safety.md)
- 电脑与手机可通过 Wi-Fi 直连或 JSON 文件手动交换新增和修改的记录。[设备间交换](docs/architecture/exchange.md)
- Windows 可选接入 QQ、微信和 AI，把消息整理成待确认的计划。[配置图解](docs/product/message-setup.md) · [功能边界](docs/product/qq-message-intake.md)

[开发与验证](docs/development/guide.md) · [Android 构建](docs/development/android-local.md) · [标准业务 API](docs/architecture/business-api.md) · [产品与架构原则](AGENTS.md) · [MIT License](LICENSE)
