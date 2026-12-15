# NanoTranslate

[简体中文](README.md) · **English** · [MIT License](LICENSE)

Translate text on your Mac using **Chrome Translator** and **Gemini Nano**. Read the source and translation side by side, or connect Immersive Translate to the same local service. Both use the same routing rules.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop-dark.png">
  <img src="docs/images/desktop-light.png" alt="NanoTranslate with two text panes, engine controls, a language picker and recent activity" width="100%">
</picture>

[Quick start](#quick-start) · [Immersive Translate](#immersive-translate) · [Engine selection](#engine-selection) · [Local API](#local-api) · [Troubleshooting](#troubleshooting) · [Code layout](#code-layout)

## Quick start

You need macOS, desktop Google Chrome and Python 3.9 or later. The launcher uses the Python standard library. No build step, Node.js installation or cloud API key is required to translate. The interface is in Simplified Chinese, so this guide includes the labels you will see on screen.

**Download** · [Download the source ZIP](https://github.com/zorrolab/NanoTranslate/archive/refs/heads/main.zip), extract it to a writable directory and double-click `NanoTranslate.command`. Keep `server/` and `web/` next to the launcher.

**Terminal** · If double-clicking does not start the app, run the last command in the extracted directory. To clone the repository and start from scratch, run all three commands.

```sh
git clone https://github.com/zorrolab/NanoTranslate.git
cd NanoTranslate
python3 NanoTranslate.command
```

1. Keep Terminal and the Chrome tab open. **本机在线** means the page has connected to the local service.
2. Open **模型与语言包** (Models and language packs). Choose English → Simplified Chinese and click **准备此方向** (Prepare this direction) if needed. Check Gemini Nano and language detection in the same dialog. Chrome manages these components and needs internet access for the initial downloads.
3. Choose **自动路由** (Auto), click **试用示例** (Try an example) and press **⌘ Enter**. The result shows the engine that produced the translation and the time it took.
4. Press **Control + C** in Terminal to stop the service. After restarting, use the newly opened tab.

Click a language name to search in English, Chinese or by language code. **Aa** changes text size. The expand button opens focus mode. Press **Esc** to return.

> Chrome has separate availability requirements for the [Translator API](https://developer.chrome.com/docs/ai/translator-api) and [Prompt API](https://developer.chrome.com/docs/ai/prompt-api). You can use either engine on its own. Once the required components are ready, translation runs on the device. This repository contains no model weights or language packs.

## Immersive Translate

1. In NanoTranslate, click **沉浸式翻译** in the header. Select **跟随控制页（原地址）** (Follow the page) and click **复制地址** (Copy address). The URL printed in Terminal opens the worker page and serves a different purpose.
2. In Immersive Translate settings, enable Beta features in developer mode. Under Translation Services, choose Custom Interface Translation, paste the copied URL and save. See the [extension setup guide](https://immersivetranslate.com/en/docs/services/custom/).
3. Start with one segment per request, concurrency of one and a 60-second client timeout. Translate an uncached paragraph. **最近翻译** (Recent translations) shows the language pair, actual engine and time.

Use the original address to change engines from the NanoTranslate page. To select a fixed mode in the extension, copy a dedicated address instead. Choosing an address to copy does not change the active mode.

| Address | Suffix on the original URL | Behavior |
| --- | --- | --- |
| Follow the page | None | Uses the page setting unless the request specifies an engine |
| Always automatic | `/auto` | Routes each segment independently of the page and request settings |
| Chrome Translator only | `/native` or `/translator` | Uses the translation language pack |
| Gemini Nano only | `/nano` | Uses the local generative model |

## Engine selection

Chrome remembers the selected engine in the current profile. A change applies to the next batch. You can still use automatic source detection with a manually selected engine.

| Language pair in automatic mode | First choice |
| --- | --- |
| English → Simplified Chinese | Chrome Translator |
| Simplified Chinese → English, Simplified Chinese ↔ Japanese | Gemini Nano |
| Other available pairs | Chrome Translator |
| Same language, numbers only, a single URL | Keep the original |

Automatic mode evaluates each segment. If the first engine is unavailable, throws an error, produces empty output or changes a protected placeholder, NanoTranslate tries the other engine when it supports that pair. Manual mode reports the error. Placeholder checks cover common forms like `{name}`, `{0}` and `<b1>`. Review important translations and complex formatting yourself.

The picker lists 39 language options, counting Simplified and Traditional Chinese separately. Available pairs depend on your Chrome installation. This app limits Nano routing to Chinese, English, Japanese, French, German and Spanish. This is an application setting. Results vary by local model.

## Local API

Send JSON to `POST http://127.0.0.1:18473/translate/<key>`. Leave the service running and open a second terminal in the project directory. This example reads the key locally so the full URL stays out of your shell history.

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

A successful response can look like this. Wording may vary.

```json
{"translations":[{"detected_source_lang":"en","text":"火车中午出发。"}]}
```

| Field | Meaning |
| --- | --- |
| `source_lang` | Optional. Defaults to `auto`. For ambiguous short phrases, specify a code such as `en` or `ja` |
| `target_lang` | Required. Use a code such as `zh-CN`, `zh-TW` or `en`. The target cannot be `auto` |
| `text_list` | Required. Send 1–16 strings, up to 3,000 characters per string and 8,000 per batch |
| `engine` | On the original URL, choose `native`, `translator` or `nano`. Omitting it or passing `auto` follows the page. A dedicated URL always takes precedence |

Results preserve the input order. Append `/status` to the API URL and use GET to inspect `connected`, `mode` and the engines used in the last request (`last`). This status is shared across callers. The service waits up to 65 seconds for each batch.

## Data flow and privacy

Immersive Translate or the web page sends a request → Python queues it locally → the Chrome tab selects an engine and translates → the caller receives JSON. Python listens only on `127.0.0.1:18473`. Closing or suspending the Chrome tab can interrupt translation.

- **Keep both URLs private.** On first launch, the app creates `.nano-local-key`. The extension URL contains this key. Keep it when upgrading to preserve the URL. The worker URL shown in Terminal changes on each start.
- NanoTranslate does not forward text to a cloud translation service. The page keeps up to 40 activity entries in memory, including time, source, language pair, engine and duration. Activity entries omit the text and disappear on refresh. Extension caching, sync and fallback services follow the extension’s own settings.
- Chrome may need internet access to fetch a new model or language pack, or to replace a component it removed.

## Troubleshooting

| Symptom | Affected area | Severity | What to do |
| --- | --- | --- | --- |
| The page is online but an engine is unavailable | Specific engine or language pair | Medium | Check the active Chrome profile and **模型与语言包**. Prepare the pair or choose an available engine |
| The port is busy | Startup | High | Look for a running instance. Use its tab or stop it from its terminal before starting another instance |
| HTTP 422 | Current request | Medium | Specify the source language and check whether the selected engine supports the pair |
| HTTP 429, 503 or 504 | Queued or active requests | Medium | Reduce concurrency and batch size. Check that the model is ready and the Chrome tab is running |
| A page still shows an old translation | Previously translated pages | Low | Try an uncached paragraph. Changing engines does not automatically translate existing content again |

## Code layout

The [launcher](NanoTranslate.command) calls [server/app.py](server/app.py) to start the service and open Chrome. The browser loads native ES modules from [web/src/main.js](web/src/main.js) without a build step.

| Directory | Contents |
| --- | --- |
| [server/](server/) | `http.py` serves the page and API, `protocol.py` validates requests and responses, and `relay.py` manages queued jobs and timeouts |
| [web/src/translation/](web/src/translation/) | `languages.js` detects languages, `policy.js` selects engines, and `engines.js` calls Chrome’s built-in APIs |
| [web/src/ui/](web/src/ui/) | Editor, language picker, model setup, appearance and translation history |
| [web/styles/](web/styles/) and [web/assets/](web/assets/) | Stylesheets and icons. [index.html](web/index.html) defines the stylesheet order |
| [tests/](tests/) | Language, routing and HTTP tests |
| [docs/](docs/) | [Chinese user guide](docs/使用说明.md) and screenshots |

To follow a batch through the app, start with `processJob` in [worker.js](web/src/worker.js). It calls `translate` in [policy.js](web/src/translation/policy.js) for each segment. The `plan` function determines which engines to try and in what order.

## Tests and formatting

Run `npm test` in the project root with Node.js 20 or later and Python 3.9 or later. The tests use simulated Chrome APIs, a temporary key and a random loopback port. They run without downloading models. To run each suite separately, use these commands.

```sh
node --test tests/routing.test.js
python3 -m unittest discover -s tests -v
```

For development, use Prettier for the web files and Ruff for Python. Install [uv](https://docs.astral.sh/uv/) and run the commands below. `npm ci` installs Prettier. The first run of `uvx` downloads Ruff.

```sh
npm ci
npm run format:check
npm run format
```

## License

NanoTranslate source code is available under the [MIT License](LICENSE). © 2026 zorrolab. The repository does not include Chrome, its models or its language packs.
