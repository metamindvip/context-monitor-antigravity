# Context Monitor cho Google Antigravity (`v3.5.0`) — bởi Meta Mind

[English](README.md) | **Tiếng Việt** | [简体中文](docs/zh-CN/README.md) | [繁體中文](docs/zh-TW/README.md) | [日本語](docs/ja/README.md) | [한국어](docs/ko/README.md) | [Español](docs/es/README.md) | [Français](docs/fr/README.md) | [Deutsch](docs/de/README.md) | [Português](docs/pt/README.md) | [Italiano](docs/it/README.md) | [Polski](docs/pl/README.md) | [Bahasa Indonesia](docs/id/README.md) | [ไทย](docs/th/README.md) | [हिन्दी](docs/hi/README.md)

[![Phiên bản](https://img.shields.io/badge/phi%C3%AAn%20b%E1%BA%A3n-3.5.0-4f8ff7)](#tài-liệu-tham-khảo)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#cơ-chế-hoạt-động-chính-xác)
[![Đa ngôn ngữ](https://img.shields.io/badge/%C4%91a%20ng%C3%B4n%20ng%E1%BB%AF-15%20ng%C3%B4n%20ng%E1%BB%AF%20%2B%20Auto--Sync-9b72f2)](#hệ-thống-đa-ngôn-ngữ-15-ngôn-ngữ)
[![Nền tảng](https://img.shields.io/badge/n%E1%BB%81n%20t%E1%BA%A3ng-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#cài-đặt-cập-nhật-và-gỡ-bỏ)
[![Riêng tư](https://img.shields.io/badge/ri%C3%AAng%20t%C6%B0-c%E1%BB%A5c%20b%E1%BB%99%20%C2%B7%200%20telemetry-16794b)](PRIVACY.md)
[![Giấy phép](https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-PolyForm--Noncommercial--1.0.0-e87d35)](LICENSE)

> **Tác giả:** David Pham · **Thương hiệu:** [Meta Mind](https://metamind.vip) · **Liên hệ:** <contact@metamind.vip> · **Giấy phép:** [Giấy phép PolyForm Noncommercial 1.0.0](LICENSE)

Widget theo dõi **cửa sổ ngữ cảnh (context window)**, **hiệu suất prompt cache**, và **bảng điều phối Subagent / `/swarm`** theo thời gian thực — hỗ trợ **15 ngôn ngữ**, **cài đặt không cần `npm install`**, và chạy **hoàn toàn cục bộ (không gửi telemetry)** cho **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, và **Terminal CLI** trên Windows, macOS, Linux.

[Tính năng nổi bật](#tính-năng-nổi-bật) · [Cách hoạt động](#cơ-chế-hoạt-động-chính-xác) · [15 ngôn ngữ](#hệ-thống-đa-ngôn-ngữ-15-ngôn-ngữ) · [Cài đặt và gỡ bỏ](#cài-đặt-cập-nhật-và-gỡ-bỏ) · [Terminal CLI](#chế-độ-terminal-cli) · [Giới hạn nền tảng và quyền riêng tư](#giới-hạn-nền-tảng-và-quyền-riêng-tư) · [Giấy phép](#tác-giả-giấy-phép-và-thông-báo-pháp-lý)

---

<p align="center">
  <img src="docs/assets/widget-hero-showcase-vi.png" alt="Context Monitor cho Google Antigravity — Toàn bộ giao diện bảng bên ở chế độ Tối và Sáng (Tiếng Việt)" width="100%" />
</p>
<p align="center">
  <em>Ảnh toàn bộ chiều cao widget 2× Retina bằng Tiếng Việt được dựng trực tiếp từ <code>plugin/server/ui.html</code> (không cắt xén) — xem ảnh gốc kích thước đầy đủ: <a href="docs/assets/widget-full-dark-vi.png">Ảnh chế độ Tối</a> · <a href="docs/assets/widget-full-light-vi.png">Ảnh chế độ Sáng</a> · <a href="docs/assets/widget-diagnostics-expanded-vi.png">Ảnh mở toàn bộ Chẩn đoán</a>.</em>
</p>

---

## Một lõi phân tích duy nhất trên 4 bề mặt

Context Monitor đóng gói sẵn toàn bộ mã chạy (không cần cài thư viện bên ngoài), dùng chung một lõi phân tích (`lib/analyzer.mjs`), bộ từ điển 15 ngôn ngữ (`lib/i18n.mjs`), giao diện đơn tệp (`ui.html`) và cấu hình đồng bộ cục bộ:

| Bề mặt | Trải nghiệm mang lại | Token AI tiêu tốn |
|---|---|---|
| **Antigravity App** | Bảng bên tương tác (`aux_pane`) và Thanh bên toàn cục MCP App (`context-monitor_cm`), Tự động mở khi chat mới kèm tự phục hồi khi thu nhỏ cửa sổ, dòng trạng thái gọn trong chat, nút `Copy /compact & tiếp tục`, và lệnh `/context`. | **`0` token** khi cập nhật UI mỗi 2 giây và hiển thị dòng trạng thái |
| **Antigravity IDE** | Tiện ích mở rộng gốc (cài giải nén và tệp `.vsix`): Thanh trạng thái luôn hiển thị ở góc dưới (`64,1% · 328,4 N/512 N`, tự đổi màu cảnh báo/nguy hiểm), Bảng bên đầy đủ ngôn ngữ, hỗ trợ Remote SSH/WSL và Restricted Mode. | **`0` token** |
| **Antigravity CLI (`agy`)** | Tuân thủ lọc năng lực SEP-1865: chỉ hiển thị công cụ chỉ-đọc `open_context_monitor` cho giao diện dòng lệnh, hỗ trợ `/context` và hook vòng đời. | Chỉ trả về tóm tắt 10 khóa số khi bạn gọi |
| **Terminal CLI (`cli.mjs`)** | Bảng điều khiển chạy trực tiếp trong PowerShell, Windows Terminal, macOS Terminal/iTerm2, Linux/tmux (`--watch`, `--oneline`, `--list`, `--json`). | **`0` token** |

---

## Tính năng nổi bật

- **Đo token chính xác theo thời gian thực và bộ đọc tăng dần:** Đọc trực tiếp `input_tokens`, `cache_read_tokens`, `output_tokens` và lịch sử `CHECKPOINT` từ tệp `transcript.jsonl` cục bộ của Antigravity. Trên các tiến trình chạy nền (MCP/IDE), bộ đọc chỉ đọc phần byte mới nối thêm ở cuối tệp (`~4,1–6,4 ms` đo trên tệp thử nghiệm 8,6 MB / 14.000 dòng).
- **15 ngôn ngữ và tự đồng bộ theo Antigravity:** Mặc định ở chế độ `Auto` (tự nhận diện ngôn ngữ của Antigravity App/IDE và quay về **Tiếng Anh** nếu chưa có bản dịch), đi kèm nút chọn ngôn ngữ trên tiêu đề hỗ trợ đầy đủ phím tắt bàn phím WAI-ARIA (`EN ▾` / `VI ▾`). Tự động đổi đơn vị số sang **`N / Tr / Tỷ`** (dấu phẩy `,`) cho Tiếng Việt và **`K / M / B`** (dấu chấm `.`) cho 14 ngôn ngữ quốc tế.
- **Phân bổ đúng tổng và xử lý chính xác `CHECKPOINT`:** Thanh tỷ trọng đa màu và bảng chi tiết từng hạng mục (`Tin nhắn`, `Công cụ MCP`, `Công cụ hệ thống`, `Tóm tắt Checkpoint đã nén`, `Câu lệnh hệ thống`, `Skills`, `Tác nhân tùy chỉnh`, `Tệp bộ nhớ / Rules`, `Từ lần cập nhật gần nhất`, `Vùng đệm dự phòng thu gọn`, `Dung lượng còn trống`) luôn cộng khớp với tổng token hiện tại và tự động đặt lại bộ đếm động khi nén ngữ cảnh (`CHECKPOINT`).
- **Trung tâm điều phối Subagent và `/swarm` trực tiếp:** Đọc dữ liệu gốc từ `.system_generated/swarm/members.json` và `.system_generated/subagents/*.json` cùng nhật ký của từng đặc vụ con — hiển thị trạng thái thật (`Đang chạy`, `Đang chờ`, `Xong`, `Đã tắt`), thanh ngữ cảnh từng thành viên, tổng token cả đội, và miễn trừ hoàn toàn để không ngắt nhầm subagent hay worker `/swarm`.
- **Tự động nhận diện model và Orchestrator:** Chuẩn hóa tên model (`Gemini 4 Neon (XHigh)` = `512 N`, `Gemini Helium` = `512 N`, `GPT-4.1` = `1 Tr`, `GPT-5` = `400 N`, `Claude` = `200 N`, mở rộng trần linh hoạt `> 1,18×`) và phát hiện chế độ **Orchestrator** (`Planner → Executor`).
- **Bộ chẩn đoán chuyên sâu:** Dự báo tốc độ tiêu thụ (`~N lượt tới ngưỡng nén`), **Top bước ngốn token nhất** kèm tên tệp/lệnh gây ra, **Sức khỏe Prompt Cache** và cảnh báo rớt cache, **Thống kê cục bộ 5 giờ / 7 ngày** theo Dự án và Model, cùng **Trình kiểm tra Môi trường** (MCP, Rules, Skills, Agents, Checkpoints, Biểu đồ từng lượt, Lịch sử ngưỡng).
- **Tự mở khi chat mới kèm phục hồi khi thu nhỏ cửa sổ:** Tự động mở âm thầm bảng bên ở Lượt 1 của mọi đoạn chat gốc mới trên Antigravity App (tự bỏ qua IDE, CLI, subagent, worker `/swarm` và lệnh `/context`). Nếu bạn lỡ thu nhỏ cửa sổ ngay lúc gửi Lượt 1, widget tự thử mở lại có giãn cách tối đa 8 lần và dừng vĩnh viễn ngay sau khi bảng đã mở thành công (tôn trọng thao tác bấm `×` đóng bảng của bạn).
- **Nút `Copy /compact & tiếp tục` và hook `Stop`:** Sao chép chính xác chuỗi `/compact` (8 ký tự, **không có dấu cách thừa ở cuối**) để khi dán vào khung chat Antigravity bật ngay khung chọn lệnh màu xanh (`Enter` → `Enter` để kích hoạt nén `CHECKPOINT` gốc), đồng thời bật cờ một lần (hiệu lực 15 phút) cho riêng đoạn chat đó để hook `Stop` tự động yêu cầu AI làm tiếp ngay sau khi nén xong.
- **Cách ly từng cửa sổ và chống xung đột đa tiến trình:** Mỗi cửa sổ chat khóa riêng trên đúng phiên của nó (`Độc lập phiên này`), lưu tùy chỉnh riêng từng đoạn chat, bảo vệ ghi đồng thời bằng khóa tệp liên tiến trình (`withStateLock`). Khi mở thủ công bằng nút `+ → Context Monitor` (Antigravity không truyền ID chat), widget tự chuyển sang `Tự động theo chat mới nhất` thay vì khóa nhầm sang dự án khác.
- **Giao diện Tối, Sáng và Tương phản cao chuẩn WCAG-AA:** Tự đồng bộ chủ đề theo Antigravity, giữ tương phản `>= 4,5:1` trên cả chế độ Tối, Sáng và Windows High Contrast / Forced Colors, không vỡ bố cục ở thanh bên hẹp `220–360px`.

---

## Cơ chế hoạt động chính xác

Context Monitor chạy cục bộ trên máy tính của bạn, tách biệt rạch ròi giữa **phân tích chỉ-đọc** và **lưu cấu hình cục bộ**. Xem thêm [Hướng dẫn sử dụng chi tiết và cơ chế hoạt động](docs/vi/HUONG_DAN_CHI_TIET.md) và [Tài liệu kỹ thuật tiếng Anh](docs/HOW_IT_WORKS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Các cửa sổ Chat & Subagent / Swarm"]
    PANEL["Bảng bên App / Sidebar IDE / Terminal CLI"]
  end

  subgraph Brain["Nhật ký & Tệp Dự Án Cục Bộ (Chỉ đọc)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, MCP config"]
  end

  subgraph Plugin["Lõi Context Monitor (Cục Bộ · 0 Telemetry)"]
    AN["lib/analyzer.mjs\n(Bộ đọc tăng dần chỉ-đọc + i18n 15 ngôn ngữ)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP nghiêm ngặt · Lọc 10 khóa cho AI)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Trạng thái thống nhất ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Sự kiện vòng đời" --> HK
  PANEL <-- "JSON-RPC / Webview (0 token AI)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Chỉ đọc (Kiểm soát realpathSync)" --> TR & SW & ENV
  HK -- "Ghi nguyên tử có khóa tệp" --> ST
  MCP -- "Chỉ ghi Cài đặt / Guard / Compact-Continue" --> ST
```

### Tóm tắt 5 cơ chế cốt lõi

1. **Đo ngữ cảnh chính xác (`PLANNER_RESPONSE`):** Đọc trực tiếp bước `PLANNER_RESPONSE` hợp lệ gần nhất trong `transcript.jsonl` (mọi đường dẫn đều được xác thực tệp đích bằng `realpathSync` nằm trong 3 thư mục `brain/` của Antigravity):
   `currentContextTokens = input_tokens + cache_read_tokens`
   Hàm `analyzeConversation()` hoàn toàn chỉ đọc — việc làm mới giao diện mỗi 2 giây không ghi ổ đĩa và không tốn token AI.
2. **Phân bổ tổng chính xác và đặt lại sau `CHECKPOINT`:** Các nhóm tĩnh (`Tệp bộ nhớ / Rules` giới hạn 20 N, `Skills`, `Tác nhân tùy chỉnh`, `Câu lệnh hệ thống`, `MCP`) giữ nguyên tỷ lệ thực tế; các nhóm động (`Tin nhắn`, `Công cụ MCP`, `Công cụ hệ thống`, `Tóm tắt Checkpoint đã nén`, `Từ lần cập nhật gần nhất`) tự cân chỉnh để tổng các dòng đang dùng khớp nguyên vẹn tới từng token với `currentContextTokens`. Khi có `CHECKPOINT`, bộ đếm động đặt lại và bật trạng thái chờ số đo mới (`awaitingPostCheckpoint`) để không cảnh báo nhầm bằng số liệu cũ.
3. **Cơ chế `Copy /compact & tiếp tục` tương thích khung chat Antigravity:** Antigravity chỉ kích hoạt nén gốc (`CHECKPOINT`) khi `/compact` được chọn từ hộp gợi ý lệnh màu xanh (dán chuỗi có dấu cách thừa `/compact ` hoặc `/compact <lời nhắc>` sẽ bị gửi thành chữ thường và không nén). Vì vậy nút **`Copy /compact & tiếp tục`** sao chép đúng 8 ký tự `/compact` (dán `Ctrl+V` / `⌘V` → `Enter` → `Enter`) đồng thời đặt cờ một lần (15 phút) để hook `Stop` tự động nối tiếp công việc ngay sau khi nén xong.
4. **Cảnh báo ngưỡng an toàn không khóa người dùng:** Chế độ mặc định (`auto_compact`) chỉ nhắc AI ngắn gọn, không khóa chat. Chế độ tùy chọn `pause_at_limit` chỉ tạm dừng vòng lặp công cụ bên trong (`invocationNum >= 1`) tối đa 1 lần mỗi chu kỳ checkpoint — không bao giờ chặn tin nhắn người dùng (`invocationNum === 0`) và luôn miễn trừ subagent / worker `/swarm`.
5. **Trình kiểm tra chẩn đoán chuyên sâu (8 ngăn mở rộng):**

<p align="center">
  <img src="docs/assets/widget-diagnostics-expanded-vi.png" alt="Context Monitor — Toàn bộ 8 mục chẩn đoán chuyên sâu và kiểm tra môi trường (Tiếng Việt)" width="480" />
</p>

---

## Hệ thống đa ngôn ngữ (15 ngôn ngữ)

Context Monitor tích hợp sẵn **15 bộ ngôn ngữ không phụ thuộc thư viện ngoài** trong `plugin/lib/i18n.mjs`, tự đồng bộ theo giao diện Antigravity và mặc định quay về Tiếng Anh khi gặp mã vùng chưa hỗ trợ:

<p align="center">
  <img src="docs/assets/widget-multilingual-showcase-vi.png" alt="Context Monitor — Bộ chọn 15 ngôn ngữ bằng Tiếng Việt cùng hiển thị thực tế Tiếng Việt, Tiếng Anh và Tiếng Nhật" width="100%" />
</p>

- **Chế độ `Auto` (Mặc định):** Tự đồng bộ theo ngôn ngữ giao diện của Antigravity App (`hostContext.locale`) hoặc Antigravity IDE (`vscode.env.language`), chuẩn hóa mã vùng (`zh-TW`/`zh-HK` → Phồn thể, `zh-CN` → Giản thể, `pt-BR` → Tiếng Bồ Đào Nha) và quay về **Tiếng Anh (`EN`)** nếu chưa có bản dịch.
- **Đổi ngôn ngữ 1 chạm ngay trên tiêu đề (`EN ▾` / `VI ▾`):** Danh sách chọn chuẩn truy cập WAI-ARIA (hỗ trợ điều hướng bàn phím đầy đủ, giữ nguyên tiêu điểm focus khi chọn), tự đồng bộ cấu hình giữa App, IDE và CLI.
- **Định dạng đơn vị bản địa:** Tiếng Việt dùng **`N / Tr / Tỷ`** kèm dấu phẩy thập phân (`328,4 N`, `1,48 Tr`, `64,1%`); 14 ngôn ngữ còn lại dùng **`K / M / B`** kèm dấu chấm thập phân (`328.4K`, `1.48M`, `64.1%`).

| Mã | Ngôn ngữ | Đơn vị | Mã | Ngôn ngữ | Đơn vị | Mã | Ngôn ngữ | Đơn vị |
|---|---|---|---|---|---|---|---|---|
| `EN` | English *(mặc định)* | `K / M / B` | `FR` | Français | `K / M / B` | `TH` | ไทย | `K / M / B` |
| `VI` | Tiếng Việt | `N / Tr / Tỷ` | `IT` | Italiano | `K / M / B` | `JA` | 日本語 | `K / M / B` |
| `ID` | Bahasa Indonesia | `K / M / B` | `PL` | Polski | `K / M / B` | `ZH-CN` | 简体中文 | `K / M / B` |
| `DE` | Deutsch | `K / M / B` | `PT` | Português (Brasil) | `K / M / B` | `ZH-TW` | 繁體中文 | `K / M / B` |
| `ES` | Español | `K / M / B` | `HI` | हिन्दी | `K / M / B` | `KO` | 한국어 | `K / M / B` |

---

## Giới hạn nền tảng và quyền riêng tư

Context Monitor tuân thủ nguyên tắc minh bạch kỹ thuật (xem [Giới hạn nền tảng Antigravity](docs/PLATFORM_BOUNDARIES.md) và [Chính sách quyền riêng tư](PRIVACY.md)):

| Khả năng | Trạng thái | Giải thích chính xác |
|---|---|---|
| Đo token ngữ cảnh, cache hit, output, `/swarm` và subagent theo thời gian thực | **Hỗ trợ chính xác** | Đọc trực tiếp từ nhật ký `transcript.jsonl`, `swarm/members.json`, `subagents/*.json` trên máy. |
| Tổng tiêu thụ cục bộ 5 giờ / 7 ngày (theo Dự án và Model) | **Hỗ trợ chính xác** | Cộng dồn cục bộ từ toàn bộ nhật ký phiên lưu trên máy tính của bạn. |
| `% Hạn mức tuần / 5 giờ` của tài khoản Google AI | **Không giả mạo** | Dữ liệu này thuộc riêng Google và không có API công khai. Widget không dò quét endpoint ẩn — hãy xem mục **Usage** gốc trong Antigravity để biết `%` hạn mức tài khoản. |
| Bấm nút tự kích hoạt nén gốc `CHECKPOINT` | **Nền tảng App không hỗ trợ** | Đã kiểm chứng trên Antigravity App: gửi chữ `/compact` qua `sendMessage` hay sidecar đều không kích hoạt nén gốc. Vì vậy widget sao chép đúng `/compact` (dán → `Enter` → `Enter`) và dùng hook `Stop` để tự động làm tiếp sau khi nén xong. |
| Gửi dữ liệu ra Internet / Telemetry / Phân tích | **Bằng `0`** | Không kết nối máy chủ từ xa; khai báo CSP đóng toàn bộ (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), mã băm SHA-256 cho `ui.html` và Zod `jitless: true` (`0` vi phạm CSP trên Chrome). |
| Bảo vệ riêng tư ở ranh giới Plugin → AI (`open_context_monitor`) | **Nghiêm ngặt** | Chỉ trả đúng 10 trường số tối thiểu cho mô hình AI — lược bỏ tiêu đề chat, nội dung tin nhắn gốc, đường dẫn thư mục, tên máy tính, URL/lệnh MCP và danh sách các cuộc trò chuyện khác. |

---

## Cài đặt, cập nhật và gỡ bỏ

### Điều kiện tiên quyết

- **Người dùng cài bản đóng gói sẵn (không cần `npm`):** Google Antigravity và **Node.js 18+** (`node -v`). Không cần chạy `npm install` hay cài công cụ biên dịch.
- **Lập trình viên đóng góp và biên dịch lại từ mã nguồn:** **Node.js 20+** (do `@modelcontextprotocol/ext-apps@1.7.5` khai báo `engines.node >= 20`).

Kiểm tra phiên bản Node.js trước khi cài:

```bash
node -v
```

**Kết quả mong đợi:** In ra `v18.x.x` trở lên (ví dụ `v20.20.2` hoặc `v22.24.0`).

### Cách 1 — Cài từ thư mục đã tải về hoặc giải nén (Khuyên dùng)

Cách này chạy được ngay lập tức trên mọi thư mục đã `git clone` hoặc giải nén từ bản phát hành GitHub, kể cả khi đường dẫn chứa dấu cách.

1. Mở terminal và di chuyển vào thư mục gốc của dự án:
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\duong-dan\toi\context-monitor"
     ```
   - **macOS / Linux (Bash):**
     ```bash
     cd "/duong-dan/toi/context-monitor"
     ```
2. *(Tùy chọn)* Xem trước thao tác cài mà không ghi bất kỳ tệp nào:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Chạy trình cài đặt không cần `npm`:
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```

**Kết quả mong đợi:** Trình cài đặt kiểm tra trước thư mục đích và tệp `extensions.json` của IDE, dựng và xác minh bản tạm (tệp bắt buộc khác 0 byte, cú pháp JS, tự kiểm MCP stdio gồm `initialize`, hợp đồng `tools/list` với 1 công cụ ở chế độ chữ / 5 công cụ ở chế độ MCP Apps UI, và đọc đối khớp tài nguyên `ui://context-monitor/panel.html` với `server/ui.html` trong staging) trước khi tráo đổi nguyên tử vào `~/.gemini/config/plugins/context-monitor/`, tự hoàn nguyên App, IDE và registry nếu bước IDE gặp lỗi, và in ra `[install] SUCCESS! Context Monitor is ready.` với mã thoát `0`.

**Cờ tùy chọn cho `install.mjs`:** `--dry-run`, `--skip-refresh`, `--skip-ide` (chỉ cài cho App/CLI), `--target <thư-mục>`, `--ide-ext-dir <thư-mục>`.

### Cách 2 — Cài trực tiếp từ GitHub (tải tạm và cài tự động)

Tải kho chính thức vào thư mục tạm, chạy trình cài không cần `npm`, rồi tự động dọn sạch thư mục tạm:

- **Windows (PowerShell):**
  ```powershell
  $RepoUrl = "https://github.com/metamindvip/context-monitor-antigravity.git"
  $tmp = Join-Path $env:TEMP ("ctxmon-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  $exitCode = 1
  try {
    git clone --depth 1 $RepoUrl $tmp
    if ($LASTEXITCODE -eq 0) {
      node (Join-Path $tmp "install.mjs")
      $exitCode = $LASTEXITCODE
    }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  exit $exitCode
  ```
- **macOS / Linux (Bash):**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```

### Cách 3 — Cài bằng Google Antigravity CLI (`agy plugin`) hoặc chép thủ công

Theo [hướng dẫn Build Plugins của Google Antigravity](https://antigravity.google/docs/build-plugins/), chạy từ thư mục gốc dự án:

```bash
agy plugin validate --strict ./plugin
agy plugin install ./plugin
agy plugin list
```

Hoặc chép thư mục `plugin/` vào `~/.gemini/config/plugins/context-monitor/` (dùng toàn máy) hoặc `.agents/plugins/context-monitor/` (chỉ dùng cho 1 dự án).

### Cách 4 — Cài riêng gói `.vsix` trên Antigravity IDE

1. Mở **Extensions → `...` → Install from VSIX...** trong Antigravity IDE.
2. Chọn `ide-extension/dist/context-monitor-ide.vsix`.
3. Chạy **Developer: Reload Window** (`Ctrl+Shift+P` trên Windows/Linux hoặc `Cmd+Shift+P` trên macOS).

### Mở widget sau khi cài

- Gõ **`/context`** trong bất kỳ cuộc trò chuyện nào trên Antigravity App (hoặc mở **`+` → Context Monitor** ở bảng bên), hoặc nhấn biểu tượng **Context Monitor** / Thanh trạng thái trên Antigravity IDE.

### Gỡ bỏ và xóa dữ liệu tùy chọn

Thao tác gỡ mặc định chỉ xóa mã nguồn đã cài và **bảo toàn** cấu hình cùng dữ liệu phiên cục bộ của bạn — kể cả dữ liệu `.state/` cũ nằm trong thư mục plugin từ phiên bản trước — để khi cài lại hoặc tiếp tục dùng bề mặt còn lại (App hoặc IDE) bạn không bị mất dữ liệu.

#### Quy tắc đường dẫn dữ liệu và các cờ gỡ bỏ

Context Monitor phân giải thư mục lưu trạng thái theo thứ tự ưu tiên cố định:

1. `CONTEXT_MONITOR_STATE_DIR` (khi bạn tự chỉ định), nếu không có thì
2. Biến của host `PLUGIN_DATA` hoặc `ANTIGRAVITY_PLUGIN_DATA` (thường là `~/.gemini/antigravity/plugin_data/context-monitor/` khi cài qua Marketplace / `agy plugin`), nếu không có thì
3. `~/.gemini/config/context-monitor-state/` (dùng chung cho bản cài App từ GitHub, Antigravity IDE và Terminal CLI).

| Chế độ / Cờ | Hành vi đã kiểm chứng |
|---|---|
| **Gỡ mặc định** *(không kèm `--remove-data`)* | Xóa plugin App đã cài và tiện ích Antigravity IDE mặc định (nếu có), đồng thời **giữ nguyên** các thư mục trạng thái bên ngoài. Nếu thư mục plugin đã cài vẫn còn dữ liệu `.state/` cũ (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, `conv/*.json`), lệnh gỡ sẽ chép sang thư mục trạng thái đã phân giải (hoặc thư mục anh em `<đích>.state-preserved` đối với đích tùy chỉnh không có override riêng) và đối chiếu SHA-256 từng tệp trước khi xóa thư mục plugin, giúp bản cài lại đọc được đầy đủ cấu hình và dữ liệu phiên. Khi có xung đột tệp với đích, khóa tệp hoặc lỗi sao lưu/sao chép, lệnh dừng với mã thoát khác `0`, giữ nguyên `.state/` gốc và báo rõ phần chưa hoàn tất. |
| **`--dry-run`** | Áp dụng **cùng quy tắc** kiểm tra quyền sở hữu, phạm vi đích tùy chỉnh, đường dẫn trạng thái đã phân giải và xung đột `.state/` cũ như khi gỡ thật, in ra các bước dự kiến (và bản sao hồ sơ nào còn giữ lại) mà không sửa bất kỳ tệp nào. |
| **`--remove-data`** | Chỉ xóa **một thư mục trạng thái duy nhất đã phân giải** thuộc bản cài đang nhắm tới (theo thứ tự 3 mức ở trên), cùng `.state/` cũ bên trong thư mục plugin bị gỡ. **Lưu ý về bản sao host/dùng chung còn lại:** Nếu trước đó bạn dùng song song cả Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) và bản GitHub/IDE/CLI (`~/.gemini/config/context-monitor-state/`), chạy `--remove-data` trong terminal thông thường sẽ xóa `~/.gemini/config/context-monitor-state/` và giữ nguyên `~/.gemini/antigravity/plugin_data/context-monitor/` (và ngược lại khi `PLUGIN_DATA` hoặc `ANTIGRAVITY_PLUGIN_DATA` được đặt). Lệnh sẽ in rõ đường dẫn bản sao còn lại để bạn tự quyết định xóa thêm nếu muốn. |
| **`--keep-prefs`** | Sao lưu tệp `prefs.json` mới nhất đọc được trong phạm vi bản cài sang `~/.gemini/config/context-monitor-prefs.backup.json` (hoặc cạnh thư mục đích/override tùy chỉnh), kiểm tra cả JSON hợp lệ lẫn SHA-256 từng byte sau khi ghi, và dừng với mã thoát khác `0` (không xóa bất kỳ tệp nào) nếu sao lưu thất bại. |
| **Đích tùy chỉnh** (`--target <thư-mục>`, `--ide-ext-dir <thư-mục>` hoặc bản `uninstall.mjs` cài ở thư mục tùy chỉnh) | Chỉ tác động lên đúng bản cài đó (chạy `--ide-ext-dir` không kèm `--target` sẽ không đụng vào plugin App mặc định). Lệnh **từ chối** `--remove-data` (mã thoát khác `0`, dừng trước khi tháo bản cài hay sửa dữ liệu) trừ khi `CONTEXT_MONITOR_STATE_DIR` được đặt tới một thư mục dành riêng có **đường dẫn thực sau phân giải** không trùng hoặc lồng với state dùng chung (`~/.gemini/config/context-monitor-state/`), host plugin-data (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), thư mục bảo vệ, symlink hay tệp của ứng dụng khác. |

#### Bản cài qua `node install.mjs` (GitHub / mã nguồn)

Trình gỡ cài đặt độc lập được chép sẵn trong `~/.gemini/config/plugins/context-monitor/` (chạy được ngay cả khi bạn đã xóa thư mục mã nguồn).

1. *(Tùy chọn)* Xem trước thao tác gỡ, kế hoạch bảo toàn `.state/` cũ và phạm vi xóa mà không sửa tệp nào:
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
2. Gỡ mặc định (xóa plugin App và tiện ích IDE mặc định; giữ nguyên dữ liệu cục bộ và di chuyển có kiểm chứng SHA-256 mọi dữ liệu `.state/` cũ):
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
3. *(Tùy chọn)* Xóa thêm thư mục trạng thái đã phân giải (thêm `--keep-prefs` để sao lưu và kiểm chứng SHA-256 `prefs.json` trước khi xóa):
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - Nếu bạn từng dùng cả Marketplace/`agy plugin` và muốn xóa nốt bản sao plugin-data còn lại, chỉ xóa đúng thư mục `~/.gemini/antigravity/plugin_data/context-monitor/` (không xóa thư mục cha `plugin_data/`).

**Kết quả mong đợi:** Với lệnh gỡ mặc định, thư mục `~/.gemini/config/plugins/context-monitor/` (và mục IDE mặc định nếu có) được gỡ sạch, dữ liệu cục bộ được giữ nguyên hoặc di chuyển kèm xác minh SHA-256 và lệnh kết thúc với mã `0`. Nếu gặp tệp bị khóa hoặc xung đột dữ liệu `.state/`, lệnh trả mã thoát khác `0`, giữ nguyên dữ liệu gốc/tệp sở hữu và báo rõ đường dẫn cần xử lý để bạn chạy lại.

#### Bản cài qua Marketplace / `agy plugin`

1. Gỡ plugin trong **Customizations > Installed** hoặc chạy `agy plugin uninstall context-monitor`.
2. *(Tùy chọn)* Nếu muốn xóa dữ liệu cục bộ thuộc Context Monitor, chỉ xóa đúng hai thư mục riêng của plugin này (không xóa thư mục cha `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Bản cài riêng `.vsix` trên IDE

1. Gỡ **Context Monitor — Meta Mind** trong bảng Extensions của IDE và tải lại cửa sổ.
2. *(Tùy chọn)* Xóa `~/.gemini/config/context-monitor-state/` nếu muốn xóa dữ liệu dùng chung giữa IDE và CLI (và xóa thêm `~/.gemini/antigravity/plugin_data/context-monitor/` nếu bạn cũng từng dùng bản Marketplace/`agy`).

---

## Chế độ Terminal CLI

Theo dõi ngữ cảnh trực tiếp trong **PowerShell, Windows Terminal, macOS Terminal/iTerm2 hoặc Linux/tmux** với **0 token AI**:

- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang vi
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang vi
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang vi
  ```
- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang vi
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang vi
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang vi
  ```

Hỗ trợ đầy đủ: `--watch` (`-w`), `--interval <1..60>`, `--oneline`, `--list`, `--conv <id>`, `--lang <mã>`, `--json` (đã ẩn thông tin nhạy cảm), `--no-color`.

---

## Tài liệu tham khảo

- **Tiếng Việt:** [Hướng dẫn sử dụng chi tiết, cơ chế hoạt động và xử lý lỗi](docs/vi/HUONG_DAN_CHI_TIET.md) · [Hướng dẫn phát hành GitHub và Marketplace (Song ngữ)](docs/GITHUB_RELEASE_GUIDE.md)
- **Tiếng Anh (Chính):** [Tài liệu chính tiếng Anh](README.md) · [Cơ chế hoạt động kỹ thuật](docs/HOW_IT_WORKS.md) · [Kiến trúc hệ thống](docs/ARCHITECTURE.md) · [Hợp đồng dữ liệu và schema](docs/DATA_CONTRACTS.md) · [Giới hạn nền tảng Antigravity](docs/PLATFORM_BOUNDARIES.md) · [Hướng dẫn xử lý lỗi](docs/TROUBLESHOOTING.md) · [Danh sách sẵn sàng Marketplace](docs/MARKETPLACE_READINESS.md) · [Lịch sử phiên bản](CHANGELOG.md)
- **13 ngôn ngữ bản địa khác (Giới thiệu + Hướng dẫn chi tiết):** [简体中文](docs/zh-CN/README.md) ([Hướng dẫn](docs/zh-CN/GUIDE.md)) · [繁體中文](docs/zh-TW/README.md) ([Hướng dẫn](docs/zh-TW/GUIDE.md)) · [日本語](docs/ja/README.md) ([Hướng dẫn](docs/ja/GUIDE.md)) · [한국어](docs/ko/README.md) ([Hướng dẫn](docs/ko/GUIDE.md)) · [Español](docs/es/README.md) ([Hướng dẫn](docs/es/GUIDE.md)) · [Français](docs/fr/README.md) ([Hướng dẫn](docs/fr/GUIDE.md)) · [Deutsch](docs/de/README.md) ([Hướng dẫn](docs/de/GUIDE.md)) · [Português](docs/pt/README.md) ([Hướng dẫn](docs/pt/GUIDE.md)) · [Italiano](docs/it/README.md) ([Hướng dẫn](docs/it/GUIDE.md)) · [Polski](docs/pl/README.md) ([Hướng dẫn](docs/pl/GUIDE.md)) · [Bahasa Indonesia](docs/id/README.md) ([Hướng dẫn](docs/id/GUIDE.md)) · [ไทย](docs/th/README.md) ([Hướng dẫn](docs/th/GUIDE.md)) · [हिन्दी](docs/hi/README.md) ([Hướng dẫn](docs/hi/GUIDE.md))

---

## Tác giả, giấy phép và thông báo pháp lý

- **Tác giả và đơn vị phát hành:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip>)
- **Giấy phép phần mềm:** [Giấy phép PolyForm Noncommercial 1.0.0](LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Đây là giấy phép phi thương mại (không phải giấy phép mã nguồn mở OSI).

| Mục đích sử dụng | Có được phép? |
|---|---|
| Dùng cá nhân, học tập, nghiên cứu, thử nghiệm và dự án phi lợi nhuận | **Có — Miễn phí** |
| Xem mã nguồn, báo lỗi và gửi đóng góp (Pull Request) | **Có** *(xem [Hướng dẫn đóng góp](CONTRIBUTING.md))* |
| Sử dụng, chỉnh sửa và phân phối lại cho mục đích phi thương mại (giữ nguyên `LICENSE`, `NOTICE`, `TRADEMARK.md` và `THIRD_PARTY_NOTICES.md`) | **Có** *(trong phạm vi điều khoản của [Giấy phép PolyForm Noncommercial 1.0.0](LICENSE))* |
| Kinh doanh, bán lại, đóng gói vào khóa học/dịch vụ thu phí, SaaS | **Không** — cần giấy phép thương mại bằng văn bản (<contact@metamind.vip>) |
| Dùng tên hoặc logo **Meta Mind** cho bản chỉnh sửa / fork không chính thức | **Không** *(xem [Quy định nhãn hiệu](TRADEMARK.md))* |

- **Bản quyền và thư viện bên thứ ba:** [Thông báo bản quyền và ghi nhận](NOTICE) · [Giấy phép mã nguồn mở bên thứ ba](THIRD_PARTY_NOTICES.md)
- **Chính sách và hỗ trợ:** [Chính sách quyền riêng tư](PRIVACY.md) · [Chính sách bảo mật](SECURITY.md) · [Quy định nhãn hiệu](TRADEMARK.md) · [Hướng dẫn hỗ trợ](SUPPORT.md)
- **Tuyên bố độc lập:** Đây là dự án cộng đồng độc lập của **Meta Mind**, không trực thuộc, không liên kết và không được Google LLC bảo trợ. Google và Google Antigravity là nhãn hiệu của Google LLC.
