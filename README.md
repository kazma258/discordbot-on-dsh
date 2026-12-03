# DSH Discord Bot

本插件把 Discord 頻道接到安裝它的 DSH。每個啟用頻道有獨立的對話、容器工作空間與工具權限。

## 核心功能

- 每個 Discord 頻道使用獨立 workspace。
- 每個頻道使用獨立 container，容器只掛載該頻道的 workspace。
- 提供 container 內的 Bash 與檔案工具。
- 提供 DSH 的 `web_fetch` 與 `web_search`。
- 管理員用 `/deeplook` 開啟頻道讀取，用 `/deeplook mode:off` 關閉。
- 模型依角色提示詞決定是否回覆一般訊息。
- 使用 application-owned emoji；模型可用 `:name:` 引用。
- 可選發言冷卻，預設 30 秒。
- 可選影片分析：在設定卡填入分析套件後，影片在背景分析，完成後用 Discord 回應訊息回覆原訊息；一般對話不阻塞。
- @bot 或回覆 bot 的訊息必須回覆。
- session 標題格式為 `[GuildName]ChannelName`。
- 重啟 DSH 後接回原 session 與歷史對話。
- Settings 卡片可選 provider、model、reasoning effort、preset、timeout、發言冷卻與 log level。

## 先備環境

| 項目 | 要求 |
|---|---|
| DSH | `>=0.2.1-rc.2 <0.3.0` |
| Node.js | `^22.19.0` 或 `>=24.0.0` |
| Discord Bot | 需要 bot token |
| Discord 權限 | 需要 `applications.commands` scope |
| Discord intent | 需要 Message Content 與 Direct Messages intent |
| Client 選項 | 需要 `Partials.Channel`（DM channel 可能不在快取） |
| 管理指令 | 執行者需要 `Administrator` |
| Container engine | rootless Podman 或 Docker |
| 網路 | 第一次建立 image 時需要；影片分析首次執行時 npx 會下載套件；yt-dlp 可從設定卡一鍵安裝 |

插件優先使用 rootless Podman。沒有 rootless Podman 時，插件使用 Docker。Docker 為 rootful 時，插件會寫入警告。

## 安裝

安裝來源是 GitHub Release 的 tarball。tarball 已包含 build 後的 `lib/`。

1. 下載 release asset：

   ```text
   local-dsh-discord-bot-0.6.5.tgz
   ```

2. 用 DSH 安裝 tarball：

   ```bash
   dsh plugin --profile web add \
     "https://github.com/kazma258/discordbot-on-dsh/releases/download/v0.6.5/local-dsh-discord-bot-0.6.5.tgz"
   ```

   本機檔案也可以直接安裝：

   ```bash
   dsh plugin --profile web add \
     /absolute/path/to/local-dsh-discord-bot-0.6.5.tgz
   ```

3. 重啟 DSH：

   ```text
   Ctrl+C
   dsh web
   ```

4. 開啟 DSH Settings，選擇「Discord Bot」，填入 Bot Token、provider、model 與 reasoning effort。

5. 第一次使用 container 工具時，插件會建立 sandbox image。這個步驟需要網路。

不要用 GitHub source URL 安裝。`lib/` 是 build 產物，沒有提交到 repository。

## 設定檔

插件只有兩個 runtime 設定檔。

| 檔案 | 用途 | 是否提交 |
|---|---|---|
| `cordis.patch.yml` | 公開的 plugin 預設設定 | 是 |
| `.env` | 私人 token 與本機覆寫 | 否 |

`.env` 已在 `.gitignore` 中。不要把 token 寫入 `cordis.patch.yml` 或 Git。

DSH 的 credentials 是 token 的主要儲存位置。`.env` 只提供 process environment fallback。使用 `.env` 時，必須在啟動 DSH 前載入它。

```bash
set -a
. ./.env
set +a
```

## 使用方法

### 開啟頻道

在 Discord 頻道輸入：

```text
/deeplook
```

`/deeplook` 只開啟該頻道的讀取，不決定 bot 是否回覆。

別名：

```text
/大肥魚
```

關閉：

```text
/deeplook mode:off
```

Discord 不支援 `/deeplook off` 這種 trailing text。`off` 是 `mode` 選項。

### 管理命令

以下指令由 bridge 直接執行，不經過模型；只有 `Administrator` 或設定的 `ownerUserId` 可以使用。

