# Hướng dẫn chi tiết, cơ chế hoạt động và xử lý lỗi — Context Monitor (`v3.4.2`)

[← Giới thiệu và cài đặt nhanh (Tiếng Việt)](../../README.vi.md) | [English (Technical and multilingual guide)](../HOW_IT_WORKS.md) | **Tiếng Việt**

Tài liệu này giải thích dễ hiểu và **chính xác về mặt kỹ thuật** cách **Context Monitor** hoạt động bên trong Google Antigravity, cách sử dụng hệ thống 15 ngôn ngữ, ý nghĩa từng con số trên giao diện, và cách xử lý các tình huống thường gặp.

---

## 1. Cách Context Monitor đọc và tính toán Token chính xác

Context Monitor **không nghe lén mạng**, **không can thiệp kết nối API** và **không gọi AI chạy ngầm**. Widget chỉ đọc các tệp nhật ký (`transcript.jsonl`) mà Google Antigravity tự ghi cục bộ trên máy của bạn:

1. **Phạm vi thư mục được phép đọc (kiểm soát nghiêm ngặt):**
   - Chỉ đọc trong đúng 3 thư mục nhật ký của Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Mọi đường dẫn đều được kiểm tra tệp đích thật qua `realpathSync`; mọi liên kết tắt (symlink / junction) trỏ ra ngoài 3 thư mục này đều bị từ chối.
2. **Đọc tăng dần tốc độ cao (Incremental Byte-Offset Parser):**
   - Khi cuộc trò chuyện dài tới hàng nghìn dòng (ví dụ 8,6 MB / 14.000 dòng), widget không đọc lại từ đầu mỗi 2 giây. Bộ phân tích ghi nhớ vị trí byte cuối cùng đã đọc (kèm dấu vân tay kích thước, thời gian sửa, inode và đoạn cuối tệp) và chỉ đọc phần dòng mới nối thêm (~4–6 ms).
3. **Công thức đo ngữ cảnh thực tế:**
   - Lấy bước `PLANNER_RESPONSE` hợp lệ gần nhất có ngữ cảnh > 0 (bỏ qua bước lỗi 0 token để thanh đo không bao giờ nhấp nháy về 0):
     - **Ngữ cảnh đang chiếm dụng:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Tỷ lệ Cache Hit:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Phần trăm đã dùng:** `(currentContextTokens / giới hạn hiệu lực) × 100%`
4. **Phân bổ hạng mục khớp tổng & xử lý `CHECKPOINT`:**
   - Phần cấu hình tĩnh (`Rules` tối đa 20 N, `Skills`, `Custom Agents`, `System Prompt`, `MCP`) giữ nguyên số đo thực tế từ dự án và cấu hình Antigravity của bạn.
   - Phần động (`Messages`, `MCP Tools`, `System Tools`, `Checkpoint Summary`, `Since Last Update`) được tính và cân chỉnh sao cho tổng toàn bộ hạng mục đang chiếm dụng luôn bằng chính xác từng token với `currentContextTokens`.
   - Khi bạn chạy nén `/compact` (tạo sự kiện `CHECKPOINT`), bộ đếm động được đặt lại từ đầu. Trước khi mô hình phản hồi lượt đầu tiên của chu kỳ mới, widget bật trạng thái chờ số đo sau nén (`awaitingPostCheckpoint`) để không phát cảnh báo giả từ số liệu cũ.

---

## 2. Giải thích từng vùng trên giao diện widget

<p align="center">
  <img src="../assets/widget-hero-showcase-vi.png" alt="Giao diện đầy đủ của Context Monitor bằng Tiếng Việt (Chế độ Tối và Sáng)" width="100%" />
</p>

