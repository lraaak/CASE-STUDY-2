# CSARCH2 Simulation Project — Machine 6: Cache Memory Simulator

**Fully Associative (FA) + Least Recently Used (LRU) vs. Fully Associative (FA) + Most Recently Used (MRU)**

- **Course:** CSARCH2 (Term 1, AY 2026–2027)
- **Group:** Group 6
- **Repository:** https://github.com/lraaak/CASE-STUDY-2
- **Live Deployment:** *(Add live Vercel / Netlify / GitHub Pages URL here and in the GitHub repo "About" section)*
- **Video Walkthrough (YouTube, 5–8 min):** *(Add YouTube video link here)*

---

## 1. System Specifications & Configurable Parameters

| Parameter | Specification |
| --- | --- |
| **Mapping Architecture** | **Fully Associative (FA)** — Any main memory block can be placed in any available cache frame; no set index bits; tag comparison searches all $n$ frames in parallel. |
| **Replacement Policies** | **FA + LRU** (evicts the block that has gone the longest without being accessed) vs. **FA + MRU** (evicts the most recently accessed block). |
| **Block Size ($B$)** | User-configurable in words. Minimum `2` words, power of 2 ($2, 4, 8, 16, 32, \dots$), no strict upper limit (`16` words default). |
| **Number of Cache Blocks ($n$)** | User-configurable number of cache frames. Minimum `4` blocks, power of 2 ($4, 8, 16, 32, \dots$), no strict upper limit (`4` blocks default). |
| **Main Memory Size ($M$)** | Fixed at **`1024` blocks** (valid block addresses `0` through `1023`; total words $= 1024 \times B$). |
| **Read Policy** | User-configurable: **Non-load-through** or **Load-through** (Early Restart). |
| **Access Timing Defaults** | Cache Access Time $t_c = 1\text{ ns}$, Main Memory Access Time $t_m = 10\text{ ns}$ (both configurable in the UI). |
| **Empty-Frame Tie-Breaking** | Initially empty cache frames (`Valid = 0`) are filled deterministically in ascending frame index order (`F0, F1, ..., F(n-1)`) before LRU/MRU eviction begins. |

### Timing & Performance Formulas

All formulas are rendered live in the web application using **KaTeX** with both symbolic equations and real-time substituted values:

- **Cache Hit Access Time:**
  $$T_{\text{hit}} = t_c$$
- **Miss Penalty (Non-load-through):** The entire block ($B$ words) is first fetched from main memory into the cache before the requested word is read from cache:
  $$\text{MP}_{\text{non-load-through}} = t_c + (B \times t_m) + t_c = 2t_c + (B \times t_m)$$
  *(With $B = 16, t_c = 1\text{ ns}, t_m = 10\text{ ns} \implies \text{MP} = 162\text{ ns}$.)*
- **Miss Penalty (Load-through / Early Restart):** The requested word is forwarded directly to the CPU as soon as it arrives from memory while the rest of the block fills the cache in parallel:
  $$\text{MP}_{\text{load-through}} = t_c + t_m$$
  *(With $t_c = 1\text{ ns}, t_m = 10\text{ ns} \implies \text{MP} = 11\text{ ns}$.)*
- **Hit Rate & Miss Rate:**
  $$\text{Hit Rate} = \frac{N_{\text{hit}}}{N_{\text{total}}} \times 100\%, \qquad \text{Miss Rate} = \frac{N_{\text{miss}}}{N_{\text{total}}} \times 100\%$$
- **Total Memory Access Time:**
  $$T_{\text{total}} = (N_{\text{hit}} \times T_{\text{hit}}) + (N_{\text{miss}} \times \text{MP})$$
- **Average Memory Access Time (AMAT):**
  $$\text{AMAT} = \frac{T_{\text{total}}}{N_{\text{total}}} = \left(\frac{N_{\text{hit}}}{N_{\text{total}}} \times T_{\text{hit}}\right) + \left(\frac{N_{\text{miss}}}{N_{\text{total}}} \times \text{MP}\right)$$

---

## 2. Key Application Features

- **Visual Memory Transfer Stage (`motion/react` + Animated SVG Data Buses):**
  - Displays a live hardware pipeline (**Main Memory → Fully Associative Cache → CPU Core**) for both FA + LRU and FA + MRU.
  - Uses `layoutId` shared-element spring transitions so blocks visibly slide from Main Memory into their target Cache frame on a miss, flash **emerald green** on a hit, and slide out **red** on LRU/MRU eviction.
  - Animated SVG data-bus paths visualize **2-step sequential transfers** (`Main Memory → Cache`, then `Cache → CPU`) in **Non-load-through** mode versus **simultaneous parallel transfers** (`Main Memory → Cache` + `Main Memory → CPU` direct bypass rail) in **Load-through** mode.
