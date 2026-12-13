# GitHub and Google Antigravity Marketplace release guide (`v3.4.2`)

This guide provides the repository publishing checklist for **Context Monitor (`v3.4.2`)**, covering public GitHub distribution under the [PolyForm Noncommercial License 1.0.0](../LICENSE) and optional submission to the Google Antigravity Marketplace per [Google Antigravity Build Plugins](https://antigravity.google/docs/build-plugins/).

*(Note: PolyForm Noncommercial 1.0.0 restricts commercial use and is not an OSI-approved open-source license. Passing local validation checks does not imply Marketplace approval — Marketplace review is a separate process initiated by the repository Owner.)*

*(Phần tóm tắt từng bước bằng Tiếng Việt nằm ở Mục 4 bên dưới.)*

---

## 1. Repository structure and file cleanliness

Before pushing to GitHub, verify that only clean, publishable files are staged:

| Included on GitHub | Excluded via `.gitignore` (never pushed) |
|---|---|
| `README.md` (primary English), `README.vi.md` (secondary Vietnamese), `CHANGELOG.md`, `SUPPORT.md` | `plugin/node_modules/` (build-time dev deps only; users install with zero `npm`) |
| `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, `TRADEMARK.md`, `PRIVACY.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` | `Report/` (local audit logs and verification captures) |
| `plugin/` (Google v1 `plugin.json`, pre-built `server/ui.html`, `server/mcp-server.bundle.mjs`, `lib/`, `hooks/`, `bin/`, `skills/`, `assets/`, `cli.mjs`, `README.md`, legal pack) | `.state/`, `*.tmp`, `*.log`, `scratch/` |
| `ide-extension/` (source, dedicated `ide-extension/README.md`, legal pack, and pre-built `dist/extension.cjs`, `dist/ui.html`, `dist/context-monitor-ide.vsix`) | `.env`, `.env.*`, `.vscode/`, `.idea/` |
| `docs/` (English and Vietnamese guides and 2× Retina `docs/assets/*.png` screenshots) | `.DS_Store`, `Thumbs.db`, `desktop.ini` |
| `.github/` (2-tier cross-OS CI workflow, issue forms, PR template), `install.mjs`, `uninstall.mjs`, `scripts/`, `tests/verify-all.mjs` | — |

> **Important:** Always push via **Git** (which enforces `.gitignore` automatically). Do not drag-and-drop a raw working folder onto the GitHub web UI without excluding `Report/` and `plugin/node_modules/`.

---

## 2. Step-by-step GitHub publishing (clean first push)

### Prerequisites

- **Git** installed locally.
- **Node.js 20+** for running contributor verification, `npm ci`, and `npm run build` (prebuilt end-user runtime requires Node.js 18+).
- *(Optional)* **Google Antigravity CLI (`agy`)** for running official strict plugin validation locally.

### Step A — Create an empty GitHub repository

1. On GitHub, create a new repository under your account or organization.
2. Leave **Add a README**, **Add .gitignore**, and **Choose a license** **unchecked** (this repository already includes all documentation, `.gitignore`, license, legal notices, and CI files).
3. Copy the HTTPS URL of your new repository (`https://github.com/OWNER/REPO.git`).

### Step B — Optional repository URL metadata

Both `README.md` and `README.vi.md` already work out of the box from a cloned checkout or extracted release archive (with no placeholder tokens required).

*(Optional, recommended before Marketplace submission)* Add `"repository": "https://github.com/OWNER/REPO"` to `plugin/plugin.json` (the official Google v1 schema accepts `"repository"` as an `https://` string). Because `ide-extension/dist/context-monitor-ide.vsix` packages `ide-extension/README.md`, editing `plugin/plugin.json` alone does not require rebuilding the VSIX, though running the verification gate below confirms zero drift.

### Step C — Run the local verification gate

From the root of your local repository checkout:

```bash
# 1. Run the full automated regression suite
node tests/verify-all.mjs

# 2. Run the local Node fallback schema, skill, MCP, hook, and legal parity validator
node scripts/validate-plugin-fallback.mjs

# 3. Run the official Antigravity CLI strict validator (when agy is installed)
agy plugin validate --strict plugin
```

**Expected result:** All three commands exit with code `0` (`0` failed suites, `0` warnings).

### Step D — Initialize Git, inspect staged files, and push

From the root of your repository checkout:

```bash
git init -b main
git add .

# Verify zero ignored or private files (no Report/, no node_modules/, no .state/) are staged:
git status --short

git commit -m "chore(release): initial public release v3.4.2"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

### Step E — Verify GitHub Actions CI before tagging or creating a Release

1. Open the **Actions** tab on GitHub and wait for **Cross-Platform Verification (Windows, macOS, Linux)** to pass on the `main` commit before creating any tag or GitHub Release:
   - **`runtime-zero-npm` (9 jobs: `windows-latest`, `macos-latest`, `ubuntu-latest` × `Node 18 / 20 / 22`):** Verifies zero-`npm` prebuilt bundle install, CLI, state-safe custom uninstall with sentinel hash checks, and local fallback schema validation.
   - **`build-and-regression` (6 jobs: `windows-latest`, `macos-latest`, `ubuntu-latest` × `Node 20 / 22`):** Verifies `npm ci`, `npm audit --omit=dev --package-lock-only` (`0` vulnerabilities), full `tests/verify-all.mjs` regression suite, clean source rebuild with `git diff --exit-code` byte-for-byte parity, and local fallback validation.
2. Only after all 15 CI jobs pass, tag and push `v3.4.2`:
   ```bash
   git tag -a v3.4.2 -m "Context Monitor v3.4.2 — Initial public release"
   git push origin v3.4.2
   ```
3. In **GitHub → Releases → Draft a new release**, select tag `v3.4.2`, paste the `v3.4.2` notes from the [Release changelog](../CHANGELOG.md), and attach `ide-extension/dist/context-monitor-ide.vsix` so Antigravity IDE users can also download the standalone `.vsix` directly.

### Step F — Recommended GitHub repository security settings

In **GitHub → Settings**:
- Enable **Branch protection** on `main` (require pull requests and passing CI status checks).
- Enable **Secret scanning** and **Push protection** (Settings → Code security).
- Enable **2FA** on all maintainer accounts.
- Add repository topics: `google-antigravity`, `antigravity-plugin`, `mcp-app`, `mcp`, `context-window`, `token-monitor`, `multilingual`.

---

## 3. Submitting to the Google Antigravity Marketplace (optional)

Per [Google Antigravity Build Plugins — Publish to the Antigravity Marketplace](https://antigravity.google/docs/build-plugins/#publish-to-the-antigravity-marketplace):
1. Confirm `plugin/plugin.json` includes all required manifest fields (`$schema`, `name`, `displayName`, `version`, `description`, `logo`, `suggestedPrompts`, `author`, `homepage`, `license`, `keywords`, and `repository` once public).
2. Run `agy plugin validate --strict ./plugin` locally on the exact distribution directory and confirm `0` errors and `0` warnings.
3. Submit the public repository / `plugin/` bundle via the [Antigravity Marketplace partner intake form](https://forms.gle/2EX5RFYPoJe1UgxR9).
4. Approval is subject to Google's Marketplace review. Only after approval should you add `antigravity://plugin/...` deep links or `agy plugin install context-monitor@antigravity-plugins-partners` instructions to `README.md`.

---

## 4. Tóm tắt nhanh các bước đưa lên GitHub (Tiếng Việt)

1. **Tạo kho (repository) trống trên GitHub** — không tích chọn thêm README, `.gitignore` hay License (vì dự án đã chuẩn bị đầy đủ).
2. *(Tùy chọn)* Thêm `"repository": "https://github.com/OWNER/REPO"` vào `plugin/plugin.json` sau khi có URL kho chính thức.
3. **Chạy kiểm tra cục bộ từ thư mục gốc của kho:**
   ```bash
   node tests/verify-all.mjs
   node scripts/validate-plugin-fallback.mjs
   agy plugin validate --strict plugin
   ```
4. **Đẩy mã bằng Git (tự động loại `Report/` và `plugin/node_modules/` theo `.gitignore`):**
   ```bash
   git init -b main
   git add .
   git status --short
   git commit -m "chore(release): initial public release v3.4.2"
   git remote add origin https://github.com/OWNER/REPO.git
   git push -u origin main
   ```
5. **Chờ toàn bộ 15 job trong tab Actions trên GitHub báo xanh** (`runtime-zero-npm`: 9 job trên Node 18/20/22 và `build-and-regression`: 6 job trên Node 20/22), sau đó mới tạo **Tag và Release `v3.4.2`** (đính kèm tệp `ide-extension/dist/context-monitor-ide.vsix`).
6. **Bật bảo mật kho GitHub:** Bảo vệ nhánh `main`, bật Secret Scanning, Push Protection và xác thực 2 lớp (2FA).
7. *(Tùy chọn)* Khi muốn đăng ký **Google Antigravity Marketplace**, gửi biểu mẫu chính thức tại [Antigravity Marketplace partner intake form](https://forms.gle/2EX5RFYPoJe1UgxR9) (quy trình duyệt thuộc một bước riêng sau khi phát hành trên GitHub).
