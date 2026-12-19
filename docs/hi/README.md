# Google Antigravity के लिए Context Monitor (`v3.6.0`) — Meta Mind द्वारा

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | **हिन्दी**

[![संस्करण](https://img.shields.io/badge/version-3.6.0-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![भाषाएँ](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![प्लेटफ़ॉर्म](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](../HOW_IT_WORKS.md)
[![गोपनीयता](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![लाइसेंस](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **लेखक:** David Pham · **ब्रांड:** [Meta Mind](https://metamind.vip) · **ईमेल:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **लाइसेंस:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

**Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, और **Terminal CLI** (Windows, macOS तथा Linux) के लिए एक **रीयल-टाइम**, **15-भाषा** समर्थित, **बिना `npm install`** और **100% स्थानीय (शून्य टेलीमेट्री)** संदर्भ विंडो (context window), प्रॉम्प्ट कैश (prompt cache), तथा **`/swarm`** टोकन टेलीमेट्री मॉनिटर।

[विस्तृत गाइड और समस्या निवारण](./GUIDE.md) · [तकनीकी गाइड (EN)](../HOW_IT_WORKS.md) · [आर्किटेक्चर](../ARCHITECTURE.md) · [प्लेटफ़ॉर्म सीमाएँ](../PLATFORM_BOUNDARIES.md) · [गोपनीयता](../../PRIVACY.md) · [सुरक्षा](../../SECURITY.md) · [लाइसेंस](../../LICENSE)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Google Antigravity के लिए Context Monitor — डार्क और लाइट थीम में बिना कटा पूरा साइड पैनल" width="100%" />
</p>
<p align="center">
  <em>सीधे <code>plugin/server/ui.html</code> से रेंडर किए गए 2× Retina पूर्ण-ऊँचाई दृश्य — पूर्ण रिज़ॉल्यूशन में देखें: <a href="../assets/widget-full-dark.png">डार्क थीम स्क्रीनशॉट</a> · <a href="../assets/widget-full-light.png">लाइट थीम स्क्रीनशॉट</a> · <a href="../assets/widget-diagnostics-expanded.png">विस्तारित डायग्नोस्टिक्स स्क्रीनशॉट</a>।</em>
</p>

---

## 4 सतहों पर एक एकीकृत कोर

Context Monitor पहले से निर्मित, शून्य-निर्भरता बंडल के साथ आता है जो एक ही एनालिटिक्स इंजन (`lib/analyzer.mjs`), 15-भाषा शब्दकोश (`lib/i18n.mjs`), एकल-फ़ाइल UI (`ui.html`), और एकीकृत स्थानीय स्टेट साझा करता है:

| सतह (Surface) | आपको क्या मिलता है | अतिरिक्त AI टोकन लागत |
|---|---|---|
| **Antigravity App** | इंटरैक्टिव साइड पैनल (`aux_pane`) और ग्लोबल साइडबार MCP App (`context-monitor_cm`), मिनिमाइज़्ड-विंडो रिकवरी के साथ टर्न-1 ऑटो-ओपन, चैट में वैकल्पिक शून्य-टोकन स्थिति पंक्ति, `/compact कॉपी कर जारी रखें`, और `/context` स्लैश कमांड। | हर 2 सेकंड के लाइव UI अपडेट और इनलाइन स्टेटस लाइन पर **`0` टोकन** |
| **Antigravity IDE** | नेटिव IDE एक्सटेंशन (अनपैक्ड तथा स्टैंडअलोन `.vsix`): हमेशा दिखने वाला स्टेटस बार (`64.1% · 328.4K/512K` चेतावनी और खतरे के रंगों के साथ), स्थानीयकृत साइडबार पैनल, Remote SSH/WSL URI मिलान और Restricted Mode समर्थन। | **`0` टोकन** |
| **Antigravity CLI (`agy`)** | SEP-1865 क्षमता-नियंत्रित रीड-ओनली `open_context_monitor` टूल (टेक्स्ट-ओनली क्लाइंट पर ऐप-ओनली म्यूटेशन टूल छिपाता और अस्वीकार करता है), `/context` स्किल, और लाइफसाइकिल हुक। | केवल बुलाए जाने पर न्यूनतम 10-कुंजी संख्यात्मक सारांश |
| **Terminal CLI (`cli.mjs`)** | PowerShell, Windows Terminal, macOS Terminal/iTerm2, और Linux/tmux के लिए स्टैंडअलोन लाइव डैशबोर्ड व वॉचर (`--watch`, `--oneline`, `--list`, `--json`)। | **`0` टोकन** |

---

## प्रमुख विशेषताएँ

- **इंक्रीमेंटल बाइट-ऑफ़सेट पार्सर के साथ सटीक रीयल-टाइम टोकन टेलीमेट्री:** सीधे Antigravity के स्थानीय `transcript.jsonl` से `input_tokens`, `cache_read_tokens`, `output_tokens`, और `CHECKPOINT` रिकॉर्ड पढ़ता है। लगातार चलने वाली MCP और IDE प्रक्रियाएँ केवल नए जुड़े अंतिम बाइट्स को पार्स करती हैं (कृत्रिम 8.6 MB / 14,000-लाइन लॉग पर `~4.1–6.4 ms` मापा गया)।
- **ऑटोमैटिक लोकेल सिंक के साथ 15 भाषाएँ:** डिफ़ॉल्ट रूप से `Auto` मोड में चलता है (Antigravity App या IDE की UI भाषा से सिंक होकर अन्यथा **English** पर फ़ॉलबैक करता है) और कीबोर्ड-सुलभ WAI-ARIA भाषा पिकर (`EN ▾` / `HI ▾`) प्रदान करता है। अंतरराष्ट्रीय स्तर पर (हिन्दी सहित) `K / M / B` और वियतनामी में `N / Tr / Tỷ` इकाइयों का उपयोग करता है।
- **सटीक-योग श्रेणी विभाजन और `CHECKPOINT` गणना:** बहुरंगी स्टैक्ड प्रोग्रेस बार और सटीक-योग विवरण (`संदेश`, `MCP टूल`, `सिस्टम टूल`, `Checkpoint सारांश`, `सिस्टम प्रॉम्प्ट`, `Skills`, `कस्टम एजेंट`, `मेमोरी / Rules`, `पिछले अपडेट से`, `8% संकुचन रिज़र्व बफ़र`, `खाली स्थान`) दिखाता है और `CHECKPOINT` होने पर गतिशील श्रेणियों को स्वच्छ रूप से रीसेट करता है।
- **लाइव Subagent और `/swarm` कमांड सेंटर:** `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, और चाइल्ड ट्रांसक्रिप्ट सीधे पढ़कर वास्तविक स्थिति (`चालू` / `प्रतीक्षा` / `पूर्ण` / `बंद`), प्रत्येक एजेंट का संदर्भ बार, सक्रिय कार्य प्रगति, संयुक्त टीम टोकन योग और पूर्ण छूट दिखाता है ताकि बैकग्राउंड वर्कर उपयोगकर्ता सीमा से कभी न रुकें।
- **यूनिवर्सल मॉडल और Orchestrator पहचान:** मॉडल ID को स्वच्छ नामों में बदलता है (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude`, और भविष्य के मॉडल) जिनमें कैलिब्रेटेड संदर्भ सीमाएँ (`512K`, `1M`, `400K`, `200K`), अनुकूली सीमा विस्तार (`> 1.18×`), तथा **Orchestrator** (`Planner → Executor`) हैंडऑफ़ ट्रैकिंग शामिल है।
- **गहन डायग्नोस्टिक्स सूट:** खपत गति और पूर्वानुमान (`कॉम्पैक्ट तक ~N टर्न`), कारण फ़ाइल या कमांड लेबल के साथ **सर्वाधिक टोकन वाले चरण**, **प्रॉम्प्ट कैश स्वास्थ्य** और कैश गिरावट विश्लेषण, स्थानीय **5 घंटे / 7 दिन का रोलिंग उपयोग** (प्रोजेक्ट और मॉडल के अनुसार), तथा **वातावरण निरीक्षक** (MCP सर्वर, Rules बजट, Skills, कस्टम एजेंट, Checkpoint इतिहास, टर्न वृद्धि, सीमा घटनाएँ)।
- **मिनिमाइज़्ड-विंडो रिकवरी के साथ टर्न-1 ऑटो-ओपन:** Antigravity App में हर नए रूट चैट के टर्न 1 पर चुपचाप साइड पैनल खोलता है (IDE, CLI, subagent, `/swarm` वर्कर और सीधे `/context` को स्वतः छोड़ देता है)। यदि टर्न 1 पर विंडो मिनिमाइज़ थी, तो क्रमिक अंतराल पर अधिकतम 8 प्रयास करता है और एक बार जुड़ जाने पर स्थायी रूप से रुक जाता है ताकि मैन्युअल `×` बंद करने का सम्मान बना रहे।
- **स्मार्ट `/compact कॉपी कर जारी रखें` और `Stop` हुक:** ठीक 8 अक्षरों का `/compact` (**अंत में बिना किसी स्पेस के**) कॉपी करता है ताकि पेस्ट करते ही Antigravity का नीला नेटिव `compact` स्लैश-कमांड चिप खुल जाए (`Enter` → `Enter` से नेटिव `CHECKPOINT` संकुचन चलता है), और साथ ही प्रति-सत्र 15-मिनट का वन-शॉट `Stop` हुक फ़्लैग सक्रिय करता है ताकि संकुचन पूरा होते ही एजेंट स्वतः कार्य आगे बढ़ाए।
- **प्रति-विंडो और प्रति-बातचीत अलगाव:** प्रत्येक खुली चैट विंडो अपना स्वतंत्र पैनल लॉक (`🔒 यही चैट`), प्रति-चैट प्राथमिकता ओवरराइड, अलग `conv/<id>.json` स्टेट और क्रॉस-प्रोसेस फ़ाइल लॉक (`withStateLock`) बनाए रखती है। `+ → Context Monitor` से बिना चैट ID के खोलने पर (`bindingSource: 'fallback'`) गलत प्रोजेक्ट से लॉक होने के बजाय `नवीनतम सक्रिय चैट का अनुसरण करें` पर स्विच करता है।
- **WCAG-AA डार्क, लाइट और हाई-कॉन्ट्रास्ट थीम:** होस्ट थीम से सिंक होता है, डार्क, लाइट, High-Contrast और Forced-Colors मोड में `>= 4.5:1` कॉन्ट्रास्ट बनाए रखता है, और `220–360px` संकरे साइड पैनल में बिना क्षैतिज ओवरफ़्लो के फ़िट बैठता है।

---

## Context Monitor कैसे काम करता है

Context Monitor पूरी तरह आपकी स्थानीय मशीन पर चलता है और रीड-ओनली एनालिटिक्स तथा न्यूनतम होस्ट-साइड स्टेट स्टोरेज के बीच सख्त अलगाव रखता है। विस्तृत संचालन विवरण, चारों UI क्षेत्रों के परिचय और समस्या निवारण के लिए [हिन्दी विस्तृत गाइड](./GUIDE.md), [अंग्रेज़ी तकनीकी गाइड](../HOW_IT_WORKS.md), [आर्किटेक्चर अवलोकन](../ARCHITECTURE.md), और [डेटा कॉन्ट्रैक्ट व स्कीमा](../DATA_CONTRACTS.md) देखें।

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["चैट विंडो और Subagents / Swarm"]
    PANEL["App साइड पैनल / IDE साइडबार / Terminal CLI"]
  end

  subgraph Brain["स्थानीय रीड-ओनली Brain और प्रोजेक्ट फ़ाइलें"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, MCP कॉन्फ़िग"]
  end

  subgraph Plugin["Context Monitor इंजन (केवल स्थानीय · शून्य टेलीमेट्री)"]
    AN["lib/analyzer.mjs\n(रीड-ओनली इंक्रीमेंटल पार्सर + 15-भाषा i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · सख्त CSP · 10-कुंजी मॉडल अनुमेय सूची)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["एकीकृत स्टेट ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "लाइफसाइकिल इवेंट" --> HK
  PANEL <-- "JSON-RPC / Webview ब्रिज (0 AI टोकन)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "रीड-ओनली (realpathSync सीमाबद्ध)" --> TR & SW & ENV
  HK -- "लॉक्ड एटॉमिक राइट्स" --> ST
  MCP -- "केवल सेटिंग्स / गार्ड / Compact-Continue" --> ST
```

### 5 मुख्य संचालन तंत्र

1. **सटीक संदर्भ माप (`PLANNER_RESPONSE`):**
   - Antigravity प्रत्येक मॉडल टर्न को `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, या `~/.gemini/antigravity-cli/brain/` के भीतर स्थानीय JSONL ट्रांसक्रिप्ट में लिखता है। हर संभावित फ़ाइल पथ को **अंतिम हल फ़ाइल** पर `realpathSync` से जाँचा जाता है ताकि वह इन्हीं तीन डायरेक्टरी के अंदर रहे (बाहर जाने वाले symlink या junction अस्वीकार किए जाते हैं)।
   - सक्रिय संदर्भ विंडो उपयोग नवीनतम शून्येतर `PLANNER_RESPONSE` चरण से सीधे पढ़ा जाता है:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` 100% रीड-ओनली है: हर 2 सेकंड (पृष्ठभूमि में 8 सेकंड) के UI पोल में **शून्य डिस्क राइट** और **शून्य LLM कॉल** होते हैं।
2. **सटीक-योग विभाजन और `CHECKPOINT` चक्र जागरूकता:**
   - स्थिर ओवरहेड (`Rules` को Antigravity के `20K` बजट तक 1:1 मापा जाता है, साथ ही `Skills`, `कस्टम एजेंट`, `सिस्टम प्रॉम्प्ट`, और `MCP` स्कीमा) बिना स्केल किए रहते हैं।
   - गतिशील बातचीत श्रेणियाँ (`संदेश`, `MCP टूल`, `सिस्टम टूल`, `Checkpoint सारांश`, और `पिछले अपडेट से`) आनुपातिक रूप से समायोजित होती हैं ताकि सक्रिय पंक्तियों का योग पूर्णांक तक ठीक `currentContextTokens` के बराबर हो।
   - नेटिव `CHECKPOINT` चलने पर गतिशील काउंटर रीसेट हो जाते हैं और `awaitingPostCheckpoint` नए चक्र का पहला धनात्मक माप आने तक पुरानी सीमा चेतावनियों को रोककर रखता है।
3. **Antigravity कंपोज़र के अनुकूल `/compact कॉपी कर जारी रखें`:**
   - Antigravity का कंपोज़र नेटिव `CHECKPOINT` संकुचन तभी चलाता है जब `/compact` को उसके नेटिव नीले स्लैश-कमांड चिप से चुना जाए (अंत में स्पेस वाला `/compact ` या `/compact <निर्देश>` पेस्ट करने पर केवल सामान्य टेक्स्ट जाता है और संकुचन नहीं होता)।
   - **`/compact कॉपी कर जारी रखें`** क्लिक करने पर ठीक **`/compact`** (8 अक्षर, अंत में बिना स्पेस) कॉपी होता है ताकि पेस्ट करते ही (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) नेटिव संकुचन चल जाए, जबकि `app_set_compact_continue` `conv/<id>.json` में 15-मिनट का वन-शॉट फ़्लैग सक्रिय करता है। `CHECKPOINT` पूरा होकर `Stop` हुक चलने पर `hooks/track-context.mjs` एटॉमिक रूप से फ़्लैग उपयोग करता है और आपकी चुनी हुई भाषा में कार्य आगे बढ़ाने का निर्देश देता है।
4. **नॉन-लॉकिंग सीमा गार्ड और चाइल्ड वर्कर सुरक्षा:**
   - डिफ़ॉल्ट मोड (`auto_compact`) चैट को लॉक किए बिना संक्षिप्त मार्गदर्शन देता है।
   - वैकल्पिक `pause_at_limit` मोड **केवल** आंतरिक टूल लूप (`invocationNum >= 1`) पर प्रति चेकपॉइंट चक्र अधिकतम एक बार विराम लगा सकता है — यह आपके स्वयं के संदेश (`invocationNum === 0`) को **कभी** ब्लॉक नहीं करता और subagent व `/swarm` वर्कर को **हमेशा** छूट देता है।
5. **गहन डायग्नोस्टिक्स और वातावरण निरीक्षक (एक क्लिक में 8 ड्रॉअर):**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — विस्तारित गहन डायग्नोस्टिक्स और वातावरण निरीक्षक" width="480" />
</p>

---

## बहुभाषी प्रणाली (15 भाषाएँ)

Context Monitor `plugin/lib/i18n.mjs` के अंदर **15 शून्य-निर्भरता भाषा पैक** शामिल करता है, जिनमें स्वचालित होस्ट-लोकेल सिंक और अंग्रेज़ी फ़ॉलबैक उपलब्ध है:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15-भाषा पिकर तथा अंग्रेज़ी, वियतनामी और जापानी में लाइव स्थानीयकरण" width="100%" />
</p>

- **डिफ़ॉल्ट `Auto` मोड (`language: "auto"`):** Antigravity App (`hostContext.locale`) या Antigravity IDE (`vscode.env.language`) से सक्रिय लोकेल पहचानता है, BCP-47 टैग को सामान्यीकृत करता है (जैसे `hi-IN` → `hi`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`), और असमर्थित लोकेल पर **English (`EN`)** पर फ़ॉलबैक करता है।
- **1-क्लिक मैन्युअल भाषा बदलाव (हेडर में `HI ▾` / `EN ▾`):** कीबोर्ड-सुलभ WAI-ARIA `role="listbox"` मेनू (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`), जो `prefs.json` में सहेजा जाता है और **Antigravity App**, **Antigravity IDE** तथा **Terminal CLI** के बीच द्विदिश रूप से सिंक होता है।
- **सभी सतहों पर एकसमान स्थानीयकरण और संख्या प्रारूप:** एक ही शब्दकोश साइड पैनल, IDE स्टेटस बार व टूलटिप, चैट की इनलाइन टोकन लाइन, सीमा चेतावनी, `/compact` रिज़्यूम प्रॉम्प्ट, `/context` सारांश, **रिपोर्ट कॉपी करें**, और `cli.mjs --lang` को संचालित करता है। हिन्दी सहित 14 भाषाओं में दशमलव `.` के साथ **`K / M / B`** (`328.4K`, `1.48M`, `64.1%`) और वियतनामी में दशमलव `,` के साथ **`N / Tr / Tỷ`** उपयोग होता है।

| कोड | मूल नाम | लोकेल (`Intl`) | टोकन इकाई | कोड | मूल नाम | लोकेल (`Intl`) | टोकन इकाई |
|---|---|---|---|---|---|---|---|
| `EN` | English *(डिफ़ॉल्ट)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | **हिन्दी** | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## प्लेटफ़ॉर्म सीमाएँ और गोपनीयता

Context Monitor Google Antigravity की प्रलेखित प्लगइन सीमाओं का ईमानदारी से पालन करता है ([प्लेटफ़ॉर्म सीमाएँ और तकनीकी अनुभव](../PLATFORM_BOUNDARIES.md) और [गोपनीयता नीति](../../PRIVACY.md) देखें):

| क्षमता | स्थिति | वास्तविक तकनीकी व्यवहार |
|---|---|---|
| रीयल-टाइम सटीक संदर्भ टोकन, कैश हिट, आउटपुट, `/swarm`, और subagent | **पूर्णतः समर्थित** | सीधे आपके डिवाइस पर Antigravity की `transcript.jsonl`, `swarm/members.json`, और `subagents/*.json` फ़ाइलों से पढ़ा जाता है। |
| स्थानीय 5 घंटे और 7 दिन का रोलिंग टोकन योग (प्रोजेक्ट व मॉडल अनुसार) | **पूर्णतः समर्थित** | आपके डिवाइस पर संग्रहीत सत्र ट्रांसक्रिप्ट से स्थानीय रूप से जोड़ा जाता है। |
| आधिकारिक Google AI खाते का `% साप्ताहिक / 5-घंटे कोटा` | **दावा नहीं किया जाता** | यह Google का निजी डेटा है और Antigravity कोई सार्वजनिक API नहीं देता। Context Monitor कभी अनधिकृत होस्ट एंडपॉइंट की जाँच नहीं करता — खाता कोटा प्रतिशत के लिए Antigravity का नेटिव **Usage** संकेतक देखें। |
| बटन या हुक से प्रोग्रामेटिक रूप से नेटिव `CHECKPOINT` चलाना | **App पर संभव नहीं** | Antigravity App पर सत्यापित: न `app.sendMessage('/compact')` और न ही कोई साइडकार नेटिव संकुचन चला सकता है। इसके बजाय **`/compact कॉपी कर जारी रखें`** 2-कीस्ट्रोक नेटिव संकुचन (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) के लिए सटीक `/compact` कॉपी करता है और बाद में `Stop` हुक से कार्य स्वतः आगे बढ़ाता है। |
| आउटबाउंड इंटरनेट ट्रैफ़िक, टेलीमेट्री या एनालिटिक्स | **शून्य (`0`)** | कोई रिमोट एंडपॉइंट नहीं; `_meta.ui.csp` खाली अनुमेय सूची (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), बिल्ड-टाइम SHA-256 स्टैंडअलोन CSP और Zod `jitless: true` घोषित करता है (Chrome में `0` CSP उल्लंघन सत्यापित)। |
| मॉडल-दृश्य गोपनीयता न्यूनीकरण (`open_context_monitor`) | **सख्ती से लागू** | LLM को केवल 10-कुंजी की सख्त संख्यात्मक अनुमेय सूची लौटाता है — चैट शीर्षक, कच्चे प्रॉम्प्ट, स्थानीय फ़ोल्डर पथ, होस्टनाम, MCP कमांड/URL और अन्य बातचीत को पूरी तरह हटा देता है। |
| `~/.gemini/config/config.json` में बदलाव | **कभी नहीं** | Antigravity `~/.gemini/config/plugins/context-monitor/` को स्वतः खोजता है; Context Monitor `config.json` को केवल अक्षम प्लगइनों का पता लगाने के लिए पढ़ता है। |

---

## इंस्टॉलेशन और अनइंस्टॉलेशन

### पूर्वापेक्षाएँ

- **अंतिम उपयोगकर्ता (बिना `npm` प्रीबिल्ट रनटाइम):** Google Antigravity और **Node.js 18+** (`node -v`)। किसी `npm install` या बिल्ड टूल की आवश्यकता नहीं है।
- **स्रोत से बिल्ड करने वाले योगदानकर्ता:** **Node.js 20+** (क्योंकि `@modelcontextprotocol/ext-apps@1.7.5` के लिए `engines.node >= 20` अनिवार्य है) और `npm`।

सबसे पहले अपना Node.js संस्करण जाँचें:

```bash
node -v
```

**अपेक्षित परिणाम:** `v18.x.x` या उससे नया संस्करण दिखाई देता है (जैसे `v20.20.2` या `v22.24.0`)।

### विकल्प 1 — क्लोन की गई रिपॉज़िटरी या एक्सट्रैक्ट किए गए आर्काइव से इंस्टॉल करें (अनुशंसित)

यह प्रक्रिया किसी भी स्थानीय Git क्लोन या डाउनलोड किए गए GitHub ZIP/tarball आर्काइव से तुरंत काम करती है, भले ही फ़ोल्डर के पथ में स्पेस हों।

1. टर्मिनल खोलें और रिपॉज़िटरी की मूल डायरेक्टरी में जाएँ:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(वैकल्पिक)* किसी फ़ाइल को बदले बिना सभी इंस्टॉलेशन चरणों का पूर्वावलोकन देखें:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. बिना `npm` वाला इंस्टॉलर चलाएँ:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**अपेक्षित परिणाम:** इंस्टॉलर लक्ष्य डायरेक्टरी और IDE की `extensions.json` को पहले सत्यापित करता है, स्टेजिंग में बंडल तैयार कर उसकी जाँच करता है (आवश्यक गैर-खाली फ़ाइलें, वैध JS सिंटैक्स, टेक्स्ट-ओनली `1` टूल और MCP Apps UI `5` टूल के लिए लाइव stdio MCP `initialize` + `tools/list` अनुबंध, तथा स्टेज्ड `server/ui.html` के साथ लाइव `resources/read` समानता) और फिर `~/.gemini/config/plugins/context-monitor/` में एटॉमिक रूप से स्थापित करता है। यदि **Antigravity IDE** मौजूद है तो IDE एक्सटेंशन भी इंस्टॉल करता है (IDE पंजीकरण विफल होने पर App, IDE और रजिस्ट्री बदलाव स्वतः रोलबैक करता है), और कोड `0` के साथ `[install] SUCCESS! Context Monitor is ready.` प्रिंट करता है।

**`install.mjs` के वैकल्पिक फ़्लैग:**
- `--dry-run`: कोई फ़ाइल लिखे बिना लक्ष्य स्वामित्व और IDE `extensions.json` की जाँच करें।
- `--skip-refresh`: स्थानीय लूपबैक `RefreshMcpServers` अधिसूचना को छोड़ें।
- `--skip-ide`: केवल Antigravity App/CLI प्लगइन इंस्टॉल करें।
- `--target <path>`: किसी खाली या मौजूदा Context Monitor डायरेक्टरी में इंस्टॉल करें।
- `--ide-ext-dir <path>`: किसी निर्दिष्ट एक्सटेंशन डायरेक्टरी में IDE एक्सटेंशन इंस्टॉल करें।

### विकल्प 2 — सीधे GitHub से इंस्टॉल करें (एक-चरण क्लोन और इंस्टॉल)

आधिकारिक रिपॉज़िटरी को अस्थायी फ़ोल्डर में क्लोन करें, बिना `npm` का इंस्टॉलर चलाएँ और अस्थायी फ़ोल्डर स्वतः साफ करें:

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

### विकल्प 3 — Antigravity CLI (`agy plugin`) या मैन्युअल कॉपी द्वारा इंस्टॉल करें

[Google Antigravity Build Plugins गाइड](https://antigravity.google/docs/build-plugins/) के अनुसार रिपॉज़िटरी की मूल डायरेक्टरी से चलाएँ:

```bash
# स्थानीय Google Antigravity प्लगइन स्कीमा के विरुद्ध सख्त सत्यापन करें
agy plugin validate --strict ./plugin

# आधिकारिक Antigravity CLI से प्लगइन बंडल इंस्टॉल करें
agy plugin install ./plugin

# इंस्टॉलेशन सत्यापित करें
agy plugin list
```

> **सत्यापन के बारे में महत्वपूर्ण सूचना:** स्थानीय सख्त सत्यापनकर्ता (`agy plugin validate --strict ./plugin`) में उत्तीर्ण होना केवल स्थानीय प्लगइन संरचना और स्कीमा अनुपालन की पुष्टि करता है — इसका अर्थ Google Antigravity Marketplace की स्वीकृति, समीक्षा या अनुमोदन **नहीं** है।

वैकल्पिक रूप से `plugin/` फ़ोल्डर को मैन्युअल रूप से यहाँ कॉपी करें:
- **वैश्विक (सभी वर्कस्पेस):** `~/.gemini/config/plugins/context-monitor/`
- **वर्कस्पेस-स्तरीय (एकल प्रोजेक्ट):** `.agents/plugins/context-monitor/`

*(सीधे `agy plugin` या मैन्युअल कॉपी इंस्टॉलेशन `plugin/mcp_config.json` से `"command": "node"` चलाते हैं, इसलिए `PATH` में Node.js 18+ होना आवश्यक है। लाइफसाइकिल हुक में `bin/run-node.cmd` और `bin/run-node.sh` लॉन्चर स्वतः शामिल रहते हैं।)*

### विकल्प 4 — स्टैंडअलोन Antigravity IDE `.vsix` इंस्टॉल करें

1. Antigravity IDE में **Extensions → `...` → Install from VSIX...** खोलें।
2. `ide-extension/dist/context-monitor-ide.vsix` चुनें।
3. **Developer: Reload Window** चलाएँ (Windows/Linux पर `Ctrl+Shift+P` या macOS पर `Cmd+Shift+P`)।

### इंस्टॉलेशन के बाद Context Monitor खोलें

- किसी भी Antigravity चैट में **`/context`** टाइप करें (या साइड पैनल में **`+` → Context Monitor** पर क्लिक करें), या Antigravity IDE में **Context Monitor** आइकन / स्टेटस बार संकेतक पर क्लिक करें।
- सहेजी गई प्राथमिकताएँ आपकी प्लगइन-स्वामित्व वाली स्टेट डायरेक्टरी में रहती हैं (Marketplace/`agy` इंस्टॉल के लिए `~/.gemini/antigravity/plugin_data/context-monitor/` या GitHub App, IDE और Terminal CLI के लिए `~/.gemini/config/context-monitor-state/`), जहाँ दोनों के बीच `prefs.json` का द्विदिश सिंक होता है।

### अनइंस्टॉलेशन और वैकल्पिक डेटा हटाना

डिफ़ॉल्ट अनइंस्टॉल केवल स्थापित प्लगइन कोड हटाता है और आपकी सहेजी गई प्राथमिकताओं तथा सत्र डेटा को **सुरक्षित रखता है** — जिसमें पुराने प्लगइन फ़ोल्डरों के भीतर मौजूद लेगेसी `.state/` डेटा भी शामिल है — ताकि पुनः इंस्टॉल करने या दूसरी सतह (App या IDE) का उपयोग जारी रखने पर आपकी सेटिंग्स न खोएँ।

#### स्टेट पथ प्राथमिकता क्रम और अनइंस्टॉल फ़्लैग व्यवहार

Context Monitor सक्रिय स्टेट डायरेक्टरी को नीचे दिए गए प्राथमिकता क्रम में हल करता है:

1. `CONTEXT_MONITOR_STATE_DIR` (जब स्पष्ट रूप से सेट हो), अन्यथा
2. होस्ट का `PLUGIN_DATA` या `ANTIGRAVITY_PLUGIN_DATA` (आमतौर पर Marketplace / `agy plugin` इंस्टॉल के लिए `~/.gemini/antigravity/plugin_data/context-monitor/`), अन्यथा
3. `~/.gemini/config/context-monitor-state/` (GitHub App, Antigravity IDE और Terminal CLI द्वारा साझा)।

| मोड या फ़्लैग | सत्यापित व्यवहार |
|---|---|
| **डिफ़ॉल्ट अनइंस्टॉल** *(`--remove-data` के बिना)* | स्थापित App प्लगइन और पहचाने गए डिफ़ॉल्ट Antigravity IDE एक्सटेंशन को हटाता है जबकि बाहरी स्टेट डायरेक्टरी को **सुरक्षित रखता है**। यदि स्थापित प्लगइन फ़ोल्डर में अभी भी लेगेसी `.state/` फ़ाइलें (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, या `conv/*.json`) मौजूद हों, तो अनइंस्टॉलर उन्हें हल की गई स्टेट डायरेक्टरी (या बिना समर्पित ओवरराइड वाले कस्टम लक्ष्यों के लिए सहवर्ती `<target>.state-preserved` फ़ोल्डर) में कॉपी करता है और प्लगइन फ़ोल्डर हटाने से पहले हर फ़ाइल का SHA-256 हैश सत्यापित करता है, ताकि पुनः इंस्टॉल करने पर आपकी सेटिंग्स व सत्र डेटा वापस पढ़े जा सकें। यदि गंतव्य पर भिन्न फ़ाइल से टकराव, कॉपी/बैकअप त्रुटि या फ़ाइल-लॉक त्रुटि हो, तो अनइंस्टॉल शून्येतर कोड के साथ रुकता है, मूल `.state/` को अक्षुण्ण रखता है और अधूरे चरणों की रिपोर्ट देता है। |
| **`--dry-run`** | वास्तविक अनइंस्टॉल के समान ही स्वामित्व, कस्टम-लक्ष्य सीमा, हल स्टेट पथ और लेगेसी `.state/` टकराव जाँच चलाता है, और किसी भी फ़ाइल को बदले बिना नियोजित कार्रवाइयाँ (तथा किसी भी बची प्रोफ़ाइल मिरर प्रतिलिपि को) प्रिंट करता है। |
| **`--remove-data`** | लक्षित इंस्टॉलेशन के लिए **केवल एक ही हल की गई प्लगइन-स्वामित्व वाली स्टेट डायरेक्टरी** हटाता है (उपरोक्त 3-चरणीय प्राथमिकता क्रम के अनुसार), साथ ही हटाए जा रहे प्लगइन फ़ोल्डर के भीतर मौजूद किसी भी लेगेसी `.state/` को। **होस्ट/साझा मिरर नोट:** यदि आपने पहले Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) और GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`) दोनों का उपयोग किया है, तो सामान्य शेल में `--remove-data` चलाने से केवल `~/.gemini/config/context-monitor-state/` हटती है और `~/.gemini/antigravity/plugin_data/context-monitor/` सुरक्षित रहती है (और `PLUGIN_DATA` या `ANTIGRAVITY_PLUGIN_DATA` सेट होने पर इसका विपरीत)। कमांड किसी भी अछूती मिरर डायरेक्टरी का पथ प्रिंट करता है ताकि आप चाहें तो उसे स्वयं हटा सकें। |
| **`--keep-prefs`** | लक्षित इंस्टॉलेशन के दायरे में सबसे नई पठनीय `prefs.json` को `~/.gemini/config/context-monitor-prefs.backup.json` (या कस्टम इंस्टॉल में ओवरराइड/लक्ष्य के बगल) में कॉपी करता है, JSON वैधता और बाइट-दर-बाइट SHA-256 रीड-बैक दोनों की पुष्टि करता है, और बैकअप विफल होने पर कुछ भी हटाए बिना शून्येतर कोड से बाहर निकलता है। |
| **कस्टम लक्ष्य** (`--target <path>`, `--ide-ext-dir <path>`, या स्व-स्थापित कस्टम प्रतिलिपि) | **केवल** उसी इंस्टॉलेशन को प्रभावित करते हैं (`--target` के बिना `--ide-ext-dir` चलाने पर डिफ़ॉल्ट App प्लगइन अछूता रहता है)। कस्टम लक्ष्य पर `--remove-data` को **अस्वीकार** कर दिया जाता है (इंस्टॉलेशन हटाने या डेटा छूने से पहले शून्येतर निकास) जब तक कि `CONTEXT_MONITOR_STATE_DIR` को एक ऐसी समर्पित डायरेक्टरी पर सेट न किया जाए जिसका **हल वास्तविक पथ (`realpath`)** सक्रिय प्रोफ़ाइल के साझा स्टेट (`~/.gemini/config/context-monitor-state/`), होस्ट plugin-data (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), सुरक्षित आधार डायरेक्टरी, symlink या अन्य ऐप्स की फ़ाइलों के साथ ओवरलैप न करता हो। |

#### GitHub या स्थानीय चेकआउट इंस्टॉल (`node install.mjs`)

`install.mjs` `~/.gemini/config/plugins/context-monitor/` के भीतर स्व-निहित `uninstall.mjs` कॉपी करता है, इसलिए स्रोत फ़ोल्डर हटाने के बाद भी आप अनइंस्टॉल कर सकते हैं।

1. *(वैकल्पिक)* किसी फ़ाइल को बदले बिना सभी नियोजित कार्रवाइयाँ, लेगेसी `.state/` संरक्षण और दायरा जाँच देखें:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. डिफ़ॉल्ट अनइंस्टॉल चलाएँ (App प्लगइन और पहचाना गया IDE एक्सटेंशन हटाता है; बाहरी स्टेट सुरक्षित रखता है और किसी भी लेगेसी `.state/` डेटा को SHA-256 सत्यापन सहित माइग्रेट करता है):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(वैकल्पिक)* अनइंस्टॉल के दौरान हल की गई प्लगइन-स्वामित्व वाली स्टेट डायरेक्टरी भी हटाएँ (हटाने से पहले `prefs.json` का SHA-256 सत्यापित बैकअप लेने के लिए `--keep-prefs` जोड़ें):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - यदि आपने Marketplace/`agy plugin` भी उपयोग किया था और बची हुई होस्ट plugin-data प्रतिलिपि हटाना चाहते हैं, तो केवल `~/.gemini/antigravity/plugin_data/context-monitor/` हटाएँ (कभी भी मूल `plugin_data/` डायरेक्टरी न हटाएँ)।

**अपेक्षित परिणाम:** डिफ़ॉल्ट अनइंस्टॉल पर कमांड `~/.gemini/config/plugins/context-monitor/` (तथा पहचानी गई IDE एक्सटेंशन प्रविष्टि) हटाता है, SHA-256 सत्यापन के साथ आपका स्थानीय स्टेट सुरक्षित या माइग्रेट करता है, और कोड `0` के साथ समाप्त होता है। यदि कोई फ़ाइल लॉक हो या लेगेसी `.state/` टकराव मिले, तो कमांड शून्येतर कोड से बाहर निकलता है, मूल डेटा सुरक्षित रखता है और शेष पथ प्रिंट करता है ताकि आप समस्या हल कर पुनः प्रयास कर सकें।

#### Google Antigravity Marketplace या `agy plugin` इंस्टॉल

1. **Customizations > Installed** से प्लगइन हटाएँ या चलाएँ:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(वैकल्पिक)* Context Monitor की प्लगइन-स्वामित्व वाली स्टेट प्रतिलिपियाँ हटाने के लिए केवल ये प्लगइन-विशिष्ट डायरेक्टरी हटाएँ (कभी भी मूल `plugin_data/` डायरेक्टरी न हटाएँ):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### स्टैंडअलोन Antigravity IDE `.vsix` इंस्टॉल

1. IDE के Extensions व्यू से **Context Monitor — Meta Mind** अनइंस्टॉल करें और विंडो रीलोड करें (**Developer: Reload Window**)।
2. *(वैकल्पिक)* IDE और CLI द्वारा साझा किया गया स्थानीय स्टेट हटाने के लिए `~/.gemini/config/context-monitor-state/` हटाएँ (और यदि Marketplace/`agy` भी उपयोग किया था तो `~/.gemini/antigravity/plugin_data/context-monitor/` भी)।

---

## Terminal CLI मोड

**PowerShell, Windows Terminal, macOS Terminal/iTerm2 या Linux/tmux** में **0 अतिरिक्त AI टोकन** के साथ हिन्दी (`--lang hi`) में सीधे संदर्भ उपयोग मॉनिटर करें:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang hi
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang hi
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang hi
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang hi
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang hi
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang hi
  ```

| फ़्लैग | विवरण |
|---|---|
| `--watch`, `-w` | उसी स्थान पर लाइव डैशबोर्ड को लगातार रीफ़्रेश करें |
| `--interval <1..60>` | `--watch` के लिए सेकंड में रीफ़्रेश अंतराल (डिफ़ॉल्ट: `2`) |
| `--oneline` | शेल प्रॉम्प्ट या `tmux` स्टेटस बार के लिए संक्षिप्त एक-पंक्ति सारांश |
| `--list` | सभी वर्कस्पेस की हाल की उपयोगकर्ता बातचीत सूचीबद्ध करें (चाइल्ड वर्कर बाहर रखते हुए) |
| `--conv <id>` | किसी विशिष्ट बातचीत UUID को लक्षित करें |
| `--lang <code>` | आउटपुट भाषा बदलें (`hi`, `en`, `vi`, `id`, `th`, `ja`, `ko`, `zh-CN`, आदि) |
| `--json` | सैनिटाइज़्ड JSON स्नैपशॉट आउटपुट करें (गोपनीय मान हटाए गए, MCP केवल origin) |
| `--no-color` | पाइपिंग या लॉगिंग के लिए ANSI रंग बंद करें |

---

## मापा गया प्रदर्शन

*(Windows 11 x64, Node.js v26.5.0 पर कृत्रिम 8.60 MB / 14,000-लाइन JSONL ट्रांसक्रिप्ट पर मापा गया):*
- **वार्म कैश हिट (अपरिवर्तित फ़ाइल, दीर्घकालिक MCP/IDE प्रक्रिया):** `~3.5–4.7 ms` (`parseTranscriptCached` `(mtimeMs, size, ino)` कुंजी से डिस्क I/O छोड़ देता है)।
- **इंक्रीमेंटल 1-लाइन अपेंड (दीर्घकालिक MCP/IDE प्रक्रिया):** `~4.1–6.4 ms` (पूरी 8.60 MB दोबारा पढ़ने के बजाय अंतिम न्यूलाइन ऑफ़सेट से केवल नए जुड़े बाइट्स पढ़ता है)।
- **कोल्ड फ़ुल पार्स (8.60 MB / 14,000 लाइनें):** `~35–53 ms`।
- **कोल्ड लाइफसाइकिल हुक (8.60 MB पर `node hooks/track-context.mjs`):** माध्यिका `~150 ms` (5 कोल्ड रन में `140–162 ms`, जिसमें Node.js स्टार्टअप और पूर्ण पार्स शामिल है)।

---

## योगदान करें और स्रोत से बिल्ड करें

**योगदानकर्ताओं के लिए पूर्वापेक्षाएँ:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` के लिए `engines.node >= 20` आवश्यक है) और `npm`।

सभी रनटाइम आर्टिफ़ैक्ट (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) तथा `THIRD_PARTY_NOTICES.md` पहले से निर्मित हैं ताकि अंतिम उपयोगकर्ताओं को कभी `npm install` न चलाना पड़े।

GitHub Actions CI दो सत्यापन स्तर चलाता है:
- **बिना `npm` प्रीबिल्ट रनटाइम स्मोक चेक:** `windows-latest`, `macos-latest`, और `ubuntu-latest` पर **Node 18, 20, और 22**।
- **सोर्स बिल्ड, ऑडिट, बाइट-दर-बाइट समानता और पूर्ण रिग्रेशन सूट:** `windows-latest`, `macos-latest`, और `ubuntu-latest` पर **Node 20 और 22**।

रिपॉज़िटरी की मूल डायरेक्टरी से चलाएँ:

```bash
# 1. लॉक की गई बिल्ड निर्भरताएँ इंस्टॉल करें और सभी रनटाइम बंडल + नोटिस फिर से बिल्ड करें (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. पूरा स्वचालित रिग्रेशन टेस्ट सूट चलाएँ
node tests/verify-all.mjs

# 3. स्थानीय Node फ़ॉलबैक स्कीमा और समानता सत्यापनकर्ता चलाएँ
node scripts/validate-plugin-fallback.mjs

# 4. आधिकारिक Google Antigravity CLI सख्त सत्यापनकर्ता चलाएँ (जब agy इंस्टॉल हो)
agy plugin validate --strict plugin

# 5. अंतर देखें और स्थानीय Antigravity App व IDE में सुरक्षित रूप से डिप्लॉय करें
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## दस्तावेज़ीकरण

### हिन्दी
- [अवलोकन और त्वरित शुरुआत (यह पृष्ठ)](./README.md)
- [विस्तृत गाइड, कार्यप्रणाली और समस्या निवारण](./GUIDE.md)

### मुख्य तकनीकी दस्तावेज़ (अंग्रेज़ी और वियतनामी)
- [मुख्य अंग्रेज़ी दस्तावेज़ (English)](../../README.md) · [वियतनामी अवलोकन (Tiếng Việt)](../../README.vi.md)
- [Context Monitor की तकनीकी और बहुभाषी गाइड (EN)](../HOW_IT_WORKS.md)
- [आर्किटेक्चर अवलोकन](../ARCHITECTURE.md)
- [डेटा कॉन्ट्रैक्ट और स्कीमा](../DATA_CONTRACTS.md)
- [प्लेटफ़ॉर्म सीमाएँ और तकनीकी अनुभव](../PLATFORM_BOUNDARIES.md)
- [समस्या निवारण गाइड (EN)](../TROUBLESHOOTING.md)
- [Antigravity Marketplace तत्परता चेकलिस्ट](../MARKETPLACE_READINESS.md)
- [GitHub और Marketplace रिलीज़ गाइड (EN / VI)](../GITHUB_RELEASE_GUIDE.md)
- [रिलीज़ चेंजलॉग (Changelog)](../../CHANGELOG.md)

---

## अनुरक्षक, लाइसेंस और कानूनी सूचनाएँ

- **लेखक और अनुरक्षक:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **सॉफ़्टवेयर लाइसेंस:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`)। ध्यान दें कि यह एक गैर-व्यावसायिक *source-available* लाइसेंस है, न कि OSI-अनुमोदित ओपन-सोर्स लाइसेंस।

| उपयोग का प्रकार | अनुमति है? |
|---|---|
| व्यक्तिगत उपयोग, अध्ययन, शोध, शौक और गैर-लाभकारी परियोजनाएँ | **हाँ — निःशुल्क** |
| सोर्स कोड देखना, बग रिपोर्ट करना और Pull Request भेजना | **हाँ** *(देखें [योगदान दिशानिर्देश](../../CONTRIBUTING.md))* |
| `LICENSE`, `NOTICE`, `TRADEMARK.md`, और `THIRD_PARTY_NOTICES.md` को अक्षुण्ण रखते हुए गैर-व्यावसायिक उपयोग, संशोधन और पुनर्वितरण | **हाँ** *([PolyForm Noncommercial License 1.0.0](../../LICENSE) की शर्तों के भीतर)* |
| व्यावसायिक उपयोग, पुनर्विक्रय, सशुल्क कोर्स/बंडल, SaaS या शुल्क लेना | **नहीं** — लिखित व्यावसायिक लाइसेंस आवश्यक है (<contact@metamind.vip>) |
| फ़ोर्क या अनौपचारिक वितरण पर **Meta Mind** नाम या लोगो का उपयोग | **नहीं** *(देखें [ट्रेडमार्क दिशानिर्देश](../../TRADEMARK.md))* |

- [कॉपीराइट और श्रेय सूचना (NOTICE)](../../NOTICE)
- [तृतीय-पक्ष ओपन-सोर्स सूचनाएँ (THIRD_PARTY_NOTICES)](../../THIRD_PARTY_NOTICES.md)
- [गोपनीयता नीति (केवल स्थानीय और प्लगइन–होस्ट सीमा)](../../PRIVACY.md)
- [सुरक्षा नीति (SECURITY)](../../SECURITY.md)
- [ट्रेडमार्क दिशानिर्देश (TRADEMARK)](../../TRADEMARK.md)
- [योगदान दिशानिर्देश (CONTRIBUTING)](../../CONTRIBUTING.md)
- [सहायता गाइड (SUPPORT)](../../SUPPORT.md)
- **स्वतंत्रता अस्वीकरण:** यह **Meta Mind** की एक स्वतंत्र सामुदायिक परियोजना है; इसका Google LLC से कोई संबंध, समर्थन या प्रायोजन नहीं है। Google और Google Antigravity, Google LLC के ट्रेडमार्क हैं।
