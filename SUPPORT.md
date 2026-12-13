# Support — Context Monitor by Meta Mind

Need help installing, configuring, or troubleshooting **Context Monitor for Google Antigravity**?

## 1. Documentation and troubleshooting
- **Main guide (English):** [English README](README.md) · [Technical and multilingual guide](docs/HOW_IT_WORKS.md)
- **Troubleshooting (English):** [Troubleshooting guide](docs/TROUBLESHOOTING.md)
- **Vietnamese documentation:** [Hướng dẫn cài đặt nhanh (Tiếng Việt)](README.vi.md) · [Hướng dẫn chi tiết và xử lý lỗi](docs/vi/HUONG_DAN_CHI_TIET.md)
- **Platform boundaries:** [Platform boundaries and lessons learned](docs/PLATFORM_BOUNDARIES.md)

## 2. Quick diagnostic command
Before filing a bug report, run the local CLI check to confirm Node.js 18+ (for prebuilt runtime; Node.js 20+ for source builds) and local transcript access:

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline
  ```

## 3. Bug reports and feature or translation requests
- Use the repository's **GitHub Issues** tab with the **Bug Report** or **Feature Request / Localization** template.

## 4. Security vulnerabilities (private)
- Do not post security issues publicly. Follow the [Security policy](SECURITY.md) and email **<contact@metamind.vip>** directly.

## 5. Commercial licensing and brand inquiries
- Context Monitor is free for personal, educational, research, and other noncommercial use, modification, and redistribution under the [PolyForm Noncommercial License 1.0.0](LICENSE).
- For commercial licensing or Meta Mind brand permissions, contact **David Pham (Meta Mind)** at **<contact@metamind.vip>** (<https://metamind.vip>).