- **Step-by-Step Animated Trace & Final Snapshot Modes:**
  - Full playback controls (Play/Pause, Step Forward/Backward, Reset, Jump to End, Step Scrubber, `0.5×–2×` speed, plus keyboard shortcuts `Space`, `←`, `→`).
  - Instant **Final Snapshot** mode for immediate end-state inspection.
- **Built-in Test Cases & Custom Sequence Support:**
  - One-click presets for **A. Sequential** ($4n$), **B. Mid-Repeat** ($10n$), and **C. Random** (64 blocks in `[0, 1023]` with Regenerate), plus an editable custom sequence box with `[0, 1023]` bounds validation.
- **Always-Visible Text Trace Log:**
  - Available in both Step-by-Step and Final Snapshot modes, with `All / Hits / Misses` filtering, click-to-jump step navigation, **Copy**, and **Download `.txt`**.

---

## 3. Comparative Analysis Across Required Test Cases

Baseline parameters for the benchmark tables below: **$B = 16$ words**, **$n = 4$ cache blocks**, **$M = 1024$ blocks**, **$t_c = 1\text{ ns}$**, **$t_m = 10\text{ ns}$**.

### Test Case A: Sequential Sequence (`0..2n-1` repeated twice, length $4n = 16$)
**Sequence ($n = 4$):** `0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7`

| Metric | FA + LRU (Non-LT) | FA + MRU (Non-LT) | FA + LRU (Load-Through) | FA + MRU (Load-Through) |
| --- | ---: | ---: | ---: | ---: |
| Total Memory Access Count | 16 | 16 | 16 | 16 |
| Cache Hit Count | 0 | **4** | 0 | **4** |
| Cache Miss Count | 16 | **12** | 16 | **12** |
| Cache Hit Rate | 0.00% | **25.00%** | 0.00% | **25.00%** |
| Cache Miss Rate | 100.00% | **75.00%** | 100.00% | **75.00%** |
| Average Memory Access Time (AMAT) | 162.00 ns | **121.75 ns** | 11.00 ns | **8.50 ns** |
| Total Memory Access Time | 2,592.00 ns | **1,948.00 ns** | 176.00 ns | **136.00 ns** |

- **Final Cache Frames:** LRU = `[F0:4, F1:5, F2:6, F3:7]` | MRU = `[F0:0, F1:1, F2:6, F3:7]`
- **Analysis:** Because the cyclic working set ($2n = 8$ blocks) exceeds cache capacity ($n = 4$), **LRU suffers complete cyclic thrashing** — by the time block `0` is accessed again on Step 9, LRU has already evicted `0, 1, 2, 3` in order, yielding **0% hits**. **MRU** preserves the oldest blocks (`0, 1, 2`) while repeatedly replacing only the newest slot (`F3`) during the scan (`3 → 4 → 5 → 6 → 7`), producing **4 hits (25.00%)** on the second pass and reducing Non-load-through AMAT by **40.25 ns**.

---

### Test Case B: Mid-Repeat Blocks (length $10n = 40$)
**Sequence ($n = 4$):** `0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 3, 2, 1, 0, 7, 6, 5, 4, 3, 2, 1, 0, 7, 6, 5, 4, 3, 2, 1, 0`

| Metric | FA + LRU (Non-LT) | FA + MRU (Non-LT) | FA + LRU (Load-Through) | FA + MRU (Load-Through) |
| --- | ---: | ---: | ---: | ---: |
| Total Memory Access Count | 40 | 40 | 40 | 40 |
| Cache Hit Count | 4 | **17** | 4 | **17** |
| Cache Miss Count | 36 | **23** | 36 | **23** |
| Cache Hit Rate | 10.00% | **42.50%** | 10.00% | **42.50%** |
| Cache Miss Rate | 90.00% | **57.50%** | 90.00% | **57.50%** |
| Average Memory Access Time (AMAT) | 145.90 ns | **93.58 ns** | 10.00 ns | **6.75 ns** |
| Total Memory Access Time | 5,836.00 ns | **3,743.00 ns** | 400.00 ns | **270.00 ns** |

- **Final Cache Frames:** LRU = `[F0:3, F1:2, F2:1, F3:0]` | MRU = `[F0:4, F1:0, F2:3, F3:1]`
- **Analysis:** Both policies score 4 hits on the initial `0, 1, 2, 3` repeat because those 4 blocks fit within $n = 4$. Once the sequence expands to `0..7` ($2n > n$) and reverses through `7..0`, LRU continuously evicts blocks immediately before they are revisited and records **0 hits** across the remaining 32 accesses. MRU retains older blocks across both forward and reverse loops, achieving **17 hits (42.50%)** and cutting Non-load-through total access time by **2,093 ns (35.9%)**.

---

