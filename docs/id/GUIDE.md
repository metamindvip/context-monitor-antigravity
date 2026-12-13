# Panduan Lengkap, Cara Kerja & Pemecahan Masalah — Context Monitor (`v3.4.2`)

[← Ringkasan & Mulai Cepat (Bahasa Indonesia)](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Panduan ini menjelaskan secara jernih dan **akurat secara teknis** bagaimana **Context Monitor** membaca serta menghitung token di dalam Google Antigravity, fungsi setiap bagian di 4 zona antarmuka, cara kerja sinkronisasi otomatis 15 bahasa, dan langkah penanganan untuk 7 kendala yang paling sering ditemui.

---

## 1. Cara Context Monitor membaca dan menghitung token secara presisi

Context Monitor **tidak menyadap lalu lintas jaringan**, **tidak menghubungi API eksternal**, dan **tidak memanggil model AI di latar belakang**. Mesin analitik hanya bertindak sebagai pengamat lokal **hanya-baca** atas file log (`transcript.jsonl`) yang sudah ditulis Google Antigravity secara lokal di komputer Anda:

1. **Penemuan transkrip dan pengamanan `realpathSync` (3 direktori `brain/`):**
   - Hanya memeriksa 3 direktori log resmi Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Selalu memprioritaskan file ringkas `transcript.jsonl` dibandingkan `transcript_full.jsonl` (ukuran 2–3× lebih kecil).
   - Setiap jalur file kandidat divalidasi pada **file target akhir** menggunakan `fs.realpathSync()` beserta pemeriksaan sensitivitas huruf besar/kecil sistem berkas; setiap symlink atau junction Windows yang mengarah keluar dari 3 direktori tersebut langsung ditolak.
2. **Parser offset-byte inkremental (`parseTranscriptCached`):**
   - Untuk sesi panjang (misalnya 8,6 MB / 14.000 baris), widget tidak membaca ulang dari awal setiap 2 detik. Cache diindeks berdasarkan `(mtimeMs, size, ino)` beserta sidik jari buffer akhir dan tengah (`committedTailBuf` dan `midBuf`).
   - Saat Antigravity menambahkan giliran baru, parser melompat langsung ke offset byte baris terakhir yang sudah dibaca dan hanya mendekode byte tambahan baru (`~4–6 ms`). Jika file dipotong atau ditulis ulang, ketidakcocokan sidik jari langsung terdeteksi dan memicu pembacaan penuh yang bersih.
3. **Rumus okupansi konteks aktual (`PLANNER_RESPONSE`):**
   - Mengambil langkah `PLANNER_RESPONSE` valid terbaru yang memiliki nilai konteks positif (`input_tokens + cache_read_tokens > 0`; langkah error/in-flight bernilai `0` token diabaikan agar meteran tidak berkedip ke nol):
     - **Konteks aktif terpakai:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Rasio Cache Hit:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Persentase pemakaian:** `(currentContextTokens / batas efektif) × 100%`
   - Seluruh pemanggilan `analyzeConversation()` bersifat 100% hanya-baca (nol penulisan disk pada polling UI tiap 2 detik).
4. **Rincian kategori tepat-jumlah & penanganan siklus `CHECKPOINT`:**
   - Overhead lingkungan statis (`File Memori / Rules` diukur 1:1 dari `GEMINI.md` / `AGENTS.md` / `.agents/rules/` hingga anggaran `20K` Antigravity, ditambah `Skills`, `Agen Kustom`, `Prompt Sistem`, dan skema `MCP`) dipertahankan tanpa penskalaan.
   - Kategori percakapan dinamis (`Pesan`, `Alat MCP`, `Alat Sistem`, `Ringkasan Checkpoint`, dan `Sejak pembaruan terakhir`) disesuaikan secara halus sehingga penjumlahan seluruh baris aktif selalu tepat sama hingga bilangan bulat dengan `currentContextTokens`.
   - Saat menggunakan batas bawaan model (`targetLimit === null`), **Cadangan pemadatan 8%** ditampilkan dan dibatasi pada `remainingRoom` agar bilah tumpuk tidak pernah melebihi `100%`.
   - Ketika Antigravity menjalankan pemadatan asli `/compact` (menulis peristiwa `CHECKPOINT` atau penurunan tersirat `> 35%` di atas `60K`), akumulator dinamis direset bersih dan `cycleIndex` bertambah. Sebelum giliran model positif pertama pada siklus baru tiba, status `awaitingPostCheckpoint = true` aktif untuk mencegah peringatan palsu dari angka sebelum pemadatan.
5. **Deteksi model universal & Orchestrator:**
   - `getModelMeta()` menormalisasi nama model dan batas jendela terkalibrasi (`Gemini 4` family `512K`, Gemini lain `1M`, `GPT-4.1` `1M`, `GPT-5` `400K`, `Claude` `200K`) dengan penjaga batas adaptif yang hanya meluas jika `observedMaxTokens > contextWindow * 1.18`, serta mendeteksi mode **Orchestrator** (`Planner → Executor`) lengkap dengan hitungan alih tugas.

---

## 2. Panduan lengkap 4 zona antarmuka widget

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor — Tampilan lengkap 4 zona antarmuka pada tema Gelap dan Terang" width="100%" />
</p>

### Zona 1 — Lingkungan & Penggunaan lokal (`Lingkungan`)
- **Logo Meta Mind & Lencana isolasi jendela:** Lencana **`🔒 Chat ini`** menegaskan bahwa Side Panel terkunci secara independen ke jendela chat ini dan tidak akan berpindah saat Anda membuka proyek lain.
- **Pemilih bahasa (`ID ▾` / `EN ▾`):** Klik atau gunakan tombol panah keyboard untuk berpindah antara `Otomatis (Sinkron Antigravity)` dan salah satu dari 15 bahasa.
- **Kartu `⚡ Orchestrator`:** Muncul otomatis ketika Antigravity memakai mode orkestrasi multimodel (`Planner → Executor`), menampilkan jumlah alih tugas dan batas jendela bersama.
- **Kartu `Penggunaan lokal (semua proyek)` (7 hari & 5 jam):** Menjumlahkan total `Input Baru + Output` secara lokal dari seluruh proyek di komputer Anda, disertai tab **`Rincian per proyek & model`**. *(Catatan transparansi: angka ini adalah agregasi lokal dari log sesi Anda, bukan persentase `%` kuota akun Google AI — cek kuota akun melalui tombol **Usage** di chat.)*
- **2 sakelar kenyamanan:**
  - **`Baris token di chat`:** Menyisipkan satu baris ringkas progres token di dalam chat untuk sesi ini tanpa mengirimkannya ke model (`0` token AI).
  - **`Buka otomatis saat chat baru`:** Pengaturan global untuk membuka Side Panel secara otomatis pada Giliran 1 setiap chat root baru di Antigravity App (otomatis melewati IDE, CLI, subagent, dan worker `/swarm`).

### Zona 2 — Pusat Kendali Subagent & `/swarm` (`🤖 Subagent (chat ini)` / `Swarm`)
- Muncul otomatis setiap kali chat saat ini memanggil subagent atau mengaktifkan `/swarm`.
- Membaca data sumber kebenaran langsung dari `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, dan transkrip anak (di-cache dengan LRU-64).
- Menampilkan pil status real-time (`Berjalan` / `Menunggu` / `Selesai` / `Berhenti`), peran, aksi terbaru, model, jumlah giliran, durasi, bilah konteks masing-masing agen anak, serta ringkasan token anak dan total gabungan tim khusus chat ini.
- **Jaminan bebas gangguan:** Sebelum membaca isi transkrip, `classifyConversationRole()` memverifikasi relasi induk-anak di seluruh direktori `brain/` sehingga subagent dan worker `/swarm` **selalu dikecualikan** dari ambang peringatan/jeda pengguna dan tidak memenuhi daftar pemilih chat.

### Zona 3 — Konteks sesi saat ini (`Konteks sesi ini`)
- **Bilah progres multiwarna & Perkiraan laju (`⏱️ +X/giliran · ~N giliran ke padat`):** Menghitung laju pertumbuhan dengan perataan tahan lonjakan (*median-blended*) untuk memperkirakan sisa giliran sebelum menyentuh ambang target atau pemadatan otomatis model.
- **Pengaturan ambang & tindakan (`Ambang batas` & `Saat mencapai batas`):**
  - Setiap chat dapat memiliki ambang sendiri, atau klik **`Simpan sbg default chat baru`** untuk menjadikannya pengaturan bawaan chat mendatang.
  - Default **`Saran ringkas & /compact (tanpa padat otomatis)`** memberi pengingat ringan agar AI lebih ringkas tanpa pernah mengunci chat.
  - Opsi **`Jeda otomatis loop di batas`** hanya menjeda loop alat internal agen (`invocationNum >= 1`) maksimal 1 kali per siklus checkpoint — **tidak pernah** memblokir pesan yang Anda kirim sendiri (`invocationNum === 0`).
  - Opsi **`Peringatan saja (tanpa jeda)`** hanya menampilkan spanduk peringatan merah tanpa intervensi.
- **3 kartu KPI:** **`Input baru`** (token baru tak ter-cache pada giliran terakhir), **`Baca cache`** (token dari prompt cache beserta `% hit` giliran terakhir dan rata-rata sesi `Rata`), serta **`Output (sesi)`** (output giliran terakhir dan total kumulatif sesi). Jika terjadi penurunan rasio cache tajam, spanduk **`Cache turun di giliran terakhir`** menampilkan penyebabnya (pergantian model, jeda terlalu lama / TTL cache habis, atau perubahan awalan/Rules).
- **Tombol `Salin /compact & lanjut` dan `Compact /berhenti`:**
  - Mengklik **`Salin /compact & lanjut`** menyalin tepat 8 karakter `/compact` (tanpa spasi di belakang) ke papan klip dan mengaktifkan flag satu-kali selama 15 menit pada `conv/<id>.json`. Tempel (`Ctrl+V` di Windows/Linux atau `⌘V` di macOS) ke kotak chat → tekan `Enter` (memilih chip biru `compact`) → tekan `Enter` (menjalankan pemadatan asli `CHECKPOINT`). Begitu pemadatan selesai dan Antigravity memicu hook `Stop`, `hooks/track-context.mjs` otomatis mengonsumsi flag dan meminta AI melanjutkan pekerjaan yang tertunda.
  - Mengklik **`Compact /berhenti`** menyalin tepat `/compact` dan menonaktifkan flag lanjut otomatis (berhenti menunggu instruksi Anda setelah pemadatan selesai).

### Zona 4 — 8 laci diagnostik mendalam

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Kedelapan laci diagnostik mendalam terbuka penuh" width="460" />
</p>

1. **Langkah paling boros token:** 5 langkah terbesar yang memperluas konteks sejak pemadatan terakhir, lengkap dengan nama file yang dibaca/diubah atau perintah yang dijalankan.
2. **Alat MCP:** Daftar server MCP aktif beserta status pemuatan (`pramuat` / `sesuai permintaan`) tanpa membocorkan URL rahasia atau perintah mentah.
3. **File Memori / Rules:** Rincian file aturan (`GEMINI.md`, `AGENTS.md`, `.agents/rules/`) beserta konsumsi token terhadap anggaran `20K` (serta tanda `dipotong` jika melebihi anggaran).
4. **Skills terdeteksi:** Daftar skill aktif yang metadatanya dimuat ke sesi.
5. **Agen Kustom:** Daftar agen kustom proyek atau global yang terdeteksi.
6. **Riwayat pemadatan (Checkpoint):** Catatan seluruh pemadatan asli (`sebelum → sesudah`) dan perkiraan ukuran ringkasan.
7. **Pertumbuhan per giliran model:** Grafik perkembangan token konteks pada giliran-giliran model terbaru.
8. **Riwayat batas (chat ini):** Catatan seluruh peristiwa peringatan atau jeda ambang batas yang khusus terjadi di percakapan ini saja.

---

## 3. Sistem Auto-Sync 15 bahasa & urutan prioritas

Seluruh 15 paket bahasa berada dalam satu modul ESM tanpa dependensi eksternal (`plugin/lib/i18n.mjs`) yang dipakai seragam oleh **Side Panel Antigravity App**, **Status Bar & Sidebar Antigravity IDE**, **baris token dalam chat**, **peringatan ambang**, **prompt lanjutan `/compact`**, **ringkasan `/context`**, **Salin laporan**, serta **Terminal CLI (`--lang`)**.

### Urutan prioritas penentuan bahasa
1. **Flag CLI eksplisit (`--lang <kode>`):** Berlaku untuk `cli.mjs` (misalnya `--lang id`).
2. **Pilihan manual pengguna di menu `ID ▾` / `EN ▾`:** Disimpan di `prefs.json` (`defaults.language`) dan otomatis tersinkronisasi dua arah antara App, IDE, dan CLI.
3. **Mode `Auto` (`language: "auto"`):** Membaca `hostContext.locale` (Antigravity App) atau `vscode.env.language` (Antigravity IDE), menormalisasi tag BCP-47 (termasuk `tw`/`hk`/`mo`/`hant` → `zh-TW`, tag `zh*` lainnya → `zh-CN`, `id-ID` → `id`, `pt-BR` → `pt`, `es-MX` → `es`), lalu mencocokkannya ke salah satu dari 15 bahasa didukung.
4. **Fallback bawaan:** **English (`EN`)** jika lokal sistem belum termasuk dalam 15 bahasa.

### Format angka dan satuan
- **Bahasa Indonesia dan 13 bahasa internasional lainnya (`usesVNUnits: false`):** Memakai satuan ringkas **`K / M / B`** dengan pemisah desimal `.` (`328.4K`, `1.48M`, `64.1%`), sedangkan tooltip angka presisi memakai format `Intl.NumberFormat` asli masing-masing lokal (`id-ID` untuk Bahasa Indonesia).
- **Bahasa Vietnam (`vi`, `usesVNUnits: true`):** Memakai satuan **`N / Tr / Tỷ`** dengan pemisah desimal `,` (`328,4 N`, `1,48 Tr`, `64,1%`).

---

## 4. Pemecahan masalah (7 kendala paling umum)

### 1. Setelah pembaruan, Side Panel masih menampilkan versi lama
- Antigravity menyimpan cache HTML untuk tab Side Panel yang sedang terbuka.
- **Solusi:** Klik tombol **`×`** untuk menutup tab **Context Monitor**, lalu ketik `/context` di chat (atau klik **`+` → Context Monitor**) agar Antigravity memuat `server/ui.html` terbaru.

### 2. macOS: Server MCP atau hook melaporkan `node: command not found`
- Aplikasi GUI di macOS yang dibuka melalui Finder, Dock, atau Spotlight hanya menerima `PATH` minimal (`/usr/bin:/bin:/usr/sbin:/sbin`) tanpa jalur Homebrew, `nvm`, `fnm`, `volta`, `mise`, atau `asdf`.
- **Solusi:** Selalu pasang menggunakan `node "./install.mjs"` (jangan menyalin folder mentah secara manual). Installer otomatis membuat peluncur `bin/run-node.sh` dan menyematkan jalur absolut biner Node.js 18+ Anda ke instalasi tersebut.

### 3. Antigravity IDE: Status Bar atau ikon Sidebar tidak muncul setelah instalasi
- **Langkah 1:** Muat ulang jendela IDE (`Ctrl+Shift+P` di Windows/Linux atau `Cmd+Shift+P` di macOS → **Developer: Reload Window**).
- **Langkah 2:** Pastikan **View → Appearance → Status Bar** dalam keadaan aktif.
- **Langkah 3 (instalasi `.vsix` manual):** Buka **Extensions → `...` → Install from VSIX...**, pilih `ide-extension/dist/context-monitor-ide.vsix`, lalu jalankan **Developer: Reload Window**.

### 4. Membuka kembali panel lewat `+ → Context Monitor` menampilkan chat proyek lain
- Ketika dibuka dari tombol **`+`**, Antigravity memanggil alat tanpa meneruskan `conversationId`. Mulai `v3.4.2`, server menandai sesi tersebut sebagai `bindingSource: 'fallback'`. Alih-alih mengunci secara keliru ke proyek lain, widget beralih ke mode `Ikuti otomatis chat terbaru`, memuat daftar chat terbaru, dan menampilkan petunjuk singkat agar Anda memilih chat yang tepat dalam 1 klik (atau mengetik `/context` di chat Anda untuk mengunci langsung).

### 5. Chat baru tidak membuka Side Panel otomatis saat jendela Antigravity diminimalkan
- Host Antigravity mengabaikan permintaan buka `aux_pane` ketika jendela sedang diminimalkan ke taskbar/Dock.
- Widget memiliki mekanisme pemulihan `panelConnectedAt`: selama panel belum terpasang di `aux_pane`, hook mencoba membuka ulang secara senyap dengan jeda bertahap (`30s → 60s → 2m → 4m → 8m`, maksimal 6 percobaan dalam giliran / 8 percobaan giliran pengguna total) dan langsung berhenti permanen begitu panel tersambung agar penutupan manual (`×`) tetap dihormati. Jika sesi pendek selesai sebelum jendela dipulihkan atau percobaan habis, cukup ketik `/context` atau klik **`+` → Context Monitor**.

### 6. Pemeriksaan cepat melalui Terminal CLI saat melaporkan bug
Jalankan perintah berikut lalu lampirkan hasilnya pada GitHub Issue, email ke **<contact@metamind.vip>**, atau kirim ke Telegram **<https://t.me/metamindvip>**:

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang id
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang id
  ```

### 7. Penghapusan instalasi dan penghapusan data opsional
- **Uninstall default** (`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` di Bash atau `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` di PowerShell) menghapus plugin App serta ekstensi IDE default sambil **mempertahankan** direktori status eksternal, termasuk memigrasikan file `.state/` lawas dengan verifikasi SHA-256 ke direktori status yang teresolusi (keluar non-nol dan menjaga data asli bila terjadi konflik file, file terkunci, atau kegagalan salin).
- **Pratinjau (`--dry-run`)** menjalankan pemeriksaan kepemilikan, cakupan target kustom, resolusi status, serta konflik `.state/` lawas yang identik tanpa memodifikasi file apa pun.
- **Penghapusan direktori status teresolusi (`--remove-data`)** hanya menghapus **satu direktori status milik plugin** sesuai prioritas `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/` (serta `.state/` lawas di dalam folder plugin yang dihapus). Jika profil Anda masih memiliki salinan cermin host/bersama lain, uninstaller membiarkannya utuh dan mencetak jalurnya agar Anda dapat memutuskan sendiri. Tambahkan `--keep-prefs` untuk mencadangkan dan memverifikasi SHA-256 `prefs.json` sebelum dihapus.
- **Target kustom (`--target` / `--ide-ext-dir`)** hanya memengaruhi instalasi tersebut dan menolak `--remove-data` kecuali `CONTEXT_MONITOR_STATE_DIR` diarahkan ke direktori terpisah yang jalur nyata teresolusinya tidak tumpang tindih dengan status bersama maupun host plugin-data profil aktif.

---

*Dokumentasi tambahan:* [Ringkasan & Instalasi (Bahasa Indonesia)](./README.md) · [Panduan Teknis Lengkap (EN)](../HOW_IT_WORKS.md) · [Pemecahan Masalah (EN)](../TROUBLESHOOTING.md) · [Batasan Platform](../PLATFORM_BOUNDARIES.md) · [Kebijakan Privasi](../../PRIVACY.md) · [Dukungan](../../SUPPORT.md)
