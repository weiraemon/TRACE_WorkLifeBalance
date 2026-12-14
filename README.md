<div align="center">

<img src="apps/web/public/chaos.svg" width="80" height="80" alt="CHAOS" />

# CHAOS

**从混乱中，明确下一步。**

[下载 Windows 版](https://github.com/weiraemon/TRACE_WorkLifeBalance/releases/latest/download/CHAOS-Windows-x64.zip) · [下载 Android 版](https://github.com/weiraemon/TRACE_WorkLifeBalance/releases/download/v1.1.0/CHAOS-Android-1.1.0.apk) · [快速开始](#快速开始) · [使用指南](docs/product/usage.md)

</div>

## 为什么做 CHAOS

在AI工具给人们带来的效率幻觉和以及社会对人价值和精力无底线攫取的双重因素作用下，我们似乎不得不适应并行工作，作为高校研究生，往往要一手抓科研，一手抓项目，忍受无尽的会议、报告、PPT，联系老师，师兄，外单位，师弟（是的，我猜你从我的联系名单就能看出我大概率是工科生）。

作为一个INFJ，实际工作中感受到了很多混乱和痛苦：
- 每天被切地非常碎片化，似乎谁都有权力打断你的日程安排
- 并行工作会非常影响自身能力的提高，影响自己进入心流状态
- 不得不花时间去同步外界的日程，会议和DDL太多了
- 很多思考类工作是无法量化的，但是这实际上才是真正自己提升的部分
- 完全按照时间表走会让我觉得非常难受和被限制创造力，我希望我能尽量在有灵感的时候做我想做的事

因此，我在长期使用市面上常见的TODO软件后，他们往往只起到了一个待办集合的作用，认为现在缺少的其实很必要的功能包括：

### 业务线
大部分的事情都是有一条主线脉络持续推进的，明确业务线，并且围绕业务线展开TODO可以有效组织有关事件和思路，图形化直接体现项目/课题进展，并且便于思考未来进行方向

### 节点与待办
传统TODO软件往往无法体现事情的权重，写报告和要开会记录一个TODO很简单，但是实际工作并非如此。

写报告 = 做好关键仿真 + 联系A要都对方那一部分数据 + 联系老师确认某部分需求指标 + 写成文

开会 = 上次会留下的待办每一个check + 开会过程中纪要 + 开会后规划后每个TODO的进展

因此需要区分开DDL本身以及实际要干的具体的事

### 联系人
非常多的待办是需要我们去联系他人，提醒他人，提供别人材料或者找人要材料实现的，事实上因为每个人消息不同步，等待他们微信会非常浪费时间，如果有客观工具维护就可以

### 思考是一项重要的工作
思考应该成为一项待办，即使只是和AI讨论了半天或者自己纸面上写写画画，那也应该明确记录出这一项

### 做了什么 和 要做什么 应该区分记录
因为很多时候一些IDEA是做着做着做出来的，而不是实现规划然后实现的，因此应该鼓励用户记录我在某一个时间段做了什么，明确体现反馈，因此要特别区分做了什么和要做什么，要做什么可以事后添加。

可以通过联系模式，将实际工作内容和待办关联起来，这样一项工作可以关联多项待办

### 并行工作

业务线存在才能让并行工作流变得清晰可区分，同步进行多项并行工作切换时，需要有工具能维护各自业务线的推进状态和历史状态

通过关联模式可以实现一个时间段记录多项工作内容，便于AI工具的并行工作现状

### 结合各类工具

结合本地obsidian记录、GitHub记录、各个agent使用等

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
