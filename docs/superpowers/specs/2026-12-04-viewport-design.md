# Viewport and visible feedback fix

The user explicitly requests adaptation to each browser's normal/fullscreen usable dimensions and visible click/operation feedback without scrolling down. This refines the already authorized responsive-game work; proceed inline under the existing C-worktree/merge-push preference. No model calls, desktop control or HiveScope access.

## Approach

Current defect: only Canvas size is budgeted. Mission/inspector/help remain document-flow rows; long generated copy pushes selected actions below the fold, and selectDevice scrollIntoView moves the entire page. Map hints and operation notes are after the map. More map scaling alone cannot fix this.

Use a viewport-bounded desktop play surface (width>800 CSS px and usable height>540), independently scrolling mission/device prose, a stable feedback strip, and a map fitted to the actual allocated map area. Keep action and memory buttons outside long prose. Compact desktop catalogues open above their control-row button; wide catalogues remain alongside the map. On narrow or extremely short viewports the page stacks, feedback stays at the viewport edge and explicit device selection opens a closable nonmodal edge panel. Preserve complete names and access to all content. Internal scrolling is allowed for long prose/dense maps; do not require whole-page scrolling to find an action/result.

Rejected alternatives: more whole-page shrinking loses readability; scrollIntoView loses map context; forcing all generated prose onto one screen is physically impossible at large text/zoom. These are implementation calls within the user's specified outcome, not new game features.

## Values and behavior

- Use browser CSS viewport/visualViewport and100dvh fallback, never screen resolution. React to resize/F11/zoom-effective CSS sizes.
- Desktop play surface fits the available height. Map preserves grid ratio, targets readable tiles but may shrink to24px for short/zoomed windows; complete catalogue controls retain44px targets. Very dense maps scroll locally.
- Feedback strip reserves84px desktop/96px narrow space, remains visible after wait/operate/hint/narration, and scrolls internally for unusually long text. No duplicate live regions or loss of full text.
- Selected device heading/action stay visible; description/forecast/rules scroll inside a body. Narrow-panel close/Escape restores focus; opening the memory/restart dialogs takes precedence. Device selection never scrolls the desktop page.
- Preserve exact game-save bytes for resizing, themes, languages, selection and panel toggles. No change to rules, models, sound controls or license.
- Verify1920x1080,1536x864,1366x768,1280x720,1280x600,1024x768,1024x576,1024x480,820x620,800x600,640x480,390x844,320x568, zh/en and three themes; valid long generated text, all interactive devices, current feedback, dynamic resizing, dialogs, visual viewport keyboard shrink and focus.

Native pen.dev source mirrors the bounded surface and feedback strip; actual isolated-browser screenshots are delivery evidence. Main .env and saves stay untouched.