### Test Case C: Random Sequence (`64` blocks in `[0, 1023]`)
**Sample Reproducible Sequence:**
`96, 312, 588, 250, 886, 86, 629, 312, 377, 605, 689, 381, 94, 224, 874, 373, 486, 812, 599, 909, 147, 624, 132, 1020, 349, 974, 685, 388, 221, 152, 890, 445, 513, 440, 209, 308, 353, 629, 251, 44, 889, 441, 125, 892, 917, 262, 250, 164, 877, 886, 507, 620, 944, 256, 437, 599, 869, 90, 79, 645, 551, 654, 370, 759`

| Metric | FA + LRU (Non-LT) | FA + MRU (Non-LT) | FA + LRU (Load-Through) | FA + MRU (Load-Through) |
| --- | ---: | ---: | ---: | ---: |
| Total Memory Access Count | 64 | 64 | 64 | 64 |
| Cache Hit Count | 0 | 2 | 0 | 2 |
| Cache Miss Count | 64 | 62 | 64 | 62 |
| Cache Hit Rate | 0.00% | 3.13% | 0.00% | 3.13% |
| Cache Miss Rate | 100.00% | 96.88% | 100.00% | 96.88% |
| Average Memory Access Time (AMAT) | 162.00 ns | 156.97 ns | 11.00 ns | 10.69 ns |
| Total Memory Access Time | 10,368.00 ns | 10,046.00 ns | 704.00 ns | 684.00 ns |

- **Analysis:** Under independent, uniformly random accesses across $M = 1024$ blocks with $n = 4$ cache frames, **neither LRU nor MRU holds a systematic advantage**. Every resident block is equally likely to be requested next with probability $n / M = 4 / 1024 \approx 0.39\%$ per access (expected $\approx 0.25$ hits per 64 accesses). Both policies converge toward near-0% hit rates, with small differences in any single draw attributable to random sampling variance.

### When Does LRU Outperform MRU?
While MRU excels on cyclic scans larger than cache capacity (Test Cases A and B), **LRU strongly outperforms MRU under temporal locality** (for instance, custom sequence `0, 1, 2, 3, 4, 4, 4, 4, 5, 5, 5, 5` or tight hot-loop working sets). Under temporal locality, MRU evicts the most recently used "hot" block on the very next miss, whereas LRU retains active working-set blocks and evicts genuinely stale entries.

### Impact of Read Policy (Non-load-through vs. Load-through)
Switching between **Non-load-through** and **Load-through** leaves Hit/Miss counts and cache contents identical, but reduces miss penalty from $2t_c + B \cdot t_m = 162\text{ ns}$ to $t_c + t_m = 11\text{ ns}$ (~93% reduction at $B = 16$). Consequently, AMAT and Total Memory Access Time drop dramatically for both policies under Load-through, and the absolute latency gap between LRU and MRU scales directly with Miss Penalty.

---

## 4. Tech Stack, Architecture & Running Locally

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, shadcn/ui (Radix UI primitives), `motion` (`motion/react`), KaTeX, Lucide icons.
- **Testing:** Vitest (`src/engine/simulator.test.ts`).

```bash
npm install
npm run dev      # Start Vite development server (http://localhost:5173)
npm test         # Run deterministic cache engine unit tests
npm run build    # Type-check and build static production bundle into dist/
```

### Project Structure
```text
src/
├── engine/                       # Pure, deterministic simulation engine (no UI dependencies)
│   ├── types.ts                  # Core types (SimulationConfig, CacheFrame, TraceStep, etc.)
│   ├── validators.ts             # Exact power-of-2 & [0, 1023] Main Memory validators
│   ├── testCases.ts              # Sequential (4n), Mid-Repeat (10n), and Random (64) generators
│   ├── simulator.ts              # FA + LRU / FA + MRU engine & .txt trace report formatter
│   └── simulator.test.ts         # Vitest unit test suite verifying all presets & timing math
├── components/
│   ├── ui/                       # shadcn/ui primitives + KaTeX <MathTex /> wrapper
│   ├── AppSidebar.tsx            # Collapsible configuration & test case preset sidebar
│   ├── SiteHeader.tsx            # Top breadcrumb header & Compare / LRU / MRU view filter
│   ├── SequencePlaybackBar.tsx   # Transport controls, scrubber, sequence strip & editor
│   ├── MemoryTransferStage.tsx   # Motion layoutId block transfer & animated SVG data-bus stage
│   ├── ComparisonMetrics.tsx     # 7-metric statistical comparison & collapsible KaTeX formulas
│   └── TraceLogPanel.tsx         # Always-visible trace log with filter, Copy & Download .txt
└── App.tsx                       # Main application state & playback orchestration
screenshots/                      # Place program output screenshots here
```

---

## 5. Screenshots

*(Add screenshots of Sequential, Mid-Repeat, Random, Custom, Non-load-through, and Load-through outputs in `screenshots/` and link them here.)*