### Vùng 1 — Môi trường & Thống kê cục bộ (`Môi trường`)
- **Logo Meta Mind & Chế độ cách ly:** Nhãn **`Độc lập phiên này`** xác nhận bảng bên đang khóa chặt vào đúng cửa sổ chat hiện tại, không bị cửa sổ khác làm nhiễu.
- **Nút chọn ngôn ngữ (`VI ▾` / `EN ▾`):** Bấm vào hoặc dùng phím mũi tên để đổi giữa `Tự động (theo Antigravity)` và 15 ngôn ngữ.
- **Thẻ `Orchestrator`:** Tự xuất hiện khi Antigravity dùng chế độ điều phối đa mô hình (`Planner → Executor`), cho biết số lượt chuyển giao và trần ngữ cảnh dùng chung.
- **Thẻ `Tiêu thụ trên máy (mọi dự án)` (7 ngày & 5 giờ):** Cộng dồn token thực tế từ tất cả dự án trên máy tính, có bảng `Phân bổ theo dự án & model`. *(Lưu ý minh bạch: đây là tổng đo cục bộ từ nhật ký phiên, không phải `%` hạn mức gói tài khoản Google AI.)*
- **2 công tắc tiện ích:**
  - `Hiện dòng token trong chat`: Hiển thị 1 dòng gọn trạng thái token ngay trong luồng chat (tốn `0` token AI).
  - `Tự mở bảng khi chat mới`: Tự động mở bảng bên ở Lượt 1 của mọi cuộc trò chuyện mới trên Antigravity App.

### Vùng 2 — Trung tâm Subagent & `/swarm` (`Swarm` / `Đội tác nhân`)
- Tự xuất hiện khi cuộc trò chuyện hiện tại có khởi chạy subagent hoặc `/swarm`.
- Đọc trực tiếp dữ liệu thật từ `.system_generated/swarm/members.json` và `.system_generated/subagents/*.json`.
- Hiển thị trạng thái thật (`Đang chạy` / `Đang chờ` / `Xong` / `Đã dừng`), vai trò, hoạt động hiện tại, model, số lượt, thời gian chạy, thanh ngữ cảnh của từng tác nhân con, và tổng token cả đội.
- **An toàn tuyệt đối:** Mọi subagent và worker `/swarm` đều được miễn trừ khỏi cảnh báo/tạm dừng ngưỡng của người dùng.

### Vùng 3 — Ngữ cảnh phiên hiện tại (`Ngữ cảnh phiên này`)
- **Thanh tỷ trọng đa màu & Dự báo tốc độ (`+X N/lượt · Còn ~N lượt chạm nén`):** Cho biết tốc độ tăng trung bình có lọc nhiễu (median-blended) và ước tính còn khoảng bao nhiêu lượt nữa sẽ chạm ngưỡng.
- **Ngưỡng & Hành động khi chạm ngưỡng (`Ngưỡng dừng / nhắc` & `Khi chạm ngưỡng`):**
  - Có thể đặt giới hạn riêng cho từng chat hoặc bấm **`Đặt làm mặc định phiên mới`** để áp dụng cho các chat mới.
  - Mặc định là **`Nhắc gọn & gợi ý /compact (không nén gốc)`** (nhắc gọn, không bao giờ khóa chat).
  - Tùy chọn **`Tạm dừng khi chạm ngưỡng`** chỉ tạm dừng vòng lặp công cụ nội bộ (`invocationNum >= 1`) đúng 1 lần mỗi chu kỳ checkpoint — không bao giờ chặn tin nhắn bạn gửi (`invocationNum === 0`).
- **3 thẻ KPI:** `Input mới` (token mới gửi), `Đọc cache` (token đọc từ bộ nhớ đệm + tỷ lệ `%` hiện tại & trung bình phiên `TB`), và `Output (phiên)` (tổng đầu ra + lượt cuối).
- **Nút `Copy /compact & tiếp tục` & `Compact /dừng`:**
  - Bấm **`Copy /compact & tiếp tục`** sẽ sao chép đúng 8 ký tự `/compact` (không dấu cách thừa) và kích hoạt cờ tiếp tục tự động 15 phút cho phiên này. Bạn chỉ cần dán (`Ctrl+V` trên Windows/Linux hoặc `⌘V` trên macOS) vào ô chat → nhấn `Enter` (chọn chip xanh `compact`) → nhấn `Enter` (gửi nén). Ngay khi Antigravity nén xong (`CHECKPOINT`), hook `Stop` sẽ tự động nhắc AI tiếp tục công việc đang dang dở.
  - Bấm **`Compact /dừng`** sẽ sao chép `/compact` và tắt cờ tự động làm tiếp (nén xong thì dừng chờ bạn).