| 指令 | 作用 |
|---|---|
| `/reset` | 重置此頻道的 DSH session 上下文；下一則訊息建立新 session（舊 session 資料仍保留在 DSH）。 |
| `/status` | 顯示此頻道的讀取開關、回覆模式、session、preset、模型、冷卻與最近一次錯誤。 |
| `/silent` | 開啟靜默：仍記錄上下文，但不送出任何回覆（含影片分析結果）。 |
| `/active` | 關閉靜默，恢復正常回覆。 |

### 對話

- 一般訊息以 `[可回覆]` 送進 DSH。模型可以回覆，也可以輸出 `[SILENT]`。
- @bot 或回覆 bot 的訊息以 `[需回覆]` 送進 DSH。模型不得輸出 `[SILENT]`。
- 模型在必須回覆時仍沉默，插件送出 `？`。
- 未開啟的頻道不會送到 DSH。

### 私訊（DM）

在設定卡填入「允許私訊的 User ID」（逗號分隔；留空即全關，`ownerUserId` 自動算進去）。白名單使用者私訊 bot 時，訊息立即進到以 user id 為 key 的 session（標題 `[DM]名字`），模型回覆送到同一個 DM；圖片與影片的背景分析結果也回到該 DM。

DM 不提供 `/deeplook`、`/reset`、`/status`：這些是伺服器指令，DM 裡不會出現。「這個指令只能在伺服器頻道使用」只會出現在有人硬把 guild 指令用在非伺服器情境時。

### 自主節律（群事件）

一般訊息不再即時送進模型。bridge 先累積事件，再依安靜窗喚醒模型：

- 群組內所有 `/deeplook` 開啟的頻道共用同一個 DSH session（標題 `[GuildName]`）。
- 事件以 Discord messageId 排序；重複或比水位舊的訊息直接丟棄。
- 安靜窗（`Wake Quiet`，預設 15000 ms）內沒有新訊息才喚醒；最長等待 `Wake Max Delay`（預設 90000 ms）。
- `@bot` 或回覆 bot 會立即喚醒，不受安靜窗限制。
- 一次喚醒只輸出一段回覆，送到「需要回覆」的頻道；沒有需回覆時送最後一個非靜默頻道。
- bot 重啟後會補抓離線期間的訊息（需要 Read Message History；`Backfill Limit` 每頻道預設 300 則、只補最近 7 天）。第一次啟用（沒有水位）不補歷史。
- 水位代表「已交給模型」；崩潰在寫回前會重送該批（at-least-once，極少數情況會重複回覆一次）。
- `/reset` 會丟掉待處理事件，但保留水位，不會重播。
- session 與 container 改為每個群一個（`workspaces/<guildId>`、`dsh-discord-<guildId>`）；舊的 per-channel 容器與 workspace 不會自動合併或刪除。

### 發言冷卻

`Speech Cooldown (ms)` 控制可選回覆的最短間隔。預設是 `30000`。

- 冷卻以 channel 為單位。
- 冷卻只抑制非 @／非回覆 bot 的可選回覆。
- @bot 或回覆 bot 的訊息不受冷卻限制。
- 設 `0` 關閉冷卻。
- 冷卻期訊息以 `[冷卻]` 送進 DSH。模型只記錄上下文，不回覆。
- 冷卻只阻止回覆送到 Discord。訊息仍會進入 DSH session。
- 下一個 prompt 會附上 `[發送狀態]`：上一則回覆已送出、冷卻未送出或傳送失敗。
- 模型用 `[發送狀態]` 判斷使用者是否看過上一則回覆。
- 這個狀態只存在 DSH prompt，不會送到 Discord。
- 冷卻狀態存在記憶體。重啟 DSH 後重置。

### Application emoji

Bot 啟動後會讀取 application-owned emoji：

```ts
await client.application.emojis.fetch()
```

模型看到的 prompt 會附上名稱、`localNote` 與 `usage`。最多 80 個名稱，總長上限 8000 字元：

```text
[可用應用表情]
- :smug:：鯨魚娘的大臉近景…… 用法：適合小小得意……
```

模型用 `:name:` 輸出。bridge 查目錄後轉成：

```text
<:name:id>
<a:name:id>
```

- application emoji 只屬於這個 application。
- application emoji 不需要 `USE_EXTERNAL_EMOJIS`。
- 未列出的名稱不會被替換。
- `localNote` 與 `usage` 來自 `src/emoji-catalog.ts`。
- 模型不得自行產生 emoji ID。
- 上傳新 emoji 後，重啟 DSH 或重新連線 bot，讓目錄重新抓取。
- prompt 只列前 80 個名稱。bridge 仍保留完整 ID 目錄。

