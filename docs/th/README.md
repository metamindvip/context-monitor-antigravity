# Context Monitor สำหรับ Google Antigravity (`v3.5.0`) — โดย Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | **ไทย** | [हिन्दी](../hi/README.md)

[![เวอร์ชัน](https://img.shields.io/badge/version-3.5.0-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![ภาษา](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![แพลตฟอร์ม](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](../HOW_IT_WORKS.md)
[![ความเป็นส่วนตัว](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![สัญญาอนุญาต](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **ผู้พัฒนา:** David Pham · **แบรนด์:** [Meta Mind](https://metamind.vip) · **อีเมล:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **สัญญาอนุญาต:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

เครื่องมือติดตาม **หน้าต่างบริบท (Context Window)**, **Prompt Cache**, และการใช้โทเค็นของ **`/swarm`** แบบ **เรียลไทม์** รองรับ **15 ภาษา** ติดตั้งได้ทันทีโดย **ไม่ต้องรัน `npm install`** และทำงานแบบ **ออฟไลน์บนเครื่อง 100% (ไม่ส่งข้อมูล Telemetry)** สำหรับ **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, และ **Terminal CLI** บน Windows, macOS และ Linux

[คู่มือฉบับละเอียดและวิธีแก้ปัญหา](./GUIDE.md) · [คู่มือเทคนิค (EN)](../HOW_IT_WORKS.md) · [สถาปัตยกรรมระบบ](../ARCHITECTURE.md) · [ขอบเขตแพลตฟอร์ม](../PLATFORM_BOUNDARIES.md) · [ความเป็นส่วนตัว](../../PRIVACY.md) · [ความปลอดภัย](../../SECURITY.md) · [สัญญาอนุญาต](../../LICENSE)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor สำหรับ Google Antigravity — ภาพหน้าจอแผงด้านข้างแบบเต็มความสูงในธีมมืดและธีมสว่าง" width="100%" />
</p>
<p align="center">
  <em>ภาพหน้าจอความละเอียด 2× Retina แบบไม่ตัดขอบ เรนเดอร์ตรงจาก <code>plugin/server/ui.html</code> — ดูภาพต้นฉบับขนาดเต็ม: <a href="../assets/widget-full-dark.png">ธีมมืด (Dark)</a> · <a href="../assets/widget-full-light.png">ธีมสว่าง (Light)</a> · <a href="../assets/widget-diagnostics-expanded.png">หน้าต่างวินิจฉัยแบบเปิดเต็ม</a></em>
</p>

---

## แกนประมวลผลเดียว ครอบคลุมทั้ง 4 ช่องทาง

Context Monitor มาพร้อมบันเดิลที่คอมไพล์ไว้เรียบร้อยแล้วโดยไม่พึ่งพาไลบรารีภายนอก ทุกช่องทางใช้เอนจินวิเคราะห์ตัวเดียวกัน (`lib/analyzer.mjs`), พจนานุกรม 15 ภาษา (`lib/i18n.mjs`), ส่วนติดต่อผู้ใช้ไฟล์เดียว (`ui.html`), และพื้นที่จัดเก็บสถานะร่วมกันบนเครื่อง:

| ช่องทาง | สิ่งที่คุณได้รับ | โทเค็น AI ที่ใช้เพิ่ม |
|---|---|---|
| **Antigravity App** | แผงด้านข้างแบบโต้ตอบ (`aux_pane`) และ Global Sidebar MCP App (`context-monitor_cm`), เปิดอัตโนมัติในเทิร์นที่ 1 พร้อมระบบกู้คืนเมื่อย่อหน้าต่าง, แถบสถานะโทเค็นในแชทแบบเลือกเปิดได้, ปุ่ม `คัดลอก /compact และทำต่อ`, และคำสั่ง `/context` | **`0` โทเค็น** สำหรับการอัปเดต UI ทุก 2 วินาทีและแถบสถานะในแชท |
| **Antigravity IDE** | ส่วนขยาย IDE แท้ (ทั้งแบบโฟลเดอร์และไฟล์ `.vsix` แยก): แถบสถานะด้านล่างที่แสดงตลอดเวลา (`64.1% · 328.4K/512K` พร้อมสีเตือนเมื่อใกล้เต็ม), แผงด้านข้างรองรับทุกภาษา, รองรับ Remote SSH/WSL URI และ Restricted Mode | **`0` โทเค็น** |
| **Antigravity CLI (`agy`)** | เครื่องมืออ่านอย่างเดียว `open_context_monitor` ที่กรองความสามารถตามมาตรฐาน SEP-1865 (ซ่อนและปฏิเสธเครื่องมือแก้ไขเฉพาะแอป UI บนไคลเอนต์ข้อความ), สกิล `/context`, และ Lifecycle Hooks | ส่งสรุปตัวเลขขนาดเล็กเพียง 10 คีย์เฉพาะเมื่อเรียกใช้งาน |
| **Terminal CLI (`cli.mjs`)** | แดชบอร์ดเรียลไทม์และโหมดเฝ้าดูแบบแยกอิสระ (`--watch`, `--oneline`, `--list`, `--json`) สำหรับ PowerShell, Windows Terminal, macOS Terminal/iTerm2 และ Linux/tmux | **`0` โทเค็น** |

---

## ฟีเจอร์เด่น

- **วัดโทเค็นแม่นยำแบบเรียลไทม์ด้วยตัวอ่านแบบเพิ่มทีละไบต์ (Incremental Byte-Offset Parser):** อ่านค่า `input_tokens`, `cache_read_tokens`, `output_tokens`, และบันทึก `CHECKPOINT` โดยตรงจาก `transcript.jsonl` บนเครื่องของคุณ โพรเซส MCP และ IDE ที่เปิดค้างไว้จะอ่านเฉพาะไบต์ใหม่ที่ต่อท้ายไฟล์เท่านั้น (`~4.1–6.4 ms` จากการทดสอบบนไฟล์จำลองขนาด 8.6 MB / 14,000 บรรทัด)
- **รองรับ 15 ภาษาพร้อมซิงก์ภาษาอัตโนมัติ:** ค่าเริ่มต้นคือ `Auto` (ซิงก์ตามภาษา UI ของ Antigravity App หรือ IDE และกลับเป็น **ภาษาอังกฤษ** หากยังไม่รองรับ) พร้อมเมนูเลือกภาษาแบบ WAI-ARIA (`EN ▾` / `TH ▾`) ที่ควบคุมด้วยคีย์บอร์ดได้เต็มรูปแบบ แสดงหน่วยตัวเลขแบบสากล `K / M / B` (รวมถึงภาษาไทย) และ `N / Tr / Tỷ` สำหรับภาษาเวียดนาม
- **แยกสัดส่วนโทเค็นตรงตามยอดจริงและรองรับ `CHECKPOINT`:** แสดงแถบความคืบหน้าหลายสีพร้อมคำอธิบายที่รวมยอดตรงกับตัวเลขจริงทุกโทเค็น (`ข้อความ`, `เครื่องมือ MCP`, `เครื่องมือระบบ`, `สรุป Checkpoint`, `คำสั่งระบบ`, `Skills`, `เอเจนต์กำหนดเอง`, `ไฟล์หน่วยความจำ / Rules`, `ตั้งแต่การอัปเดตล่าสุด`, `พื้นที่สำรองบีบอัด 8%`, `พื้นที่ว่าง`) และรีเซ็ตตัวนับส่วนพลวัตอย่างถูกต้องเมื่อเกิด `CHECKPOINT`
- **ศูนย์ควบคุม Subagent และ `/swarm` แบบสด:** อ่านข้อมูลจริงจาก `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, และบันทึกของเอเจนต์ลูก แสดงสถานะจริง (`กำลังทำ` / `รอ` / `เสร็จ` / `หยุดแล้ว`), แถบบริบทของแต่ละเอเจนต์, ความคืบหน้างานปัจจุบัน, ยอดโทเค็นรวมทั้งทีม พร้อมยกเว้นการหยุดชั่วคราวเพื่อให้เวิร์กเกอร์เบื้องหลังไม่ถูกขัดจังหวะจากเกณฑ์ของผู้ใช้
- **ตรวจจับโมเดลทุกตระกูลและโหมด Orchestrator อัตโนมัติ:** แปลงรหัสโมเดลให้เป็นชื่ออ่านง่าย (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` และโมเดลรุ่นใหม่ในอนาคต) พร้อมเพดานบริบทมาตรฐาน (`512K`, `1M`, `400K`, `200K`), ระบบขยายเพดานอัตโนมัติเมื่อเกิน `> 1.18×`, และการติดตามการส่งต่องานของ **Orchestrator** (`Planner → Executor`)
- **ชุดเครื่องมือวินิจฉัยเชิงลึกครบครัน:** คาดการณ์อัตราการเพิ่ม (`อีก ~N เทิร์นถึงบีบอัด`), **ขั้นตอนที่ใช้โทเค็นสูงสุด** พร้อมชื่อไฟล์หรือคำสั่งต้นเหตุ, **สุขภาพ Prompt Cache** และแจ้งเตือนเมื่อแคชตก, **การใช้งานบนเครื่อง 5 ชม. / 7 วัน** (แยกตามโปรเจกต์และโมเดล), และ **ตัวตรวจสอบสภาพแวดล้อม** (เซิร์ฟเวอร์ MCP, งบ Rules, Skills, เอเจนต์กำหนดเอง, ประวัติ Checkpoint, การเติบโตตามเทิร์น, ประวัติแตะเกณฑ์)
- **เปิดอัตโนมัติในเทิร์นแรกพร้อมกู้คืนเมื่อย่อหน้าต่าง:** เปิดแผงด้านข้างแบบเงียบในเทิร์นที่ 1 ของทุกแชทหลักใหม่บน Antigravity App (ข้าม IDE, CLI, subagent, เวิร์กเกอร์ `/swarm`, และการพิมพ์ `/context` โดยตรง) หากย่อหน้าต่างไว้ระหว่างเทิร์นแรก ระบบจะลองเปิดใหม่เป็นระยะสูงสุด 8 ครั้ง แล้วหยุดถาวรเมื่อเปิดสำเร็จเพื่อเคารพการกดปิด (`×`) ของผู้ใช้
- **ปุ่ม `คัดลอก /compact และทำต่อ` ทำงานร่วมกับ `Stop` hook:** คัดลอกคำสั่ง `/compact` ตรงตัว 8 อักขระ (**ไม่มีเว้นวรรคต่อท้าย**) เพื่อให้เมื่อวางลงกล่องแชทแล้วแถบป๊อปอัปสีน้ำเงิน `compact` ของ Antigravity ปรากฏขึ้นทันที (`Enter` → `Enter` เพื่อสั่งบีบอัด `CHECKPOINT` แท้) พร้อมตั้งแฟล็กแบบใช้ครั้งเดียวอายุ 15 นาทีในแชทนั้น เพื่อให้ `Stop` hook สั่งให้ AI ทำงานต่อโดยอัตโนมัติทันทีที่บีบอัดเสร็จ
- **แยกอิสระรายหน้าต่างและรายแชท:** แต่ละหน้าต่างแชทล็อกสถานะแยกกัน (`🔒 แชทนี้`), เก็บค่าเกณฑ์เฉพาะแชท, แยกไฟล์ `conv/<id>.json`, และป้องกันการเขียนชนกันด้วยล็อกระดับไฟล์ข้ามโพรเซส (`withStateLock`) เมื่อเปิดแผงด้วยตนเองผ่าน `+ → Context Monitor` โดยไม่มีรหัสแชท (`bindingSource: 'fallback'`) ระบบจะสลับเป็น `ติดตามแชทล่าสุดอัตโนมัติ` แทนที่จะล็อกผิดโปรเจกต์
- **ธีมมืด ธีมสว่าง และคอนทราสต์สูงมาตรฐาน WCAG-AA:** ซิงก์ตามธีมของแอป รักษาอัตราส่วนคอนทราสต์ `>= 4.5:1` ทั้งในโหมดมืด สว่าง High Contrast และ Forced Colors รองรับแผงด้านข้างขนาดแคบ `220–360px` โดยไม่ล้นขอบแนวนอน

---

## หลักการทำงานของ Context Monitor

Context Monitor ทำงานบนเครื่องของคุณทั้งหมดโดยแยกส่วนระหว่างการวิเคราะห์แบบอ่านอย่างเดียวกับการจัดเก็บค่าตั้งต้นขนาดเล็กฝั่งโฮสต์ อ่านคำอธิบายฉบับเต็มเกี่ยวกับสูตรคำนวณ ทั้ง 4 โซนหน้าจอ และวิธีแก้ปัญหาได้ใน [คู่มือฉบับละเอียดภาษาไทย](./GUIDE.md), [คู่มือเทคนิคภาษาอังกฤษ](../HOW_IT_WORKS.md), [ภาพรวมสถาปัตยกรรม](../ARCHITECTURE.md), และ [สัญญาข้อมูลและสคีมา](../DATA_CONTRACTS.md)

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["หน้าต่างแชท & Subagents / Swarm"]
    PANEL["แผงด้านข้าง App / Sidebar IDE / Terminal CLI"]
  end

  subgraph Brain["ไฟล์ Brain และโปรเจกต์บนเครื่อง (อ่านอย่างเดียว)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, การตั้งค่า MCP"]
  end

  subgraph Plugin["เอนจิน Context Monitor (บนเครื่องเท่านั้น · 0 Telemetry)"]
    AN["lib/analyzer.mjs\n(ตัวอ่านเพิ่มทีละไบต์แบบอ่านอย่างเดียว + i18n 15 ภาษา)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP เข้มงวด · กรองเหลือ 10 คีย์ให้โมเดล)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["สถานะรวมศูนย์ ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "เหตุการณ์วงจรชีวิต" --> HK
  PANEL <-- "JSON-RPC / Webview Bridge (0 โทเค็น AI)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "อ่านอย่างเดียว (คุมขอบเขตด้วย realpathSync)" --> TR & SW & ENV
  HK -- "เขียนแบบ Atomic พร้อมล็อกไฟล์" --> ST
  MCP -- "เฉพาะการตั้งค่า / Guard / Compact-Continue" --> ST
```

### สรุป 5 กลไกสำคัญ

1. **การวัดบริบทจริงจาก `PLANNER_RESPONSE`:**
   - Antigravity บันทึกแต่ละเทิร์นของโมเดลลงในไฟล์ JSONL ภายใต้ `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, หรือ `~/.gemini/antigravity-cli/brain/` โดยทุกพาธจะถูกตรวจสอบบน **ไฟล์ปลายทางจริง** ด้วย `realpathSync` เพื่อให้มั่นใจว่าอยู่ภายใน 3 โฟลเดอร์นี้เท่านั้น (ปฏิเสธ symlink หรือ junction ที่ชี้ออกนอกขอบเขต)
   - ปริมาณหน้าต่างบริบทที่ใช้อยู่ดึงจากขั้นตอน `PLANNER_RESPONSE` ล่าสุดที่มีค่ามากกว่าศูนย์:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - ฟังก์ชัน `analyzeConversation()` เป็นแบบอ่านอย่างเดียว 100%: การรีเฟรช UI ทุก 2 วินาที (8 วินาทีเมื่ออยู่เบื้องหลัง) **ไม่มีการเขียนดิสก์** และ **ไม่เรียก LLM**
2. **การแยกหมวดหมู่ตรงตามยอดจริงและการรีเซ็ตหลัง `CHECKPOINT`:**
   - ส่วนคงที่ (`ไฟล์หน่วยความจำ / Rules` วัดตรง 1:1 สูงสุดตามงบ `20K` ของ Antigravity, `Skills`, `เอเจนต์กำหนดเอง`, `คำสั่งระบบ`, และสคีมา `MCP`) คงค่าจริงไว้โดยไม่ปรับสัดส่วน
   - ส่วนพลวัต (`ข้อความ`, `เครื่องมือ MCP`, `เครื่องมือระบบ`, `สรุป Checkpoint`, และ `ตั้งแต่การอัปเดตล่าสุด`) ปรับสัดส่วนให้ผลรวมของแถวที่ใช้งานอยู่เท่ากับ `currentContextTokens` ตรงตามจำนวนเต็มเป๊ะ
   - เมื่อมีการบีบอัด `CHECKPOINT` ตัวสะสมส่วนพลวัตจะรีเซ็ตและเปิดสถานะ `awaitingPostCheckpoint` เพื่อระงับการแจ้งเตือนจากค่าเก่าจนกว่าจะได้ผลวัดบวกแรกของรอบใหม่
3. **กลไก `คัดลอก /compact และทำต่อ` ที่เข้ากันได้กับช่องแชท Antigravity:**
   - ช่องพิมพ์ของ Antigravity จะเริ่มบีบอัด `CHECKPOINT` แท้ก็ต่อเมื่อเลือก `/compact` จากชิปคำสั่งสีน้ำเงินของระบบเท่านั้น (การวาง `/compact ` ที่มีช่องว่างต่อท้ายหรือ `/compact <คำสั่ง>` จะถูกส่งเป็นข้อความธรรมดาโดยไม่บีบอัด)
   - การคลิก **`คัดลอก /compact และทำต่อ`** จะคัดลอก `/compact` ตรงตัว 8 อักขระเพื่อให้กดวาง (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) ได้ทันที พร้อมเรียกเครื่องมือเฉพาะแอป `app_set_compact_continue` เพื่อตั้งแฟล็กใช้ครั้งเดียวอายุ 15 นาทีใน `conv/<id>.json` เมื่อ `CHECKPOINT` เสร็จสิ้นและ Antigravity เรียก `Stop` hook ไฟล์ `hooks/track-context.mjs` จะใช้แฟล็กแบบ atomic และส่งคำสั่งให้ AI ทำงานต่อในภาษาที่คุณเลือกไว้
4. **ตัวคุมเกณฑ์ที่ไม่ล็อกผู้ใช้และปลอดภัยต่อเอเจนต์ลูก:**
   - โหมดเริ่มต้น (`auto_compact`) ส่งคำแนะนำสั้น ๆ ให้โมเดลตอบกระชับโดยไม่ล็อกแชท
   - โหมดเสริม `pause_at_limit` จะหยุดชั่วคราว **เฉพาะ** ลูปเครื่องมือภายใน (`invocationNum >= 1`) ไม่เกิน 1 ครั้งต่อรอบ checkpoint โดย **ไม่เคย** บล็อกข้อความที่คุณพิมพ์ (`invocationNum === 0`) และ **ยกเว้น** subagent กับเวิร์กเกอร์ `/swarm` เสมอ
5. **ชุดวินิจฉัยเชิงลึกและตัวตรวจสอบสภาพแวดล้อม (เปิดดูได้ทั้ง 8 ส่วนในคลิกเดียว):**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — ภาพหน้าจอส่วนวินิจฉัยเชิงลึกทั้ง 8 รายการแบบเปิดเต็ม" width="480" />
</p>

---

## ระบบหลายภาษา (15 ภาษา)

Context Monitor รวม **ชุดภาษา 15 ภาษาแบบไม่พึ่งไลบรารีภายนอก** ไว้ใน `plugin/lib/i18n.mjs` พร้อมระบบซิงก์ตามภาษาของโฮสต์อัตโนมัติและสำรองเป็นภาษาอังกฤษ:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — เมนูเลือก 15 ภาษาและตัวอย่างการแสดงผลภาษาอังกฤษ เวียดนาม และญี่ปุ่น" width="100%" />
</p>

- **โหมด `Auto` เป็นค่าเริ่มต้น (`language: "auto"`):** ตรวจจับภาษาที่ใช้อยู่จาก Antigravity App (`hostContext.locale`) หรือ Antigravity IDE (`vscode.env.language`), แปลงรหัส BCP-47 (เช่น `th-TH` → `th`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`) และใช้ **English (`EN`)** หากไม่ตรงกับ 15 ภาษา
- **สลับภาษาด้วยตนเองได้ใน 1 คลิก (`TH ▾` / `EN ▾` บนส่วนหัว):** เมนูมาตรฐาน WAI-ARIA `role="listbox"` รองรับปุ่มลูกศร `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, และ `Escape` บันทึกลง `prefs.json` และซิงก์สองทางระหว่าง **Antigravity App**, **Antigravity IDE**, และ **Terminal CLI**
- **แปลครบทุกพื้นผิวและจัดรูปแบบตัวเลขเหมาะสม:** ใช้พจนานุกรมเดียวกันทั้งแผงด้านข้าง, แถบสถานะและทูลทิป IDE, แถบโทเค็นในแชท, การแจ้งเตือนเกณฑ์, คำสั่งทำงานต่อหลัง `/compact`, สรุป `/context`, ปุ่ม **คัดลอกรายงาน**, และ `cli.mjs --lang` โดยภาษาไทยและอีก 13 ภาษาสากลใช้หน่วย **`K / M / B`** กับจุดทศนิยม `.` (`328.4K`, `1.48M`, `64.1%`) ส่วนภาษาเวียดนามใช้ **`N / Tr / Tỷ`** กับจุลภาค `,`

| รหัส | ชื่อภาษา | โลแคล (`Intl`) | หน่วยโทเค็น | รหัส | ชื่อภาษา | โลแคล (`Intl`) | หน่วยโทเค็น |
|---|---|---|---|---|---|---|---|
| `EN` | English *(ค่าเริ่มต้น)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | **ไทย** | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## ขอบเขตแพลตฟอร์มและความเป็นส่วนตัว

Context Monitor ยึดมั่นในขอบเขตปลั๊กอินที่เผยแพร่ไว้ของ Google Antigravity อย่างตรงไปตรงมา (ดูเพิ่มเติมที่ [ขอบเขตแพลตฟอร์มและบทเรียนเชิงเทคนิค](../PLATFORM_BOUNDARIES.md) และ [นโยบายความเป็นส่วนตัว](../../PRIVACY.md)):

| ความสามารถ | สถานะ | พฤติกรรมทางเทคนิคตามจริง |
|---|---|---|
| โทเค็นบริบทจริง, อัตราแคช, เอาต์พุต, `/swarm` และ subagent แบบเรียลไทม์ | **รองรับเต็มรูปแบบ** | อ่านตรงจากไฟล์ `transcript.jsonl`, `swarm/members.json`, และ `subagents/*.json` บนเครื่องของคุณ |
| ยอดใช้โทเค็นสะสมบนเครื่องรอบ 5 ชม. และ 7 วัน (แยกตามโปรเจกต์และโมเดล) | **รองรับเต็มรูปแบบ** | รวมยอดบนเครื่องจากไฟล์บันทึกเซสชันทั้งหมดที่จัดเก็บอยู่ในอุปกรณ์ของคุณ |
| `% โควต้ารายสัปดาห์ / 5 ชม.` อย่างเป็นทางการของบัญชี Google AI | **ไม่กล่าวอ้าง** | เป็นข้อมูลส่วนตัวของ Google และ Antigravity ไม่มี API สาธารณะ Context Monitor จะไม่แอบตรวจสอบ endpoint ที่ไม่เปิดเผย — โปรดดูตัวบ่งชี้ **Usage** ของ Antigravity โดยตรง |
| การสั่งบีบอัด `CHECKPOINT` แท้โดยอัตโนมัติผ่านปุ่มหรือ hook | **ไม่รองรับบน App** | ทดสอบยืนยันแล้วบน Antigravity App ว่าทั้ง `app.sendMessage('/compact')` และ sidecar ไม่สามารถสั่งบีบอัดแท้ได้ จึงใช้ปุ่ม **`คัดลอก /compact และทำต่อ`** เพื่อคัดลอก `/compact` สำหรับการบีบอัดแท้ใน 2 จังหวะ (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) แล้วให้ `Stop` hook สั่งทำงานต่ออัตโนมัติ |
| การส่งข้อมูลออกอินเทอร์เน็ต, Telemetry หรือ Analytics | **เป็นศูนย์ (`0`)** | ไม่มีปลายทางระยะไกล; `_meta.ui.csp` กำหนด allowlist ว่างทั้งหมด (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), ฝัง SHA-256 CSP ตอนบิลด์, และใช้ Zod `jitless: true` (ตรวจสอบแล้วว่าเกิด `0` ข้อผิดพลาด CSP บน Chrome) |
| การจำกัดข้อมูลที่ส่งกลับไปยังโมเดล (`open_context_monitor`) | **บังคับใช้เข้มงวด** | ส่งเฉพาะ allowlist ตัวเลข 10 คีย์เท่านั้นกลับให้ LLM — ตัดชื่อแชท, ข้อความคำสั่งดิบ, พาธโฟลเดอร์บนเครื่อง, ชื่อเครื่อง, คำสั่ง/URL ของ MCP และรายชื่อแชทอื่นออกทั้งหมด |
| การแก้ไขไฟล์ `~/.gemini/config/config.json` | **ไม่เคยแก้ไข** | Antigravity ค้นพบ `~/.gemini/config/plugins/context-monitor/` โดยอัตโนมัติ Context Monitor เพียงอ่าน `config.json` เพื่อตรวจหาปลั๊กอินที่ถูกปิดใช้งานเท่านั้น |

---

## การติดตั้งและการถอนการติดตั้ง

### ข้อกำหนดเบื้องต้น

- **ผู้ใช้ทั่วไป (รันไทม์พร้อมใช้งาน ไม่ต้องใช้ `npm`):** ติดตั้ง Google Antigravity และ **Node.js 18+** (`node -v`) ไม่จำเป็นต้องรัน `npm install` หรือติดตั้งเครื่องมือคอมไพล์ใด ๆ
- **ผู้ร่วมพัฒนาที่ต้องการบิลด์จากซอร์สโค้ด:** ต้องใช้ **Node.js 20+** (เนื่องจาก `@modelcontextprotocol/ext-apps@1.7.5` กำหนด `engines.node >= 20`) และ `npm`

ตรวจสอบเวอร์ชัน Node.js ของคุณก่อนเริ่มติดตั้ง:

```bash
node -v
```

**ผลลัพธ์ที่คาดหวัง:** แสดงเวอร์ชัน `v18.x.x` หรือใหม่กว่า (เช่น `v20.20.2` หรือ `v22.24.0`)

### วิธีที่ 1 — ติดตั้งจากรีโพซิทอรีที่โคลนไว้หรือไฟล์ที่แตกซิปแล้ว (แนะนำ)

วิธีนี้ใช้งานได้ทันทีจากโฟลเดอร์ที่ `git clone` หรือแตกไฟล์ ZIP/tarball จาก GitHub Release รวมถึงพาธโฟลเดอร์ที่มีช่องว่าง

1. เปิดเทอร์มินัลแล้วย้ายไปยังโฟลเดอร์รากของโปรเจกต์:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(ไม่บังคับ)* ดูตัวอย่างขั้นตอนทั้งหมดก่อนโดยไม่แก้ไขไฟล์ใด ๆ:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. รันตัวติดตั้งแบบไม่ต้องใช้ `npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**ผลลัพธ์ที่คาดหวัง:** ตัวติดตั้งจะตรวจสอบสิทธิ์โฟลเดอร์ปลายทางและไฟล์ `extensions.json` ของ IDE ล่วงหน้า จัดเตรียมและตรวจสอบบันเดิลในพื้นที่ staging (ตรวจสอบไฟล์บังคับไม่ว่างเปล่า, ไวยากรณ์ JS, ทดสอบ MCP stdio จริงทั้ง `initialize` + สัญญา `tools/list` สำหรับโหมดข้อความ `1` เครื่องมือและโหมด MCP Apps UI `5` เครื่องมือ รวมถึงตรวจความตรงกันของ `resources/read` กับ `server/ui.html` ใน staging) ก่อนสลับติดตั้งแบบ atomic เข้าสู่ `~/.gemini/config/plugins/context-monitor/` หากตรวจพบ **Antigravity IDE** จะติดตั้งส่วนขยาย IDE ให้ด้วย (และย้อนกลับการเปลี่ยนแปลง App, IDE และรีจิสทรีโดยอัตโนมัติหากการลงทะเบียน IDE ล้มเหลว) จากนั้นแสดงข้อความ `[install] SUCCESS! Context Monitor is ready.` พร้อมรหัสออก `0`

**แฟล็กเสริมสำหรับ `install.mjs`:**
- `--dry-run`: ตรวจสอบความเป็นเจ้าของปลายทางและ `extensions.json` ของ IDE โดยไม่เขียนไฟล์
- `--skip-refresh`: ข้ามการส่งสัญญาณ loopback `RefreshMcpServers` ในเครื่อง
- `--skip-ide`: ติดตั้งเฉพาะปลั๊กอินสำหรับ Antigravity App/CLI
- `--target <path>`: ติดตั้งลงในโฟลเดอร์ว่างหรือโฟลเดอร์ Context Monitor ที่มีอยู่เดิม
- `--ide-ext-dir <path>`: ติดตั้งส่วนขยาย IDE ลงในโฟลเดอร์ส่วนขยายที่ระบุ

### วิธีที่ 2 — ติดตั้งโดยตรงจาก GitHub (โคลนและติดตั้งในคำสั่งเดียว)

โคลนรีโพซิทอรีทางการลงในโฟลเดอร์ชั่วคราว รันตัวติดตั้งแบบไม่ใช้ `npm` แล้วลบโฟลเดอร์ชั่วคราวให้อัตโนมัติ:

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

### วิธีที่ 3 — ติดตั้งผ่าน Antigravity CLI (`agy plugin`) หรือคัดลอกด้วยตนเอง

ตาม [คู่มือ Google Antigravity Build Plugins](https://antigravity.google/docs/build-plugins/) ให้รันจากโฟลเดอร์รากของรีโพซิทอรี:

```bash
# ตรวจสอบความถูกต้องตามสคีมาปลั๊กอินของ Google Antigravity บนเครื่องอย่างเข้มงวด
agy plugin validate --strict ./plugin

# ติดตั้งบันเดิลปลั๊กอินผ่าน Antigravity CLI อย่างเป็นทางการ
agy plugin install ./plugin

# ตรวจสอบรายการที่ติดตั้งแล้ว
agy plugin list
```

> **หมายเหตุสำคัญด้านการตรวจสอบ:** การผ่านตัวตรวจสอบเข้มงวดบนเครื่อง (`agy plugin validate --strict ./plugin`) เป็นเพียงการยืนยันว่าโครงสร้างและสคีมาของปลั๊กอินถูกต้องตามข้อกำหนดบนเครื่องเท่านั้น **ไม่ได้หมายความหรือสื่อถึง** การอนุมัติ การรับรอง หรือการเผยแพร่บน Google Antigravity Marketplace แต่อย่างใด

หรือคัดลอกโฟลเดอร์ `plugin/` ด้วยตนเองไปยัง:
- **ทั้งเครื่อง (ทุก workspace):** `~/.gemini/config/plugins/context-monitor/`
- **เฉพาะโปรเจกต์เดียว:** `.agents/plugins/context-monitor/`

*(การติดตั้งตรงผ่าน `agy plugin` หรือคัดลอกเองจะเรียก `"command": "node"` จาก `plugin/mcp_config.json` จึงจำเป็นต้องมี Node.js 18+ อยู่ใน `PATH` ส่วน Lifecycle hooks มีตัวเรียก `bin/run-node.cmd` และ `bin/run-node.sh` รวมไว้ให้เรียบร้อยแล้ว)*

### วิธีที่ 4 — ติดตั้งไฟล์ `.vsix` แยกสำหรับ Antigravity IDE

1. ใน Antigravity IDE เปิด **Extensions → `...` → Install from VSIX...**
2. เลือกไฟล์ `ide-extension/dist/context-monitor-ide.vsix`
3. รันคำสั่ง **Developer: Reload Window** (`Ctrl+Shift+P` บน Windows/Linux หรือ `Cmd+Shift+P` บน macOS)

### วิธีเปิดใช้งานหลังติดตั้ง

- พิมพ์ **`/context`** ในหน้าต่างแชทใดก็ได้ของ Antigravity (หรือคลิก **`+` → Context Monitor** ในแผงด้านข้าง) หรือคลิกไอคอน **Context Monitor** / แถบสถานะใน Antigravity IDE
- การตั้งค่าที่บันทึกไว้จะอยู่ในโฟลเดอร์สถานะของปลั๊กอิน (`~/.gemini/antigravity/plugin_data/context-monitor/` สำหรับการติดตั้งผ่าน Marketplace/`agy` หรือ `~/.gemini/config/context-monitor-state/` สำหรับการติดตั้ง App จาก GitHub, IDE และ Terminal CLI) พร้อมซิงก์ `prefs.json` สองทางระหว่างทั้งสองตำแหน่ง

### การถอนการติดตั้งและการลบข้อมูลแบบเลือกได้

การถอนการติดตั้งค่าเริ่มต้นจะลบเฉพาะโค้ดปลั๊กอินที่ติดตั้งไว้โดย **ยังคงรักษา** การตั้งค่าและข้อมูลเซสชันของคุณเอาไว้ รวมถึงข้อมูล `.state/` รุ่นเก่าที่อยู่ในโฟลเดอร์ปลั๊กอินเดิม เพื่อให้การติดตั้งใหม่หรือการใช้งานผ่านอีกช่องทาง (App หรือ IDE) ไม่สูญเสียการตั้งค่า

#### ลำดับความสำคัญของพาธสถานะและพฤติกรรมของแฟล็กถอนการติดตั้ง

Context Monitor ค้นหาโฟลเดอร์สถานะที่ใช้งานตามลำดับต่อไปนี้:

1. `CONTEXT_MONITOR_STATE_DIR` (เมื่อกำหนดไว้โดยตรง) หากไม่มีจะใช้
2. ตัวแปรจากโฮสต์ `PLUGIN_DATA` หรือ `ANTIGRAVITY_PLUGIN_DATA` (โดยทั่วไปคือ `~/.gemini/antigravity/plugin_data/context-monitor/` สำหรับ Marketplace / `agy plugin`) หากไม่มีจะใช้
3. `~/.gemini/config/context-monitor-state/` (ใช้ร่วมกันระหว่าง App ที่ติดตั้งจาก GitHub, Antigravity IDE และ Terminal CLI)

| โหมดหรือแฟล็ก | พฤติกรรมที่ผ่านการทดสอบแล้ว |
|---|---|
| **ถอนการติดตั้งค่าเริ่มต้น** *(ไม่ใส่ `--remove-data`)* | ลบปลั๊กอิน App ที่ติดตั้งไว้และส่วนขยาย Antigravity IDE ค่าเริ่มต้นที่ตรวจพบ โดย **เก็บรักษา** โฟลเดอร์สถานะภายนอกไว้ หากในโฟลเดอร์ปลั๊กอินเดิมยังมีไฟล์ `.state/` รุ่นเก่า (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, หรือ `conv/*.json`) ตัวถอนการติดตั้งจะย้ายไฟล์เหล่านั้นไปยังโฟลเดอร์สถานะที่คำนวณได้ (หรือโฟลเดอร์ข้างเคียง `<target>.state-preserved` สำหรับปลายทางกำหนดเองที่ไม่มี override แยก) พร้อมตรวจสอบแฮช SHA-256 ทุกไฟล์ก่อนลบโฟลเดอร์ปลั๊กอิน เพื่อให้การติดตั้งใหม่สามารถอ่านค่าเดิมกลับมาได้ครบถ้วน หากพบไฟล์ชนกันที่ปลายทาง ข้อผิดพลาดขณะคัดลอก/สำรอง หรือไฟล์ถูกล็อก คำสั่งจะหยุดด้วยรหัสออกที่ไม่ใช่ศูนย์ เก็บ `.state/` ต้นฉบับไว้ครบ และรายงานส่วนที่ค้างอยู่ |
| **`--dry-run`** | ดำเนินการตรวจสอบความเป็นเจ้าของ ขอบเขตปลายทางกำหนดเอง พาธสถานะที่คำนวณได้ และความขัดแย้งของ `.state/` รุ่นเก่าแบบเดียวกับการถอนการติดตั้งจริงทุกประการ พร้อมพิมพ์แผนการดำเนินการ (รวมถึงสำเนาโปรไฟล์ที่ยังคงอยู่) โดยไม่แก้ไขไฟล์ใดเลย |
| **`--remove-data`** | ลบ **เฉพาะโฟลเดอร์สถานะของปลั๊กอินเพียงโฟลเดอร์เดียวที่คำนวณได้** สำหรับการติดตั้งเป้าหมายนั้น (ตามลำดับ 3 ขั้นด้านบน) รวมถึง `.state/` รุ่นเก่าที่อยู่ภายในโฟลเดอร์ปลั๊กอินที่ถูกลบ **หมายเหตุเรื่องสำเนาคู่ขนานโฮสต์/ส่วนกลาง:** หากก่อนหน้านี้คุณใช้งานทั้ง Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) และ App GitHub/IDE/CLI (`~/.gemini/config/context-monitor-state/`) การรัน `--remove-data` ในเชลล์ปกติจะลบเฉพาะ `~/.gemini/config/context-monitor-state/` โดยคง `~/.gemini/antigravity/plugin_data/context-monitor/` ไว้ (และในทางกลับกันเมื่อตั้งค่า `PLUGIN_DATA` หรือ `ANTIGRAVITY_PLUGIN_DATA`) คำสั่งจะพิมพ์พาธสำเนาที่ไม่ได้ลบไว้ให้ชัดเจนเพื่อให้คุณลบเพิ่มเติมเองได้หากต้องการ |
| **`--keep-prefs`** | คัดลอกไฟล์ `prefs.json` ล่าสุดที่อ่านได้ภายในขอบเขตเป้าหมายไปยัง `~/.gemini/config/context-monitor-prefs.backup.json` (หรือข้างโฟลเดอร์ override/ปลายทางสำหรับปลายทางกำหนดเอง) ตรวจสอบทั้งความถูกต้องของ JSON และตรวจทานแฮช SHA-256 แบบไบต์ต่อไบต์ และยกเลิกการทำงานด้วยรหัสออกที่ไม่ใช่ศูนย์โดยไม่ลบไฟล์ใดหากการสำรองล้มเหลว |
| **ปลายทางกำหนดเอง** (`--target <path>`, `--ide-ext-dir <path>`, หรือสำเนาที่ติดตั้งเองในพาธกำหนดเอง) | ส่งผล **เฉพาะ** การติดตั้งนั้น (การระบุ `--ide-ext-dir` โดยไม่ระบุ `--target` จะไม่แตะปลั๊กอิน App ค่าเริ่มต้น) การใช้ `--remove-data` กับปลายทางกำหนดเองจะถูก **ปฏิเสธ** (หยุดด้วยรหัสออกที่ไม่ใช่ศูนย์ก่อนลบโปรแกรมหรือแตะข้อมูล) เว้นแต่จะตั้งค่า `CONTEXT_MONITOR_STATE_DIR` ชี้ไปยังโฟลเดอร์เฉพาะที่มี **พาธจริงหลังแปลง (`realpath`)** ไม่ซ้อนทับกับสถานะส่วนกลาง (`~/.gemini/config/context-monitor-state/`), ข้อมูลปลั๊กอินของโฮสต์ (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), โฟลเดอร์ฐานที่ได้รับการปกป้อง, symlink หรือไฟล์ของโปรแกรมอื่น |

#### กรณีติดตั้งจาก GitHub หรือโฟลเดอร์ในเครื่อง (`node install.mjs`)

`install.mjs` จะคัดลอกสคริปต์ `uninstall.mjs` แบบพึ่งพาตัวเองไว้ใน `~/.gemini/config/plugins/context-monitor/` จึงถอนการติดตั้งได้แม้ลบโฟลเดอร์ซอร์สโค้ดออกไปแล้ว

1. *(ไม่บังคับ)* ดูตัวอย่างแผนการถอนการติดตั้ง การย้าย `.state/` รุ่นเก่า และการตรวจขอบเขตโดยไม่แก้ไฟล์ใด:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. รันการถอนการติดตั้งค่าเริ่มต้น (ลบปลั๊กอิน App และส่วนขยาย IDE ค่าเริ่มต้น; รักษาโฟลเดอร์สถานะภายนอกและย้าย `.state/` รุ่นเก่าพร้อมตรวจสอบ SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(ไม่บังคับ)* ลบโฟลเดอร์สถานะของปลั๊กอินที่คำนวณได้พร้อมการถอนการติดตั้ง (เพิ่ม `--keep-prefs` เพื่อสำรองและตรวจ SHA-256 ให้ `prefs.json` ก่อนลบ):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - หากคุณเคยใช้ Marketplace/`agy plugin` ด้วยและต้องการลบสำเนาข้อมูลฝั่งโฮสต์ที่เหลืออยู่ ให้ลบเฉพาะ `~/.gemini/antigravity/plugin_data/context-monitor/` เท่านั้น (ห้ามลบโฟลเดอร์แม่ `plugin_data/` เด็ดขาด)

**ผลลัพธ์ที่คาดหวัง:** ในโหมดค่าเริ่มต้น คำสั่งจะลบ `~/.gemini/config/plugins/context-monitor/` (และรายการส่วนขยาย IDE ค่าเริ่มต้นหากพบ), รักษาหรือย้ายข้อมูลสถานะพร้อมยืนยัน SHA-256 และจบการทำงานด้วยรหัส `0` หากพบไฟล์ถูกล็อกหรือความขัดแย้งของ `.state/` รุ่นเก่า คำสั่งจะออกด้วยรหัสที่ไม่ใช่ศูนย์ รักษาไฟล์เดิมไว้ครบ และแสดงพาธที่ต้องจัดการก่อนลองใหม่

#### กรณีติดตั้งผ่าน Google Antigravity Marketplace หรือ `agy plugin`

1. ลบปลั๊กอินผ่าน **Customizations > Installed** หรือรันคำสั่ง:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(ไม่บังคับ)* หากต้องการลบสำเนาโฟลเดอร์สถานะของ Context Monitor ให้ลบเฉพาะโฟลเดอร์ของปลั๊กอินนี้เท่านั้น (ห้ามลบโฟลเดอร์แม่ `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### กรณีติดตั้ง `.vsix` แยกบน Antigravity IDE

1. ถอนการติดตั้ง **Context Monitor — Meta Mind** จากหน้า Extensions ของ IDE แล้วรีโหลดหน้าต่าง (**Developer: Reload Window**)
2. *(ไม่บังคับ)* หากต้องการลบสถานะที่แชร์ระหว่าง IDE และ CLI ให้ลบ `~/.gemini/config/context-monitor-state/` (และลบ `~/.gemini/antigravity/plugin_data/context-monitor/` เพิ่มเติมหากเคยใช้ Marketplace/`agy` ด้วย)

---

## โหมด Terminal CLI

ติดตามการใช้บริบทโดยตรงผ่าน **PowerShell, Windows Terminal, macOS Terminal/iTerm2 หรือ Linux/tmux** ด้วย **0 โทเค็น AI เพิ่มเติม** ในภาษาไทย (`--lang th`):

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang th
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang th
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang th
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang th
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang th
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang th
  ```

| แฟล็ก | คำอธิบาย |
|---|---|
| `--watch`, `-w` | รีเฟรชแดชบอร์ดเรียลไทม์อย่างต่อเนื่องในหน้าจอเดิม |
| `--interval <1..60>` | ช่วงเวลารีเฟรชเป็นวินาทีสำหรับ `--watch` (ค่าเริ่มต้น: `2`) |
| `--oneline` | สรุปบรรทัดเดียวแบบกะทัดรัดสำหรับพรอมต์เชลล์หรือแถบสถานะ `tmux` |
| `--list` | แสดงรายการบทสนทนาล่าสุดข้ามทุก workspace (ไม่รวมเวิร์กเกอร์ลูก) |
| `--conv <id>` | ระบุ UUID ของบทสนทนาที่ต้องการเจาะจง |
| `--lang <code>` | กำหนดภาษาที่แสดงผล (`th`, `en`, `vi`, `id`, `hi`, `ja`, `ko`, `zh-CN` และอื่น ๆ) |
| `--json` | ส่งออกภาพรวมแบบ JSON ที่คัดกรองความลับแล้ว (แสดงเฉพาะ origin สำหรับ MCP) |
| `--no-color` | ปิดสี ANSI เพื่อส่งต่อผ่าน pipe หรือบันทึกลงไฟล์ล็อก |

---

## สมรรถนะที่วัดได้จริง

*(วัดผลบน Windows 11 x64, Node.js v26.5.0 ด้วยไฟล์จำลอง JSONL ขนาด 8.60 MB / 14,000 บรรทัด):*
- **Warm cache hit (ไฟล์ไม่เปลี่ยนแปลง โพรเซส MCP/IDE ที่เปิดค้างไว้):** `~3.5–4.7 ms` (`parseTranscriptCached` ข้ามการอ่านดิสก์ด้วยคีย์ `(mtimeMs, size, ino)`)
- **การอ่านเพิ่มแบบ Incremental 1 บรรทัด (โพรเซส MCP/IDE ที่เปิดค้างไว้):** `~4.1–6.4 ms` (อ่านเฉพาะไบต์ใหม่ที่เพิ่มท้ายไฟล์จาก offset ล่าสุดแทนการอ่านซ้ำทั้ง 8.60 MB)
- **Cold full parse (8.60 MB / 14,000 บรรทัด):** `~35–53 ms`
- **Cold lifecycle hook (`node hooks/track-context.mjs` บนไฟล์ 8.60 MB):** ค่ามัธยฐาน `~150 ms` (`140–162 ms` จากการรันเย็น 5 ครั้ง รวมเวลาเปิด Node.js และการอ่านไฟล์เต็มรูปแบบ)

---

## การร่วมพัฒนาและการบิลด์จากซอร์สโค้ด

**ข้อกำหนดเบื้องต้นสำหรับผู้ร่วมพัฒนา:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` กำหนด `engines.node >= 20`) และ `npm`

ไฟล์พร้อมรันทั้งหมด (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) รวมถึง `THIRD_PARTY_NOTICES.md` ถูกบิลด์ล่วงหน้าไว้แล้วเพื่อให้ผู้ใช้ทั่วไปไม่ต้องรัน `npm install`

GitHub Actions CI ตรวจสอบ 2 ระดับ:
- **การทดสอบรันไทม์พร้อมใช้งานแบบไม่ใช้ `npm`:** `windows-latest`, `macos-latest` และ `ubuntu-latest` บน **Node 18, 20 และ 22**
- **การบิลด์จากซอร์สโค้ด, audit, ตรวจความตรงกันระดับไบต์ และชุดทดสอบ Regression เต็มรูปแบบ:** `windows-latest`, `macos-latest` และ `ubuntu-latest` บน **Node 20 และ 22**

รันจากโฟลเดอร์รากของรีโพซิทอรี:

```bash
# 1. ติดตั้งแพ็กเกจบิลด์ตาม lockfile และบิลด์บันเดิลทั้งหมด + ประกาศสิทธิ์ใหม่ (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. รันชุดทดสอบอัตโนมัติครบทุกเคส
node tests/verify-all.mjs

# 3. รันตัวตรวจสอบสคีมาและความสอดคล้องด้วย Node บนเครื่อง
node scripts/validate-plugin-fallback.mjs

# 4. รันตัวตรวจสอบเข้มงวดของ Google Antigravity CLI (เมื่อติดตั้ง agy แล้ว)
agy plugin validate --strict plugin

# 5. ตรวจสอบความต่างและปรับใช้กับ Antigravity App & IDE บนเครื่องอย่างปลอดภัย
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## เอกสารประกอบ

### ภาษาไทย
- [ภาพรวมและเริ่มต้นใช้งาน (หน้านี้)](./README.md)
- [คู่มือฉบับละเอียด หลักการทำงาน และวิธีแก้ปัญหา](./GUIDE.md)

### เอกสารเทคนิคหลัก (ภาษาอังกฤษและภาษาเวียดนาม)
- [เอกสารหลักภาษาอังกฤษ (English)](../../README.md) · [ภาพรวมภาษาเวียดนาม (Tiếng Việt)](../../README.vi.md)
- [หลักการทำงานเชิงเทคนิคและระบบหลายภาษา (EN)](../HOW_IT_WORKS.md)
- [ภาพรวมสถาปัตยกรรมระบบ](../ARCHITECTURE.md)
- [สัญญาข้อมูลและสคีมา](../DATA_CONTRACTS.md)
- [ขอบเขตแพลตฟอร์มและบทเรียนเชิงเทคนิค](../PLATFORM_BOUNDARIES.md)
- [คู่มือแก้ปัญหา (EN)](../TROUBLESHOOTING.md)
- [รายการตรวจสอบความพร้อมสำหรับ Marketplace](../MARKETPLACE_READINESS.md)
- [คู่มือการเผยแพร่บน GitHub และ Marketplace (EN / VI)](../GITHUB_RELEASE_GUIDE.md)
- [บันทึกการเปลี่ยนแปลง (Changelog)](../../CHANGELOG.md)

---

## ผู้ดูแล สัญญาอนุญาต และประกาศทางกฎหมาย

- **ผู้พัฒนาและผู้ดูแล:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **สัญญาอนุญาตซอฟต์แวร์:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`) โปรดทราบว่านี่คือสัญญาอนุญาตแบบเปิดเผยซอร์สโค้ดเพื่อการใช้งานที่ไม่ใช่เชิงพาณิชย์ (**ไม่ใช่**สัญญาอนุญาตโอเพนซอร์สที่รับรองโดย OSI)

| กรณีการใช้งาน | อนุญาตหรือไม่ |
|---|---|
| ใช้ส่วนตัว การเรียนรู้ งานวิจัย งานอดิเรก และโปรเจกต์ไม่แสวงหากำไร | **อนุญาต — ฟรี** |
| ตรวจสอบซอร์สโค้ด แจ้งบั๊ก และส่ง Pull Request | **อนุญาต** *(ดู [แนวทางการร่วมพัฒนา](../../CONTRIBUTING.md))* |
| ใช้งาน ดัดแปลง และแจกจ่ายต่อแบบไม่ใช่เชิงพาณิชย์ โดยคงไฟล์ `LICENSE`, `NOTICE`, `TRADEMARK.md` และ `THIRD_PARTY_NOTICES.md` ไว้ครบถ้วน | **อนุญาต** *(ภายใต้เงื่อนไขของ [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| ใช้งานเชิงพาณิชย์ นำไปขายต่อ รวมในคอร์สหรือแพ็กเกจแบบเก็บเงิน ให้บริการ SaaS หรือเรียกเก็บค่าธรรมเนียม | **ไม่อนุญาต** — ต้องได้รับสัญญาอนุญาตเชิงพาณิชย์เป็นลายลักษณ์อักษร (<contact@metamind.vip>) |
| ใช้ชื่อหรือโลโก้ **Meta Mind** กับ fork หรือเวอร์ชันแจกจ่ายที่ไม่เป็นทางการ | **ไม่อนุญาต** *(ดู [แนวทางเครื่องหมายการค้า](../../TRADEMARK.md))* |

- [ประกาศลิขสิทธิ์และการให้เครดิต (NOTICE)](../../NOTICE)
- [ประกาศซอฟต์แวร์โอเพนซอร์สบุคคลที่สาม (THIRD_PARTY_NOTICES)](../../THIRD_PARTY_NOTICES.md)
- [นโยบายความเป็นส่วนตัว (ทำงานบนเครื่องเท่านั้นและขอบเขตปลั๊กอิน–โฮสต์)](../../PRIVACY.md)
- [นโยบายความปลอดภัย (SECURITY)](../../SECURITY.md)
- [แนวทางเครื่องหมายการค้า (TRADEMARK)](../../TRADEMARK.md)
- [แนวทางการร่วมพัฒนา (CONTRIBUTING)](../../CONTRIBUTING.md)
- [คู่มือการขอรับความช่วยเหลือ (SUPPORT)](../../SUPPORT.md)
- **ข้อจำกัดความรับผิดชอบ:** โครงการชุมชนอิสระโดย **Meta Mind** ไม่มีส่วนเกี่ยวข้อง ไม่ได้รับการรับรอง และไม่ได้รับการสนับสนุนจาก Google LLC ทั้งนี้ Google และ Google Antigravity เป็นเครื่องหมายการค้าของ Google LLC
