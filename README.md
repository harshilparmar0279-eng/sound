# Music Companion — Windows Desktop App

A lightweight Tauri v2 (Rust + HTML/CSS/JavaScript) Windows music companion featuring live Windows SMTC media detection, Dynamic Island overlay, Lock Screen player & Live Scenes, Desktop layer modes, Per-App Audio Mixer, Beat Glow, Keyboard Sounds + floating Keycap companion, and a synced real-time Lyrics engine.

---

## Stars Lyrics Engine (`src/constellations.js` & `src/stars-engine.js`)

The **Stars** lyric style renders synced lyrics word-by-word as progressive celestial constellations and folded origami wireframes:

- **Curated Origami & Night-Sky Library**:
  - **Compact Shapes (5–12 words)**: Diamond, Paper Boat, Angelfish, Fox, Dolphin, Flying Bird, Rabbit, Dove, Cassiopeia, Cygnus, Lyra, Ursa Major.
  - **Medium Shapes (9–16 words)**: Crab, Shark, Butterfly, Puppy, Swan, Hummingbird, Cat, Bear, Kangaroo, Turtle, Orion, Scorpius, Leo, Draco.
  - **Intricate Shapes (13–28 words)**: Seahorse, Samurai, Phoenix, Dragon.
- **Sentence-Aware Lyric Clubbing (`clubLyricSections`)**: Automatically groups short consecutive lyric lines into cohesive phrases (respecting sentence punctuation and instrumental pauses) or splits overly dense lines so stars and labels never overcrowd the viewport.
- **Length & Visibility-Aware Shape Selection (`pickSectionTemplate`)**: Evaluates each pattern's `idealWords` complexity range, normalized vertex spread, viewport aspect ratio (`stageWidth / stageHeight`), and recent section history to pick crisp, readable proportions without squashing or repeating back-to-back patterns.
- **Progressive Constellation Rendering**:
  - **Continuous Contour Ordering (`orderVerticesContinuous`)**: Walks outer silhouette contours before interior folds so the gliding reticle and lyric reveal trace each figure organically.
  - **Origami Crease Hierarchy**: Distinguishes primary outer edges from subtle translucent internal fold creases.
  - **Collision-Free Label Placement**: Tests 8 radial sectors around every star using live measured text bounds to avoid overlapping connecting wireframe lines or adjacent lyric words.

---

## Future Scope & Ideation: Custom Pattern Directory & Group Switcher

The following extensibility features are scoped in the **ideation phase** for future iterations of the Stars engine:

### 1. Custom Application Pattern Directory
- Support a dedicated pattern folder (e.g., `%AppData%/music-companion/patterns/<group-name>/`) where users or creators can drop custom origami and constellation packs without rebuilding the app.
- Each subfolder represents a selectable **Pattern Group** (for example: `origami-ocean/`, `mythic-samurai/`, `minimal-geometry/`, `zodiac-sky/`).

### 2. Pattern Group Switcher UI (`Lyrics -> Stars`)
- Add a clean group selector in the **Stars** settings panel allowing the user to enable, solo, or shuffle between:
  - Built-in categories (`Classic`, `Aquatic`, `Wildlife`, `Mythic`, `Night Sky`)
  - Custom imported directories loaded from disk via Tauri file-system / dialog commands
- Optionally pin specific packs per mood/genre or let `StarsEngine` switch seamlessly across all enabled groups using the same length + visibility scoring pipeline.

### 3. Pattern Pack Format (Draft Schema)
Each custom `.json` (or normalized SVG-imported) pattern file inside a group directory defines normalized coordinates in `[-1, 1]`:

```json
{
  "id": "custom-crane",
  "name": "Paper Crane",
  "kind": "origami",
  "category": "custom-pack",
  "idealWords": [8, 12, 16],
  "vertices": [
    [0.0, -0.2],
    [-0.85, -0.55]
  ],
  "edges": [
    [0, 1],
    [0, 2, 1]
  ]
}
```

- `edges`: `[u, v]` defines a primary silhouette line; `[u, v, 1]` marks an internal origami fold crease.
- On load, `StarsEngine` validates vertex bounds, computes intrinsic aspect ratio & minimum star separation, and registers valid packs directly into the section-matching scorer.
