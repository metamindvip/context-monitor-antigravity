# Context Monitor untuk Google Antigravity (`v3.5.0`) — oleh Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | **Bahasa Indonesia** | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Versi](https://img.shields.io/badge/versi-3.5.0-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![Bahasa](https://img.shields.io/badge/bahasa-15%20paket%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![Platform](https://img.shields.io/badge/platform-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](../HOW_IT_WORKS.md)
[![Privasi](https://img.shields.io/badge/privasi-lokal%20saja%20%C2%B7%200%20telemetri-16794b)](../../PRIVACY.md)
[![Lisensi](https://img.shields.io/badge/lisensi-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Penulis:** David Pham · **Merek:** [Meta Mind](https://metamind.vip) · **Email:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **Lisensi:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Pemantau telemetri **jendela konteks**, **prompt cache**, dan token **`/swarm`** yang bekerja **secara real-time**, mendukung **15 bahasa**, **tanpa `npm install`**, dan berjalan **100% lokal (nol telemetri)** untuk **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, dan **Terminal CLI** di Windows, macOS, serta Linux.

[Panduan Lengkap & Pemecahan Masalah](./GUIDE.md) · [Panduan Teknis (EN)](../HOW_IT_WORKS.md) · [Arsitektur](../ARCHITECTURE.md) · [Batasan Platform](../PLATFORM_BOUNDARIES.md) · [Privasi](../../PRIVACY.md) · [Keamanan](../../SECURITY.md) · [Lisensi](../../LICENSE)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor untuk Google Antigravity — Tampilan penuh Side Panel tanpa potongan pada tema Gelap dan Terang" width="100%" />
</p>
<p align="center">
  <em>Tampilan penuh 2× Retina tanpa potongan yang dirender langsung dari <code>plugin/server/ui.html</code> — lihat tangkapan layar resolusi penuh: <a href="../assets/widget-full-dark.png">Tema Gelap</a> · <a href="../assets/widget-full-light.png">Tema Terang</a> · <a href="../assets/widget-diagnostics-expanded.png">Diagnostik Terbuka Penuh</a>.</em>
</p>

---

## Satu mesin inti untuk 4 permukaan

Context Monitor dikirim dalam bentuk bundel siap pakai tanpa dependensi eksternal. Seluruh permukaan berbagi satu mesin analitik (`lib/analyzer.mjs`), kamus 15 bahasa (`lib/i18n.mjs`), antarmuka satu file (`ui.html`), dan penyimpanan status lokal terpadu:

| Permukaan | Fitur utama yang didapat | Biaya token AI |
|---|---|---|
| **Antigravity App** | Side Panel interaktif (`aux_pane`) dan MCP App Global Sidebar (`context-monitor_cm`), Buka Otomatis pada Giliran 1 dengan pemulihan jendela yang diminimalkan, baris status token opsional di dalam chat, tombol `Salin /compact & lanjut`, serta perintah garis miring `/context`. | **`0` token** untuk pembaruan UI tiap 2 detik dan baris status dalam chat |
| **Antigravity IDE** | Ekstensi IDE asli (format folder terurai maupun `.vsix` mandiri): Status Bar yang selalu aktif (`64.1% · 328.4K/512K` dengan sorotan peringatan dan bahaya), Sidebar Panel multibahasa, pencocokan URI Remote SSH/WSL, dan dukungan Restricted Mode. | **`0` token** |
| **Antigravity CLI (`agy`)** | Alat hanya-baca `open_context_monitor` dengan pembatasan kapabilitas SEP-1865 (menyembunyikan dan menolak alat mutasi khusus aplikasi UI pada klien berbasis teks), skill `/context`, dan lifecycle hook. | Ringkasan minimal 10 kunci numerik hanya saat dipanggil |
| **Terminal CLI (`cli.mjs`)** | Dasbor langsung dan pemantau mandiri (`--watch`, `--oneline`, `--list`, `--json`) untuk PowerShell, Windows Terminal, macOS Terminal/iTerm2, dan Linux/tmux. | **`0` token** |

---

## Fitur unggulan

- **Telemetri token real-time akurat dengan parser offset-byte inkremental:** Membaca `input_tokens`, `cache_read_tokens`, `output_tokens`, dan catatan `CHECKPOINT` langsung dari `transcript.jsonl` lokal milik Antigravity. Proses MCP dan IDE yang berjalan terus-menerus hanya mem-parsing byte baru yang ditambahkan di akhir file (`~4.1–6.4 ms` pada log uji sintetis 8,6 MB / 14.000 baris).
- **15 bahasa dengan sinkronisasi lokal otomatis:** Default di mode `Auto` (sinkron dengan bahasa UI Antigravity App/IDE dan kembali ke **Bahasa Inggris** jika belum tersedia), dilengkapi pemilih bahasa WAI-ARIA (`EN ▾` / `ID ▾`) yang ramah keyboard. Menggunakan satuan `K / M / B` secara internasional (termasuk Bahasa Indonesia) dan `N / Tr / Tỷ` untuk Bahasa Vietnam.
- **Rincian kategori tepat-jumlah dan logika `CHECKPOINT`:** Menampilkan bilah progres bertumpuk multiwarna beserta legenda tepat-jumlah (`Pesan`, `Alat MCP`, `Alat Sistem`, `Ringkasan Checkpoint`, `Prompt Sistem`, `Skills`, `Agen Kustom`, `File Memori / Rules`, `Sejak pembaruan terakhir`, `Cadangan pemadatan 8%`, `Ruang kosong`) yang mereset penghitung dinamis secara bersih saat `CHECKPOINT` terjadi.
- **Pusat kendali Subagent & `/swarm` langsung:** Membaca `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, serta transkrip agen anak — menampilkan status nyata (`Berjalan` / `Menunggu` / `Selesai` / `Berhenti`), bilah konteks tiap agen, progres tugas aktif, total token gabungan tim, serta pengecualian penuh agar worker latar belakang tidak pernah dihentikan oleh batas ambang pengguna.
- **Deteksi model universal dan Orchestrator:** Menormalisasi ID model (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude`, serta model masa depan) dengan batas jendela terkalibrasi (`512K`, `1M`, `400K`, `200K`), perluasan batas adaptif (`> 1.18×`), dan pelacakan alih tugas **Orchestrator** (`Planner → Executor`).
- **Rangkaian diagnostik mendalam:** Perkiraan laju konsumsi (`~N giliran ke batas`), **Langkah paling boros token** beserta label file atau perintah penyebabnya, **Kesehatan Prompt Cache** dan deteksi penurunan cache, **Penggunaan lokal 5 jam / 7 hari** (berdasarkan Proyek dan Model), serta **Inspektor Lingkungan** (Server MCP, anggaran Rules, Skills, Agen Kustom, Riwayat Checkpoint, Pertumbuhan per Giliran, Riwayat Batas).
- **Buka otomatis Giliran 1 dengan pemulihan jendela diminimalkan:** Membuka Side Panel secara senyap pada Giliran 1 setiap chat root baru di Antigravity App (otomatis melewati IDE, CLI, subagent, worker `/swarm`, dan pemanggilan eksplisit `/context`). Jika jendela diminimalkan saat Giliran 1, mekanisme pemulihan mencoba kembali secara bertahap hingga 8 kali lalu berhenti permanen setelah panel berhasil terbuka sehingga penutupan manual (`×`) selalu dihormati.
- **`Salin /compact & lanjut` cerdas dengan hook `Stop`:** Menyalin tepat `/compact` (8 karakter, **tanpa spasi di akhir**) sehingga saat ditempel ke kotak chat langsung memunculkan chip perintah biru asli Antigravity (`Enter` → `Enter` untuk pemadatan `CHECKPOINT` asli), sekaligus mengaktifkan flag satu-kali selama 15 menit per sesi agar hook `Stop` otomatis meminta AI melanjutkan pekerjaan tepat setelah pemadatan selesai.
- **Isolasi per jendela dan per percakapan:** Setiap jendela chat yang terbuka mempertahankan penguncian panel mandiri (`🔒 Chat ini`), preferensi khusus per chat, status `conv/<id>.json` terpisah, dan penguncian file lintas proses (`withStateLock`). Saat dibuka manual lewat `+ → Context Monitor` tanpa ID chat (`bindingSource: 'fallback'`), UI beralih ke `Ikuti otomatis chat terbaru` alih-alih mengunci secara keliru ke proyek lain.
- **Tema Gelap, Terang, dan Kontras Tinggi berstandar WCAG-AA:** Sinkron dengan tema host, mempertahankan rasio kontras `>= 4.5:1` pada mode Gelap, Terang, High Contrast, dan Forced Colors, serta tetap rapi pada Side Panel sempit `220–360px` tanpa guliran horizontal.

---

## Cara kerja Context Monitor

Context Monitor bekerja sepenuhnya di perangkat lokal Anda dengan pemisahan ketat antara analitik hanya-baca dan penyimpanan status minimal di sisi host. Untuk pembahasan mendalam mengenai alur kerja, penjelasan 4 zona UI, dan pemecahan masalah, baca [Panduan Lengkap Bahasa Indonesia](./GUIDE.md), [Panduan Teknis Bahasa Inggris](../HOW_IT_WORKS.md), [Ringkasan Arsitektur](../ARCHITECTURE.md), dan [Kontrak Data & Skema](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Jendela Chat & Subagent / Swarm"]
    PANEL["Side Panel App / Sidebar IDE / Terminal CLI"]
  end

  subgraph Brain["File Brain & Workspace Lokal (Hanya-Baca)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, konfigurasi MCP"]
  end

  subgraph Plugin["Mesin Context Monitor (Lokal Saja · Nol Telemetri)"]
    AN["lib/analyzer.mjs\n(Parser Inkremental Hanya-Baca + i18n 15 Bahasa)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP Ketat · Allowlist 10 Kunci Model)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Status Terpadu ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Event Siklus Hidup" --> HK
  PANEL <-- "JSON-RPC / Jembatan Webview (0 token AI)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Hanya-Baca (Terkungkung realpathSync)" --> TR & SW & ENV
  HK -- "Penulisan Atomik Terkunci" --> ST
  MCP -- "Hanya Preferensi / Guard / Compact-Continue" --> ST
```

### Ringkasan 5 mekanisme inti

1. **Pengukuran konteks presisi (`PLANNER_RESPONSE`):**
   - Antigravity menulis tiap giliran model ke transkrip JSONL lokal di bawah `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, atau `~/.gemini/antigravity-cli/brain/`. Setiap jalur kandidat diverifikasi pada **file target akhir** menggunakan `realpathSync` agar selalu berada di dalam ketiga direktori tersebut (symlink atau junction yang keluar langsung ditolak).
   - Okupansi jendela konteks aktif diambil langsung dari langkah `PLANNER_RESPONSE` terbaru yang bernilai positif:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` bersifat 100% hanya-baca: polling UI tiap 2 detik (8 detik saat di latar belakang) melakukan **nol penulisan disk** dan **nol panggilan LLM**.
2. **Rincian tepat-jumlah dan kesadaran siklus `CHECKPOINT`:**
   - Overhead statis (`Rules` diukur 1:1 hingga batas anggaran `20K` Antigravity, `Skills`, `Agen Kustom`, `Prompt Sistem`, dan skema `MCP`) tidak diskalakan.
   - Kategori percakapan dinamis (`Pesan`, `Alat MCP`, `Alat Sistem`, `Ringkasan Checkpoint`, dan `Sejak pembaruan terakhir`) disesuaikan secara proporsional agar jumlah seluruh baris aktif sama persis hingga bilangan bulat dengan `currentContextTokens`.
   - Saat pemadatan asli `CHECKPOINT` berlangsung, akumulator dinamis direset dan flag `awaitingPostCheckpoint` menahan peringatan ambang hingga pengukuran positif pertama pada siklus baru tiba.
3. **`Salin /compact & lanjut` yang kompatibel dengan komposer Antigravity:**
   - Komposer Antigravity hanya memicu pemadatan `CHECKPOINT` asli bila `/compact` dipilih dari chip perintah bawaan (menempel `/compact ` dengan spasi di belakang atau `/compact <instruksi>` akan terkirim sebagai teks biasa tanpa memadatkan konteks).
   - Mengklik **`Salin /compact & lanjut`** menyalin tepat **`/compact`** (8 karakter tanpa spasi akhir) sehingga menempel (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) langsung memicu pemadatan asli, sementara alat khusus aplikasi `app_set_compact_continue` mengaktifkan flag satu-kali selama 15 menit pada `conv/<id>.json`. Saat `CHECKPOINT` selesai dan hook `Stop` dipicu, `hooks/track-context.mjs` mengonsumsi flag secara atomik dan mengembalikan instruksi lanjutan dalam bahasa aktif Anda.
4. **Penjaga ambang batas tanpa mengunci pengguna dan aman bagi agen anak:**
   - Mode default (`auto_compact`) menyisipkan pengingat ringkas tanpa pernah mengunci chat.
   - Mode opsional `pause_at_limit` hanya menjeda loop alat internal (`invocationNum >= 1`) maksimal 1 kali per siklus checkpoint — **tidak pernah** memblokir pesan Anda sendiri (`invocationNum === 0`) dan **selalu** mengecualikan subagent maupun worker `/swarm`.
5. **Diagnostik mendalam dan Inspektor Lingkungan (8 laci dalam satu klik):**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Tampilan 8 laci diagnostik mendalam dan Inspektor Lingkungan terbuka penuh" width="480" />
</p>

---

## Sistem multibahasa (15 bahasa)

Context Monitor membundel **15 paket bahasa tanpa dependensi eksternal** di dalam `plugin/lib/i18n.mjs`, dengan sinkronisasi lokal host otomatis dan fallback ke Bahasa Inggris:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Pemilih 15 bahasa dan lokalisasi langsung dalam Bahasa Inggris, Vietnam, dan Jepang" width="100%" />
</p>

- **Mode `Auto` sebagai default (`language: "auto"`):** Mendeteksi bahasa aktif dari Antigravity App (`hostContext.locale`) atau Antigravity IDE (`vscode.env.language`), menormalisasi tag BCP-47 (misalnya `id-ID` → `id`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`), dan kembali ke **English (`EN`)** jika lokal belum dipetakan.
- **Penggantian bahasa manual 1 klik (`ID ▾` / `EN ▾` di header):** Menu WAI-ARIA `role="listbox"` yang mendukung navigasi keyboard penuh (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`), tersimpan di `prefs.json`, dan tersinkronisasi dua arah antara **Antigravity App**, **Antigravity IDE**, serta **Terminal CLI**.
- **Lokalisasi lintas permukaan dan format satuan angka:** Seluruh permukaan (Side Panel, Status Bar & tooltip IDE, baris token dalam chat, peringatan batas, prompt lanjut `/compact`, ringkasan `/context`, **Salin laporan**, dan `cli.mjs --lang`) memakai kamus yang sama. Satuan internasional **`K / M / B`** dengan desimal `.` digunakan pada 14 bahasa termasuk Bahasa Indonesia (`328.4K`, `1.48M`, `64.1%`), sedangkan Bahasa Vietnam memakai **`N / Tr / Tỷ`** dengan desimal `,`.

| Kode | Nama asli | Lokal (`Intl`) | Satuan token | Kode | Nama asli | Lokal (`Intl`) | Satuan token |
|---|---|---|---|---|---|---|---|
| `EN` | English *(default)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | **Bahasa Indonesia** | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Batasan platform dan privasi

Context Monitor mematuhi batasan teknis Google Antigravity secara transparan (baca [Batasan Platform & Pelajaran Teknis](../PLATFORM_BOUNDARIES.md) serta [Kebijakan Privasi](../../PRIVACY.md)):

| Kemampuan | Status | Perilaku teknis sebenarnya |
|---|---|---|
| Token konteks real-time, cache hit, output, `/swarm`, dan subagent | **Didukung penuh** | Dibaca langsung dari file lokal `transcript.jsonl`, `swarm/members.json`, dan `subagents/*.json` milik Antigravity. |
| Total token bergulir lokal 5 jam dan 7 hari (per Proyek & Model) | **Didukung penuh** | Diagregasi secara lokal dari transkrip sesi yang tersimpan di perangkat Anda. |
| `% Kuota Mingguan / 5 Jam` resmi akun Google AI | **Tidak diklaim** | Data privat milik Google; Antigravity tidak menyediakan API publik. Context Monitor tidak pernah memeriksa endpoint host tidak terdokumentasi — cek indikator **Usage** bawaan Antigravity untuk persentase kuota akun. |
| Memicu pemadatan asli `CHECKPOINT` secara programatik dari tombol atau hook | **Tidak tersedia di App** | Telah diverifikasi pada Antigravity App: baik `app.sendMessage('/compact')` maupun sidecar tidak dapat memicu pemadatan asli. Sebagai gantinya, **`Salin /compact & lanjut`** menyalin tepat `/compact` untuk 2 ketukan pemadatan asli (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) lalu memanfaatkan hook `Stop` untuk melanjutkan tugas secara otomatis. |
| Lalu lintas internet keluar, telemetri, atau analitik | **Nol (`0`)** | Tanpa endpoint jarak jauh; `_meta.ui.csp` mendeklarasikan daftar kosong (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), CSP mandiri SHA-256 saat build, serta Zod `jitless: true` (`0` pelanggaran CSP terverifikasi di Chrome). |
| Minimisasi privasi yang terlihat oleh model (`open_context_monitor`) | **Ditegakkan ketat** | Hanya mengembalikan daftar izin ketat 10 kunci numerik ke LLM — mengecualikan judul chat, teks prompt mentah, jalur direktori lokal, nama host, perintah/URL MCP, dan percakapan lainnya. |
| Mengubah `~/.gemini/config/config.json` | **Tidak pernah** | Antigravity mendeteksi `~/.gemini/config/plugins/context-monitor/` secara otomatis; Context Monitor hanya membaca `config.json` untuk mendeteksi plugin yang dinonaktifkan. |

---

## Instalasi dan penghapusan

### Prasyarat

- **Pengguna akhir (runtime siap pakai tanpa `npm`):** Google Antigravity dan **Node.js 18+** (`node -v`). Tidak memerlukan `npm install` maupun perkakas kompilasi.
- **Kontributor yang membangun dari kode sumber:** **Node.js 20+** (wajib karena `@modelcontextprotocol/ext-apps@1.7.5` mensyaratkan `engines.node >= 20`) dan `npm`.

Periksa versi Node.js Anda terlebih dahulu:

```bash
node -v
```

**Hasil yang diharapkan:** Menampilkan `v18.x.x` atau lebih baru (misalnya `v20.20.2` atau `v22.24.0`).

### Opsi 1 — Instal dari repositori hasil klon atau arsip yang diekstrak (direkomendasikan)

Prosedur ini langsung berjalan pada folder hasil `git clone` maupun ekstraksi ZIP/tarball rilis GitHub, termasuk jalur folder yang mengandung spasi.

1. Buka terminal dan masuk ke direktori akar repositori:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Opsional)* Pratinjau seluruh langkah instalasi tanpa mengubah file apa pun:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Jalankan installer tanpa `npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Hasil yang diharapkan:** Installer memvalidasi direktori tujuan dan `extensions.json` milik IDE, menyiapkan serta memverifikasi bundel di staging (file wajib tidak kosong, sintaks JS valid, pengujian langsung MCP stdio `initialize` + kontrak `tools/list` untuk mode teks `1` alat dan mode MCP Apps UI `5` alat, serta kesamaan isi `resources/read` terhadap `server/ui.html` staging) sebelum menukarnya secara atomik ke `~/.gemini/config/plugins/context-monitor/`. Jika **Antigravity IDE** terdeteksi, ekstensi IDE turut dipasang (dengan rollback otomatis untuk App, IDE, dan registri bila pendaftaran IDE gagal), lalu menampilkan `[install] SUCCESS! Context Monitor is ready.` dengan kode keluar `0`.

**Flag opsional `install.mjs`:**
- `--dry-run`: Memvalidasi kepemilikan target dan `extensions.json` IDE tanpa menulis file.
- `--skip-refresh`: Melewati notifikasi loopback lokal `RefreshMcpServers`.
- `--skip-ide`: Hanya memasang plugin Antigravity App/CLI.
- `--target <path>`: Memasang ke direktori kosong atau instalasi Context Monitor yang sudah ada.
- `--ide-ext-dir <path>`: Memasang ekstensi IDE ke direktori ekstensi tertentu.

### Opsi 2 — Instal langsung dari GitHub (klon dan pasang satu langkah)

Mengkloning repositori resmi ke direktori sementara, menjalankan installer tanpa `npm`, lalu membersihkan folder sementara secara otomatis:

- **macOS / Linux (Bash):**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```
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

### Opsi 3 — Instal dengan Antigravity CLI (`agy plugin`) atau salin manual

Mengikuti [panduan Google Antigravity Build Plugins](https://antigravity.google/docs/build-plugins/), jalankan dari direktori akar repositori:

```bash
# Validasi ketat terhadap skema plugin Google Antigravity lokal
agy plugin validate --strict ./plugin

# Pasang bundel plugin melalui Antigravity CLI resmi
agy plugin install ./plugin

# Verifikasi instalasi
agy plugin list
```

> **Catatan penting tentang validasi:** Lolos pemeriksaan validator ketat lokal (`agy plugin validate --strict ./plugin`) hanya memverifikasi kepatuhan struktur dan skema plugin secara lokal — hal ini **tidak** berarti atau menyiratkan persetujuan, peninjauan resmi, maupun pendaftaran pada Google Antigravity Marketplace.

Sebagai alternatif, salin folder `plugin/` secara manual ke:
- **Global (semua workspace):** `~/.gemini/config/plugins/context-monitor/`
- **Khusus workspace (satu proyek):** `.agents/plugins/context-monitor/`

*(Instalasi langsung lewat `agy plugin` atau salin manual menjalankan `"command": "node"` dari `plugin/mcp_config.json`, sehingga Node.js 18+ harus tersedia di `PATH`. Lifecycle hook sudah menyertakan peluncur `bin/run-node.cmd` dan `bin/run-node.sh` secara otomatis.)*

### Opsi 4 — Instal ekstensi mandiri Antigravity IDE `.vsix`

1. Di Antigravity IDE, buka **Extensions → `...` → Install from VSIX...**.
2. Pilih file `ide-extension/dist/context-monitor-ide.vsix`.
3. Jalankan **Developer: Reload Window** (`Ctrl+Shift+P` di Windows/Linux atau `Cmd+Shift+P` di macOS).

### Membuka Context Monitor setelah instalasi

- Ketik **`/context`** di chat Antigravity mana saja (atau klik **`+` → Context Monitor** di Side Panel), atau klik ikon **Context Monitor** / indikator Status Bar di Antigravity IDE.
- Preferensi tersimpan di direktori status milik plugin (`~/.gemini/antigravity/plugin_data/context-monitor/` untuk instalasi Marketplace/`agy` atau `~/.gemini/config/context-monitor-state/` untuk instalasi App GitHub, IDE, dan Terminal CLI), dengan sinkronisasi dua arah untuk `prefs.json`.

### Penghapusan instalasi dan penghapusan data opsional

Penghapusan default hanya menghapus kode plugin yang terpasang sambil **mempertahankan** preferensi dan data sesi Anda — termasuk data `.state/` lawas yang mungkin berada di dalam folder plugin versi lama — sehingga pemasangan ulang atau penggunaan permukaan lain (App atau IDE) tidak kehilangan pengaturan Anda.

#### Urutan prioritas jalur status dan perilaku flag uninstall

Context Monitor menentukan direktori status aktifnya berdasarkan urutan prioritas berikut:

1. `CONTEXT_MONITOR_STATE_DIR` (jika diatur secara eksplisit), jika tidak ada maka
2. `PLUGIN_DATA` atau `ANTIGRAVITY_PLUGIN_DATA` dari host (umumnya `~/.gemini/antigravity/plugin_data/context-monitor/` untuk instalasi Marketplace / `agy plugin`), jika tidak ada maka
3. `~/.gemini/config/context-monitor-state/` (dipakai bersama oleh instalasi App GitHub, Antigravity IDE, dan Terminal CLI).

| Mode atau flag | Perilaku terverifikasi |
|---|---|
| **Uninstall default** *(tanpa `--remove-data`)* | Menghapus plugin App yang terpasang dan ekstensi Antigravity IDE default yang terdeteksi sambil **mempertahankan** direktori status eksternal. Jika folder plugin yang terpasang masih menyimpan file `.state/` lawas (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, atau `conv/*.json`), uninstaller menyalinnya ke direktori status yang teresolusi (atau folder saudara `<target>.state-preserved` untuk target kustom tanpa override khusus) dan memverifikasi hash SHA-256 setiap file sebelum menghapus folder plugin, sehingga pemasangan ulang tetap membaca preferensi serta riwayat sesi Anda. Jika terjadi konflik dengan file berbeda di tujuan, kesalahan penyalinan/pencadangan, atau file sedang terkunci, uninstall keluar dengan kode non-nol, menjaga `.state/` asli tetap utuh, dan melaporkan bagian yang belum selesai. |
| **`--dry-run`** | Menjalankan pemeriksaan kepemilikan, cakupan target kustom, resolusi jalur status, serta konflik `.state/` lawas yang sama persis dengan uninstall nyata, lalu mencetak rencana tindakan (termasuk salinan cermin profil yang masih tersisa) tanpa mengubah satu pun file. |
| **`--remove-data`** | Menghapus **hanya satu direktori status milik plugin yang teresolusi** untuk instalasi yang ditargetkan (mengikuti 3 langkah prioritas di atas), beserta `.state/` lawas di dalam folder plugin yang dihapus. **Catatan salinan cermin host/bersama:** Jika sebelumnya Anda memakai Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) sekaligus App GitHub/IDE/CLI (`~/.gemini/config/context-monitor-state/`), menjalankan `--remove-data` di shell standar hanya menghapus `~/.gemini/config/context-monitor-state/` dan membiarkan `~/.gemini/antigravity/plugin_data/context-monitor/` tetap utuh (begitu pula sebaliknya saat `PLUGIN_DATA` atau `ANTIGRAVITY_PLUGIN_DATA` aktif). Perintah ini mencetak jalur cermin yang tidak tersentuh agar Anda bisa menghapusnya secara eksplisit bila menginginkan kedua salinan ikut hilang. |
| **`--keep-prefs`** | Menyalin `prefs.json` terbaru yang dapat dibaca dalam cakupan instalasi target ke `~/.gemini/config/context-monitor-prefs.backup.json` (atau di sebelah direktori override/target kustom), memverifikasi validitas JSON sekaligus kecocokan SHA-256 byte-per-byte setelah dibaca ulang, dan membatalkan proses dengan kode non-nol tanpa menghapus apa pun bila pencadangan gagal. |
| **Target kustom** (`--target <path>`, `--ide-ext-dir <path>`, atau salinan instalasi kustom) | Hanya memengaruhi instalasi tersebut (menjalankan `--ide-ext-dir` tanpa `--target` tidak menyentuh plugin App default). Penggunaan `--remove-data` pada target kustom **ditolak** (keluar non-nol sebelum menghapus instalasi atau menyentuh data) kecuali `CONTEXT_MONITOR_STATE_DIR` diarahkan ke direktori khusus yang **jalur nyata teresolusinya (`realpath`)** tidak tumpang tindih dengan status bersama profil aktif (`~/.gemini/config/context-monitor-state/`), host plugin-data (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), direktori dasar yang dilindungi, symlink, atau file milik aplikasi lain. |

#### Instalasi dari GitHub atau folder lokal (`node install.mjs`)

`install.mjs` menyalin skrip mandiri `uninstall.mjs` ke `~/.gemini/config/plugins/context-monitor/`, sehingga Anda tetap bisa menghapus instalasi meski folder repositori sumber sudah dihapus.

1. *(Opsional)* Pratinjau semua rencana penghapusan, migrasi `.state/` lawas, dan pemeriksaan cakupan tanpa mengubah file:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Jalankan uninstall default (menghapus plugin App & ekstensi IDE default; mempertahankan status eksternal serta memigrasikan `.state/` lawas dengan verifikasi SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Opsional)* Hapus direktori status milik plugin yang teresolusi saat uninstall (tambahkan `--keep-prefs` untuk mencadangkan dan memverifikasi SHA-256 `prefs.json` sebelum dihapus):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Jika Anda juga pernah memakai Marketplace/`agy plugin` dan ingin menghapus salinan host plugin-data yang tersisa, hapus hanya folder `~/.gemini/antigravity/plugin_data/context-monitor/` (jangan pernah menghapus folder induk `plugin_data/`).

**Hasil yang diharapkan:** Pada uninstall default, perintah menghapus `~/.gemini/config/plugins/context-monitor/` (serta entri ekstensi IDE default bila ada), mempertahankan atau memigrasikan status lokal Anda dengan verifikasi SHA-256, dan keluar dengan kode `0`. Jika ada file terkunci atau konflik `.state/` lawas, perintah keluar non-nol, menjaga manifes kepemilikan atau data asli, dan mencetak jalur yang tersisa agar Anda dapat menyelesaikannya lalu mencoba lagi.

#### Instalasi Google Antigravity Marketplace atau `agy plugin`

1. Hapus plugin melalui **Customizations > Installed** atau jalankan:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Opsional)* Untuk menghapus salinan direktori status milik Context Monitor, hapus hanya direktori khusus plugin berikut (jangan pernah menghapus folder induk `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Instalasi mandiri Antigravity IDE `.vsix`

1. Hapus instalasi **Context Monitor — Meta Mind** dari tampilan Extensions di Antigravity IDE lalu muat ulang jendela (**Developer: Reload Window**).
2. *(Opsional)* Untuk menghapus status lokal bersama milik IDE dan CLI, hapus `~/.gemini/config/context-monitor-state/` (serta `~/.gemini/antigravity/plugin_data/context-monitor/` bila Anda juga pernah memakai instalasi Marketplace/`agy`).

---

## Mode Terminal CLI

Pantau penggunaan konteks langsung di **PowerShell, Windows Terminal, macOS Terminal/iTerm2, atau Linux/tmux** dengan **0 token AI tambahan** dalam Bahasa Indonesia (`--lang id`):

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang id
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang id
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang id
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang id
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang id
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang id
  ```

| Flag | Deskripsi |
|---|---|
| `--watch`, `-w` | Memperbarui dasbor langsung secara terus-menerus di tempat |
| `--interval <1..60>` | Interval penyegaran dalam detik untuk `--watch` (default: `2`) |
| `--oneline` | Ringkasan satu baris padat untuk prompt shell atau bilah status `tmux` |
| `--list` | Menampilkan daftar percakapan terbaru lintas workspace (mengecualikan worker anak) |
| `--conv <id>` | Menargetkan UUID percakapan tertentu |
| `--lang <code>` | Menimpa bahasa keluaran (`id`, `en`, `vi`, `th`, `hi`, `ja`, `ko`, `zh-CN`, dan lainnya) |
| `--json` | Mengeluarkan cuplikan JSON tersanitasi (rahasia disensor, metadata MCP hanya origin) |
| `--no-color` | Menonaktifkan warna ANSI untuk piping atau pencatatan log |

---

## Karakteristik performa terukur

*(Diukur pada Windows 11 x64, Node.js v26.5.0, menggunakan transkrip JSONL sintetis 8,60 MB / 14.000 baris):*
- **Warm cache hit (file tidak berubah, proses MCP/IDE jangka panjang):** `~3.5–4.7 ms` (`parseTranscriptCached` melewati I/O disk lewat kunci `(mtimeMs, size, ino)`).
- **Penambahan inkremental 1 baris (proses MCP/IDE jangka panjang):** `~4.1–6.4 ms` (hanya membaca delta byte baru dari offset baris terakhir tanpa membaca ulang 8,60 MB).
- **Cold full parse (8,60 MB / 14.000 baris):** `~35–53 ms`.
- **Cold lifecycle hook (`node hooks/track-context.mjs` pada 8,60 MB):** median `~150 ms` (`140–162 ms` dari 5 pemanggilan dingin, termasuk startup Node.js dan parse penuh).

---

## Berkontribusi dan membangun dari kode sumber

**Prasyarat untuk kontributor:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` mensyaratkan `engines.node >= 20`) dan `npm`.

Seluruh artefak runtime (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) beserta `THIRD_PARTY_NOTICES.md` sudah dibundel sebelumnya agar pengguna akhir tidak perlu menjalankan `npm install`.

Pipeline GitHub Actions CI menjalankan dua tingkat verifikasi:
- **Uji asap runtime siap pakai tanpa `npm`:** `windows-latest`, `macos-latest`, dan `ubuntu-latest` pada **Node 18, 20, dan 22**.
- **Build dari sumber, audit, paritas byte-per-byte, dan rangkaian regresi penuh:** `windows-latest`, `macos-latest`, dan `ubuntu-latest` pada **Node 20 dan 22**.

Jalankan dari direktori akar repositori:

```bash
# 1. Pasang dependensi build terkunci lalu bangun ulang semua bundel runtime + pemberitahuan (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Jalankan seluruh rangkaian uji regresi otomatis
node tests/verify-all.mjs

# 3. Jalankan validator skema & paritas fallback Node lokal
node scripts/validate-plugin-fallback.mjs

# 4. Jalankan validator ketat Antigravity CLI resmi (bila agy terpasang)
agy plugin validate --strict plugin

# 5. Pratinjau perbedaan dan terapkan dengan aman ke Antigravity App & IDE lokal
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Dokumentasi

### Bahasa Indonesia
- [Ringkasan & Mulai Cepat (halaman ini)](./README.md)
- [Panduan Lengkap, Cara Kerja & Pemecahan Masalah](./GUIDE.md)

### Dokumentasi Teknis Utama (Bahasa Inggris & Bahasa Vietnam)
- [Dokumentasi Utama (English)](../../README.md) · [Ringkasan Bahasa Vietnam (Tiếng Việt)](../../README.vi.md)
- [Cara Kerja Context Monitor (Panduan Teknis & Multibahasa)](../HOW_IT_WORKS.md)
- [Ringkasan Arsitektur](../ARCHITECTURE.md)
- [Kontrak Data dan Skema](../DATA_CONTRACTS.md)
- [Batasan Platform dan Pelajaran Teknis](../PLATFORM_BOUNDARIES.md)
- [Panduan Pemecahan Masalah (EN)](../TROUBLESHOOTING.md)
- [Daftar Kesiapan Antigravity Marketplace](../MARKETPLACE_READINESS.md)
- [Panduan Rilis GitHub & Marketplace (EN / VI)](../GITHUB_RELEASE_GUIDE.md)
- [Catatan Perubahan Rilis (Changelog)](../../CHANGELOG.md)

---

## Pengelola, lisensi, dan pemberitahuan hukum

- **Penulis dan pengelola:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **Lisensi perangkat lunak:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Harap dicatat bahwa ini adalah lisensi *source-available* nonkomersial, **bukan** lisensi sumber terbuka yang disetujui OSI.

| Skenario penggunaan | Diizinkan? |
|---|---|
| Penggunaan pribadi, belajar, riset, hobi, dan proyek nirlaba | **Ya — Gratis** |
| Memeriksa kode sumber, melaporkan bug, dan mengajukan Pull Request | **Ya** *(lihat [Panduan Kontribusi](../../CONTRIBUTING.md))* |
| Penggunaan, modifikasi, dan redistribusi nonkomersial dengan tetap menyertakan `LICENSE`, `NOTICE`, `TRADEMARK.md`, dan `THIRD_PARTY_NOTICES.md` secara utuh | **Ya** *(sesuai ketentuan [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Penggunaan komersial, penjualan kembali, kursus/bundel berbayar, SaaS, atau memungut biaya | **Tidak** — memerlukan lisensi komersial tertulis (<contact@metamind.vip>) |
| Menggunakan nama atau logo **Meta Mind** pada fork atau distribusi tidak resmi | **Tidak** *(lihat [Panduan Merek Dagang](../../TRADEMARK.md))* |

- [Pemberitahuan hak cipta dan atribusi (NOTICE)](../../NOTICE)
- [Pemberitahuan pustaka pihak ketiga (THIRD_PARTY_NOTICES)](../../THIRD_PARTY_NOTICES.md)
- [Kebijakan privasi (lokal saja & batas plugin–host)](../../PRIVACY.md)
- [Kebijakan keamanan (SECURITY)](../../SECURITY.md)
- [Panduan merek dagang (TRADEMARK)](../../TRADEMARK.md)
- [Panduan kontribusi (CONTRIBUTING)](../../CONTRIBUTING.md)
- [Panduan dukungan (SUPPORT)](../../SUPPORT.md)
- **Penafian independensi:** Proyek komunitas independen oleh **Meta Mind**; tidak berafiliasi dengan, tidak didukung oleh, dan tidak disponsori oleh Google LLC. Google dan Google Antigravity adalah merek dagang milik Google LLC.