### Vùng 4 — 8 ngăn chẩn đoán chuyên sâu

<p align="center">
  <img src="../assets/widget-diagnostics-expanded-vi.png" alt="Toàn bộ 8 ngăn chẩn đoán chuyên sâu bằng Tiếng Việt" width="460" />
</p>

1. **Top bước ngốn token nhất:** 5 bước làm phình ngữ cảnh mạnh nhất từ lần nén gần nhất (đọc tệp nào, chạy lệnh gì, sửa tệp nào).
2. **Công cụ MCP:** Danh sách các MCP server đang bật (`tải sẵn` hay `tải khi dùng`).
3. **Tệp bộ nhớ / Rules:** Từng tệp quy tắc (`GEMINI.md`, `AGENTS.md`, `.agents/rules/`) kèm dung lượng so với ngân sách 20 N token.
4. **Skills đã phát hiện:** Danh sách skill đã nạp siêu dữ liệu.
5. **Tác nhân tùy chỉnh:** Danh sách tác nhân tùy chỉnh.
6. **Lịch sử nén thật (Checkpoint):** Lịch sử các lần nén (`trước nén → sau nén`).
7. **Tăng trưởng theo lượt model:** Biểu đồ mức tăng ngữ cảnh qua các lượt gọi mô hình gần nhất.
8. **Lịch sử chạm ngưỡng phiên này:** Lịch sử các lần chạm ngưỡng của riêng cuộc trò chuyện này.

---

## 3. Hệ thống đa ngôn ngữ (15 ngôn ngữ)

- Toàn bộ 15 ngôn ngữ nằm trong `plugin/lib/i18n.mjs` (không phụ thuộc mạng hay gói cài đặt ngoài) và được dùng chung thống nhất giữa: **Bảng bên App**, **Thanh trạng thái và Sidebar IDE**, **Dòng token trong chat**, **Cảnh báo ngưỡng**, **Lời nhắc tự làm tiếp sau `/compact`**, **Lệnh `/context`**, **Nút Copy báo cáo**, và **Terminal CLI (`--lang`)**.
- Thứ tự ưu tiên chọn ngôn ngữ:
  1. Cờ `--lang <mã>` (nếu chạy Terminal CLI).
  2. Ngôn ngữ bạn chọn thủ công trong menu `EN ▾` / `VI ▾` (lưu tại `prefs.json`).
  3. Chế độ `Auto`: tự khớp theo ngôn ngữ giao diện của Antigravity App/IDE.
  4. Mặc định quay về **Tiếng Anh (`EN`)**.

---

## 4. Xử lý các lỗi thường gặp (Troubleshooting)

### 1. Sau khi cập nhật, bảng bên vẫn hiện bản cũ
- Antigravity giữ bộ đệm HTML của tab bảng bên khi tab đó đang mở.
- **Cách xử lý:** Bấm dấu **`×`** đóng tab **Context Monitor**, sau đó gõ `/context` (hoặc bấm `+` → **Context Monitor**) để nạp bản giao diện mới nhất.

### 2. macOS: MCP server hoặc hook báo lỗi `node: command not found`
- Ứng dụng giao diện trên macOS mở từ Finder/Dock/Spotlight chỉ có `PATH` tối giản (`/usr/bin:/bin:/usr/sbin:/sbin`), không chứa đường dẫn Homebrew, `nvm`, `fnm`, `volta`, `mise`, `asdf`.
- **Cách xử lý:** Luôn cài bằng `node install.mjs` (không chép thô bằng tay). Trình cài đặt sẽ tạo bộ khởi chạy `bin/run-node.sh` và gắn sẵn đường dẫn Node 18+ cho bản đã cài.

