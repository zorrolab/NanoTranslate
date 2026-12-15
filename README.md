# NanoTranslate

**简体中文** · [English](README.en.md)

在 Mac 上用 Chrome 内置的 **Translator** 和 **Gemini Nano** 翻译文字。你可以在双栏页面对照原文和译文，也可以把本机接口接入沉浸式翻译。两个入口共用相同的模型选择规则。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop-dark.png">
  <img src="docs/images/desktop-light.png" alt="NanoTranslate 双栏翻译页，包含自动路由、手动选模、语言切换与最近翻译" width="100%">
</picture>

[快速开始](#快速开始) · [接入沉浸式翻译](#接入沉浸式翻译) · [模型选择](#模型选择) · [本机 API](#本机-api) · [常见问题](#常见问题)

## 快速开始

需要 macOS、桌面版 Google Chrome 和 Python 3。Python 只用标准库。运行翻译无需 Node.js、云端 API 密钥或额外的 Python 包。界面为简体中文。

**下载运行** · [下载源码 ZIP](https://github.com/zorrolab/NanoTranslate/archive/refs/heads/main.zip)，解压到可写目录，双击 `NanoTranslate.command`。请保留同目录的网页和脚本文件。

**终端运行** · 如果双击无法启动，可以在解压目录执行最后一行。也可从头克隆运行。

```sh
git clone https://github.com/zorrolab/NanoTranslate.git
cd NanoTranslate
python3 NanoTranslate.command
```

1. 保持终端和自动打开的 Chrome 标签页运行。**本机在线**表示网页连上了本机服务。
2. 打开「模型与语言包」，选择英语 → 简体中文，按需点击「准备此方向」。如要使用 Gemini Nano 或语言识别，可在同一窗口检查并准备。首次下载需要联网，模型和语言包由 Chrome 管理。
3. 选择「自动路由」，点击「试用示例」，按 **⌘ Enter**。译文下方会显示实际使用的服务和耗时。
4. 在终端按 **Control + C** 停止服务。下次启动请使用新打开的页面。

点击语言名可按中文、英文或简码搜索。**Aa** 调整字号，右上角的展开按钮进入专注模式，**Esc** 返回。更多操作见[使用说明](使用说明.md)。

> Chrome 的 [Translator API](https://developer.chrome.com/docs/ai/translator-api) 和 [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) 有各自的可用条件。可以单独使用一个已就绪的服务。模型就绪后翻译在本机完成，仓库不包含模型权重或语言包。

## 接入沉浸式翻译

1. 在 NanoTranslate 页首点「沉浸式翻译」，选择 **跟随控制页（原地址）**，点击「复制地址」。终端里打开控制页的地址仅供浏览器使用。
2. 在沉浸式翻译设置中打开开发者模式的 Beta 特性，进入「翻译服务」→「自定义接口翻译」，粘贴地址并保存。菜单位置可参考[官方配置说明](https://immersivetranslate.com/zh-Hans/docs/services/custom/)。
3. 建议从每批 1 段、并发 1、超时 60 秒开始。翻译一段未缓存的网页文字，在 NanoTranslate 的「最近翻译」核对语言方向、模型和耗时。

推荐使用原地址，之后在首页切换服务即可。若要直接在插件内切换，可分别复制固定地址。下拉菜单只选择要复制的地址，不会改变首页模式。

| 地址类型 | 相对于原地址的后缀 | 行为 |
| --- | --- | --- |
| 跟随控制页 | 无 | 默认使用首页设置，允许请求指定服务 |
| 始终自动路由 | `/auto` | 忽略首页和请求的选模设置，逐段自动选择 |
| 仅 Chrome Translator | `/native` 或 `/translator` | 固定使用翻译语言包 |
| 仅 Gemini Nano | `/nano` | 固定使用本机生成模型 |

## 模型选择

首页选择会保存在当前 Chrome 配置中，切换从下一批开始生效。手动选择模型后，仍可自动识别原文语言。

| 自动路由的语言方向 | 首选服务 |
| --- | --- |
| 英语 → 简体中文 | Chrome Translator |
| 简体中文 → 英语、简体中文 ↔ 日语 | Gemini Nano |
| 其他可用方向 | Chrome Translator |
| 同语言、纯数字、单个网址 | 保留原文 |

自动模式逐段判断。首选服务不可用、出错、返回空译文，或改变了受检查的占位符时，会尝试另一个支持该方向的服务。手动模式直接返回错误。占位符检查覆盖 `{name}`、`{0}`、`<b1>` 等常见形式，无法保证语义或所有标记都正确。

界面提供 39 个语言选项，简体和繁体中文分别列出。可用语言对由当前 Chrome 决定。应用将 Gemini Nano 限于中、英、日、法、德、西班牙语之间的翻译。这是本项目的路由范围，具体效果取决于本机模型。

## 本机 API

`POST http://127.0.0.1:18473/translate/<key>` 接受 JSON。保持服务运行，在项目目录另开终端执行以下示例。代码直接读取本机密钥，无需把完整地址写进命令历史。

```sh
python3 - <<'PY'
from http.client import HTTPConnection
from pathlib import Path
import json

key = Path(".nano-local-key").read_text().strip()
api = "/translate/" + key + "/auto"
conn = HTTPConnection("127.0.0.1", 18473, timeout=70)
body = {"source_lang": "en", "target_lang": "zh-CN",
        "text_list": ["The train leaves at noon."]}
conn.request("POST", api, json.dumps(body), {"Content-Type": "application/json"})
response = conn.getresponse()
print(response.status, response.read().decode())
conn.close()
PY
```

一次成功请求的响应示例，实际译文可能不同。

```json
{"translations":[{"detected_source_lang":"en","text":"火车中午出发。"}]}
```

| 字段 | 说明 |
| --- | --- |
| `source_lang` | 可省略，默认 `auto`。短句识别不准时可指定 `en`、`ja` 等语言代码 |
| `target_lang` | 必填，如 `zh-CN`、`zh-TW`、`en`。不接受 `auto` |
| `text_list` | 必填，1–16 个字符串。每段最多 3,000 字符，整批最多 8,000 字符 |
| `engine` | 原地址可传 `native`、`translator` 或 `nano`。省略或传 `auto` 时跟随首页。固定地址始终优先 |

译文顺序与输入一致。在接口地址后加 `/status` 并发送 GET 请求，可查看 `connected`、`mode` 和最近一次请求的 `last`。状态由所有请求共享。服务对每批请求最多等待 65 秒。

## 数据如何流动

沉浸式翻译或本页提交请求 → Python 本机队列 → Chrome 页面选模并翻译 → 原调用方收到 JSON。Python 只监听 `127.0.0.1:18473`。推理由打开的 Chrome 标签页执行，关闭或休眠该页会中断翻译。

- **请勿分享完整地址**。首次启动生成 `.nano-local-key`，插件地址中含这个密钥。保留它可沿用原地址。终端中的控制页地址每次启动都会变化。
- 服务不向云端翻译接口转发正文。最近翻译在页面内存中保留最多 40 条记录，仅显示时间、来源、语言方向、服务、耗时等信息。刷新后清空。插件的缓存、同步和备用翻译服务由插件自行管理。
- 模型与语言包按需下载。首次使用或本地组件被移除后，可能需要重新联网准备。

## 常见问题

| 问题描述 | 影响范围 | 严重程度 | 处理方式 |
| --- | --- | --- | --- |
| 显示本机在线，但模型尚未就绪 | 对应模型或语言方向 | 中 | 在「模型与语言包」检查当前 Chrome 配置，准备所需方向或选用另一个模型 |
| 端口已被占用 | 服务启动 | 高 | 确认是否已启动 NanoTranslate。使用已有窗口，或先在原终端停止旧实例 |
| 返回 422 | 当前请求 | 中 | 指定原文语言，检查目标语言和所选模型是否支持该方向 |
| 返回 429、503 或 504 | 排队或翻译中的请求 | 中 | 降低并发、缩短段落，确认模型就绪且标签页保持运行 |
| 网页仍显示旧译文 | 已翻译过的网页 | 低 | 用未缓存的段落复测。更换模型不会自动重译已有内容 |

## 开发与测试

[启动器](NanoTranslate.command) 提供 HTTP 接口和队列。[语言识别](routing.js)、[选模规则](policy.js)与[模型调用](engines.js)相互独立。[页面控制](desk.js)负责交互，[请求处理](nano.js)负责从队列取任务并返回译文。

安装 Node.js 20 或更新版本后，可运行离线测试。测试覆盖语言别名、路由顺序、原文保留和占位符校验。真实模型的运行效果请用上面的示例验证。

```sh
node --test tests/routing.test.cjs
```
