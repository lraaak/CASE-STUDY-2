# CSARCH2 Simulation Project — Machine 6: Cache Memory Simulator

**Fully Associative (FA) + Least Recently Used (LRU) vs. Fully Associative (FA) + Most Recently Used (MRU)**

- **Course:** CSARCH2 (Term 1, AY 2026–2027)
- **Group:** Group 6
- **Live Deployment:** https://case-study-2-jet.vercel.app/
- **Repository:** https://github.com/lraaak/CASE-STUDY-2
- **Video Walkthrough (YouTube):** *(https://youtu.be/hMg92tv9H_w)*

---

## 1. System Specifications & Parameters

| Parameter | Specification |
| --- | --- |
| **Mapping Architecture** | **Fully Associative (FA)** — Any main memory block can be placed in any available cache frame; no set index bits; tag comparison searches all $n$ frames in parallel. |
| **Replacement Policies** | **FA + LRU** (evicts least recently accessed block) vs. **FA + MRU** (evicts most recently accessed block). |
| **Block Size ($B$)** | User-configurable in words (minimum `2`, power of 2, `16` default). |
| **Cache Blocks ($n$)** | User-configurable number of cache frames (minimum `4`, power of 2, `4` default). |
| **Main Memory Size ($M$)** | Fixed at **`1024` blocks** (valid addresses `0`–`1023`; total words $= 1024 \times B$). |
| **Read Policy** | User-configurable: **Non-load-through** or **Load-through**. |
| **Access Timing Defaults** | Cache Access Time $t_c = 1\text{ ns}$, Main Memory Access Time $t_m = 10\text{ ns}$ (configurable in UI). |
| **Empty-Frame Tie-Breaking** | Initially empty frames (`Valid = 0`) are filled in ascending frame index order (`F0 → F(n-1)`) before eviction begins. |

### Timing & Statistical Formulas

- **Hit Time:** $T_{\text{hit}} = t_c$
- **Miss Penalty (Non-load-through):** $\text{MP} = t_c + (B \times t_m) + t_c = 2t_c + (B \times t_m)$
- **Miss Penalty (Load-through):** $\text{MP} = t_c + t_m$
- **Hit Rate / Miss Rate:** $h = \frac{N_{\text{hit}}}{N_{\text{total}}}$, $1 - h = \frac{N_{\text{miss}}}{N_{\text{total}}}$
- **Average Memory Access Time (AMAT):** $\text{AMAT} = (h \times t_c) + \bigl((1 - h) \times \text{MP}\bigr)$
- **Total Memory Access Time (Non-load-through):**
  $$T_{\text{total}} = (N_{\text{hit}} \times B \times t_c) + \bigl(N_{\text{miss}} \times B \times (t_m + t_c)\bigr) + (N_{\text{miss}} \times t_c)$$
- **Total Memory Access Time (Load-through):**
  $$T_{\text{total}} = (N_{\text{hit}} \times B \times t_c) + N_{\text{miss}} \times \bigl(t_c + t_m + (B - 1)t_c\bigr)$$

---

## 2. Features

- **Built-in Test Cases & Custom Sequences:** One-click presets for **A. Sequential** ($4n$), **B. Mid-Repeat** ($10n$), and **C. Random** (`64` blocks in `[0, 1023]` with Regenerate), plus an editable custom sequence input with `[0, 1023]` bounds validation.
- **Visual Memory Transfer Stage:** Animated hardware pipeline (`Main Memory → Cache → CPU`) built with `motion/react` and SVG data buses — blocks slide from RAM into Cache on a miss, flash green on a hit, slide out red on eviction, and animate in 2 steps for Non-load-through vs. simultaneously via the bypass bus for Load-through.
- **Execution Modes:** Toggle between **Step-by-Step Animated** (Play/Pause, Step Back/Forward, Scrubber, Speed, keyboard shortcuts `Space`, `←`, `→`) and **Final Snapshot**.
- **Complete Outputs:** Side-by-side 7-metric statistical comparison with live **KaTeX** formulas and an always-visible **Cache Memory Trace Log** with filtering, **Copy**, and **Download `.txt`**.

---

## 3. Running Locally

```bash
npm install
npm run dev      # Start Vite dev server (http://localhost:5173)
npm test         # Run deterministic cache engine unit tests (Vitest)
npm run build    # Type-check and build production bundle into dist/
```

### Project Structure

```text
src/
├── engine/                       # Pure, deterministic simulation engine
│   ├── types.ts                  # Simulation types and interfaces
│   ├── validators.ts             # Power-of-2 and [0, 1023] Main Memory validators
│   ├── testCases.ts              # Sequential, Mid-Repeat, and Random sequence generators
│   ├── simulator.ts              # FA + LRU / FA + MRU engine & .txt trace formatter
│   └── simulator.test.ts         # Vitest unit tests
├── components/
│   ├── ui/                       # shadcn/ui primitives + KaTeX <MathTex /> component
│   ├── AppSidebar.tsx            # Configuration & test case preset sidebar
│   ├── SiteHeader.tsx            # Top header & Compare / LRU / MRU tabs
│   ├── SequencePlaybackBar.tsx   # Playback controls, scrubber, sequence strip & editor
│   ├── MemoryTransferStage.tsx   # Animated RAM -> Cache -> CPU hardware stage
│   ├── ComparisonMetrics.tsx     # 7-metric comparison table & collapsible KaTeX formulas
│   └── TraceLogPanel.tsx         # Always-visible trace log with Copy & .txt export
└── App.tsx                       # Application state & playback orchestration
screenshots/                      # Program output screenshots
```

---

## 4. Screenshots

*(Add program output screenshots to `screenshots/` and link them here.)*