### 3. Antigravity IDE: Không thấy thanh trạng thái hoặc biểu tượng Sidebar sau khi cài
- **Cách 1:** Tải lại cửa sổ Antigravity IDE (`Ctrl+Shift+P` trên Windows/Linux, `Cmd+Shift+P` trên macOS → **Developer: Reload Window**).
- **Cách 2:** Kiểm tra **View → Appearance → Status Bar** đã bật chưa.
- **Cách 3 (cài `.vsix` thủ công):** Mở **Extensions → `...` → Install from VSIX...** và chọn `ide-extension/dist/context-monitor-ide.vsix`.

### 4. Mở lại bảng bên bằng nút `+ → Context Monitor` hiển thị nhầm chat khác
- Khi mở bằng nút `+`, Antigravity không truyền `conversationId` vào công cụ. Từ bản `v3.4.2`, widget nhận diện tình huống này (`bindingSource: 'fallback'`), không tự khóa cứng vào dự án khác mà hiện danh sách chat để bạn chọn đúng phiên trong 1 cú nhấp (hoặc gõ `/context` ngay trong ô chat để khóa tức thì).

### 5. Chat mới không tự mở bảng khi bạn thu nhỏ cửa sổ Antigravity
- Antigravity bỏ qua lệnh tự mở bảng bên trong lúc cửa sổ đang bị thu nhỏ xuống thanh tác vụ/Dock.
- Widget có cơ chế tự phục hồi (`panelConnectedAt`): tự thử mở lại theo chu kỳ giãn cách (`30s → 60s → 2m → 4m → 8m`, tối đa 8 lần). Nếu cuộc trò chuyện ngắn kết thúc hẳn trong lúc cửa sổ đang thu nhỏ hoặc đã hết 8 lượt thử, bạn chỉ cần gõ `/context` hoặc bấm `+ → Context Monitor`.

### 6. Kiểm tra nhanh bằng dòng lệnh khi cần báo lỗi
Chạy lệnh kiểm tra nhanh rồi đính kèm kết quả khi mở GitHub Issue (hoặc gửi email **<contact@metamind.vip>**):
```powershell
node -v
node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline
```

### 7. Gỡ bỏ và xóa dữ liệu tùy chọn
- **Gỡ mặc định** (`node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` trên PowerShell hoặc `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` trên Bash) xóa plugin App và tiện ích IDE mặc định nhưng **bảo toàn** dữ liệu cục bộ, bao gồm di chuyển kèm xác minh SHA-256 mọi dữ liệu `.state/` cũ sang thư mục trạng thái đã phân giải (dừng với mã thoát khác `0` và giữ nguyên bản gốc nếu có xung đột tệp, khóa tệp hoặc lỗi sao chép).
- **Xem trước (`--dry-run`)** chạy đúng cùng bộ kiểm tra sở hữu, phạm vi đích tùy chỉnh và xung đột `.state/` cũ mà không thay đổi tệp nào.
- **Xóa thư mục dữ liệu đã phân giải (`--remove-data`)** chỉ xóa một thư mục trạng thái duy nhất theo thứ tự `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/` (và `.state/` cũ trong thư mục plugin bị gỡ); nếu hồ sơ có thêm bản sao host/dùng chung khác, lệnh sẽ giữ nguyên và in rõ đường dẫn bản sao đó. Thêm `--keep-prefs` để sao lưu và đối chiếu SHA-256 `prefs.json` trước khi xóa.
- **Đích tùy chỉnh (`--target` / `--ide-ext-dir`)** chỉ tác động đúng bản cài đó và từ chối `--remove-data` trừ khi `CONTEXT_MONITOR_STATE_DIR` trỏ vào một thư mục riêng có đường dẫn thực sau phân giải không trùng hay lồng với state dùng chung hay host plugin-data của hồ sơ.