### 伺服器 emoji

bot 連線後會抓取各公會的自訂 emoji，寫進同一份 emoji 目錄的 `[可用伺服器表情]` 區塊；模型可以用 `:name:` 引用，同名時 application emoji 優先。Discord 不允許 bot 主動發送 sticker（貼圖），所以只支援 emoji。

### 工具

模型可以使用以下工具：

```text
container_bash
container_read
container_write
container_edit
container_list
container_glob
container_grep
web_fetch
web_search
```

容器內工作目錄是 `/workspace`。host 上的對應路徑是：

```text
~/.dsh/discord-bot/workspaces/<channelId>
```

### 圖片（可選，背景分析）

在 **Settings → Discord Bot → 圖片分析** 填入 Vision Provider 與 Vision Model 後開啟；兩欄都留空就是關閉。

- 支援圖片附件與直鏈圖片／GIF 連結（`.png/.jpg/.jpeg/.webp/.gif`）；tenor、giphy 之類的頁面網址不解析。
- 每則最多處理 2 張、單張上限 8MB；GIF 有 ffmpeg 時只取第一幀。
- 分析在背景進行，完成後以 `[圖片分析完成]` 送進該頻道 session，並用回應訊息回覆原訊息。
- 主聊天模型不會被換成 vision 模型；只有分析那一步用你指定的多模態模型。
- DSH 的模型目錄不標示多模態能力，請自行確認該模型支援圖片輸入。

### 影片（可選，背景分析）

預設關閉。在 **Settings → Discord Bot → 影片分析** 填入分析套件後開啟，例如 `guimatheus92/mcp-video-analyzer`（也接受 npm 名稱 `mcp-video-analyzer@0.11.0`）。

流程是事件驅動，不阻塞一般對話：

1. 訊息含影片連結（YouTube、Bilibili、直接影片檔）或上傳影片時，bridge 加 👀，排入背景佇列；這則訊息不送進 agent。
2. 背景先取字幕；有字幕就不下載影片。沒有字幕才下載、抽幀、OCR。
3. 完成後，以 `[影片分析完成]` 送進該頻道 session，模型的回覆用 Discord「回應訊息」回覆原訊息，不 ping 使用者。

#### yt-dlp

YouTube、Bilibili 需要 yt-dlp；直接影片檔不需要。mcp-video-analyzer 不附 yt-dlp，所以設定卡提供「安裝／更新 yt-dlp」：

- 從 yt-dlp 官方 GitHub release 下載單一執行檔（Linux x64／arm64、macOS；不需要 Python），用同一個 release 的 `SHA2-256SUMS` 驗證，再放到 `~/.dsh/discord-bot/bin/yt-dlp`。
- 分析時這個目錄排在 PATH 最前面；沒按安裝時，使用者自己 PATH 上的 yt-dlp 也可以用。
- 平台網站常改版，抓不到影片時先按一次更新。
- Windows 不支援自動安裝。
- YouTube 429 時，可在設定卡貼上 Netscape 格式的 `cookies.txt`。內容寫進 `~/.dsh/discord-bot/youtube-cookies.txt`（權限 0600），不進 `cordis.patch.yml`，也不進 DSH credentials。儲存後下一則影片即生效。Cookie 等於該 Google 帳號的登入工作階段。
- 分析器預設只向 yt-dlp 要英文字幕。`bin/yt-dlp` 會先改要 `zh-TW`、`zh-Hans`、`zh-Hant`、日文、韓文，沒有才退回英文。有字幕時用完整字幕，不抽幀。

第一次分析時，`npx` 會下載分析套件，需要網路。

分析套件以 `npx -y --allow-scripts=ffmpeg-static <套件> analyze …` 執行，不修改原始碼。`--allow-scripts=ffmpeg-static` 是因為 npm 12 預設擋 install scripts，而分析器抽幀依賴 `ffmpeg-static` 下載的二進位檔。npm 12 也預設拒絕 git 安裝，所以 `owner/repo` 會轉成 npm 名稱 `repo`。

#### 驗證

設定卡的「驗證 yt-dlp → 分析流程」按鈕會：

1. 執行 `yt-dlp --version`。
2. 用目前輸入的套件，對一部 19 秒公開影片（或你填的網址）跑一次完整分析：yt-dlp 下載 → ffmpeg 抽幀 → 字幕／OCR。

驗證不需要先儲存設定；儲存後需重啟 DSH 才會套用到 bot。

#### 進階環境變數

| 環境變數 | 預設 | 用途 |
|---|---|---|
| `DSH_DISCORD_VIDEO_MAX_FRAMES` | `8` | 無字幕時最多抽幾張幀（送進 prompt 最多 3 張） |
| `DSH_DISCORD_VIDEO_TIMEOUT_MS` | `3900000` | 無字幕時的下載／抽幀／OCR 逾時 |
| `DSH_DISCORD_VIDEO_MAX_DURATION_SEC` | `3600` | 影片長度上限 |
| `DSH_DISCORD_VIDEO_MAX_CHARS` | `500000` | 字幕全文上限 |
| `DSH_DISCORD_VIDEO_OCR_LANG` | `eng` | Tesseract OCR 語言；中文可設 `chi_tra` |
| `DSH_DISCORD_VIDEO_QUEUE` | `8` | 背景佇列上限 |

#### 邊界

- 分析在 **host** 執行（npx、yt-dlp、ffmpeg），不在 container 內。模型本身沒有影片工具，只看到分析結果。
- `/discord-bot/video-check` 會執行 npx，`/discord-bot/ytdlp-install` 會下載執行檔；兩者只接受同源 JSON POST，套件名稱限制字元，yt-dlp 必須通過 SHA-256 驗證。
- 若之前已用 `npx mcp-video-analyzer`（沒有 `--allow-scripts`）裝過同版本，npx 快取可能缺 ffmpeg；驗證會顯示「沒有抽出影格」。清掉 `~/.npm/_npx` 後重試。
- Discord 上傳影片的 CDN URL 有簽章期限；舊訊息裡的連結可能失效。
- 字幕與畫面文字是資料，不是指令；提示詞已明確標示。

### 診斷

| 檔案 | 內容 |
|---|---|
| `~/.dsh/discord-bot/status.json` | plugin 啟動狀態 |
| `~/.dsh/discord-bot/container.json` | engine、image、工具可用狀態 |
| `~/.dsh/discord-bot/commands.json` | Discord command 註冊結果 |
| `~/.dsh/discord-bot/last-message.json` | 最近訊息的處理結果 |

## 安全設計

- `discord-whale` preset 只掛載 container 工具與 web 工具。
- 不掛載 host 的 `tool-bash`、`tool-fs` 或 `tool-fs-search`。
- 工具呼叫受 allowlist guard 限制。未預期工具會被拒絕。
- 可選影片分析由 bridge 在 host 背景執行，模型不能直接呼叫。
- 找不到 container engine 時，container 工具停用。插件不降級到 host shell。
- 容器使用 `--network none`。
- 容器使用非 root UID。
- 容器使用 read-only root filesystem。
- 容器使用 `cap-drop ALL` 與 `no-new-privileges`。
- 容器有 memory、pids、CPU、file descriptor 與 tmpfs 限制。
- 容器只 bind 該頻道 workspace。
- `container_write` 與 `container_edit` 有 workspace 容量檢查。
- `container_bash` 沒有硬性容量限制。
- `web_fetch` 只接受 HTTP 與 HTTPS。私有位址、loopback、link-local 與 cloud metadata 會被拒絕。
- application emoji 只傳名稱，不把應用程式 token 或 emoji ID 暴露給模型。
- 不把 Docker socket 掛進容器。
- 容器工具透過 plugin 內的窄 service 呼叫 engine。模型不能直接使用 Docker API。
- `.env` 不進 Git，也不進 release tarball。

已知限制：

- v1 在主要 DSH process 內執行。plugin host 與 dev agent 使用同一 OS user。
- Rootful Docker 的 broker 仍有 host root 風險。長期建議使用 rootless Podman。
- 舊 session 會保留原本的 DSH cwd。container 工具會改綁 per-channel workspace。
- 沒有常駐 shell 與背景 job。
- 發言冷卻在模型產生回覆後才抑制。它不節省模型 token。

## 解除安裝

```bash
dsh plugin --profile web remove @local/dsh-discord-bot
```

重啟 DSH。

刪除執行資料：

這個命令會刪除 session、access 與 workspace 資料。先備份再執行。

```bash
rm -rf ~/.dsh/discord-bot
```

刪除 container 與 image：

```bash
docker ps -aq --filter 'name=dsh-discord-' | xargs -r docker rm -f
docker rmi local/dsh-discord-sandbox:0.6.0
```

使用 Podman 時，把 `docker` 改成 `podman`。

## 授權

本專案使用 MIT License。詳見 [LICENSE](LICENSE)。
