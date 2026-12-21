# Design rules for the food diary

These rules keep `index.html` readable on a phone. Each one comes from a real bug.
`scripts/check_ui.js` checks them, so run it before you commit any change to the page:

```sh
npm i --no-save playwright   # once; skip where Playwright is already installed
node scripts/check_ui.js     # exit 0 = pass, 1 = a list of what broke and where
```

It serves the repo, opens the latest day, the latest week, the busiest week (the most days
with both eaten and burned bars) and the latest month, at 360 px (also with a wider font),
390 px and 1100 px wide, in light and dark mode. `--url URL` checks a page that is already served, and `--root DIR`
checks another copy of the site (for example an old `index.html` next to `data/`).
CI runs the same check on every push that touches the page (`.github/workflows/ui-check.yml`).

## 1. Every class belongs to one component

A class styled on its own (`.bar { … }`) applies everywhere that name appears. Give each
component its own prefix or a distinct name (`.topbar`, `.brand-name`, `.more-body`), and
style its parts through it (`.colchart .bar`).

*Why:* the nav redesign styled the header as `.bar` (sticky, `margin: 0 -16px`,
`padding: 0 16px`). The week chart's bars were also `.bar`, so they took on that padding
and margin. Each day's two bars grew to 32 px, slid over each other, and the chart
looked clunky. **Checked:** a class with a global rule that sets layout (position, margin,
padding, size, display, flex/grid, border, background…) must not also be a part of
another component's selector.

## 2. Pick the chart for the question

- **Eaten vs burned** answers "did I burn more than I ate?", so the energy balance chart
  draws one bar a day from a zero line. A deficit hangs below it in blue, a surplus
  stands above it in orange, and the value is on each bar. A total for the period
  ("−3,722 kcal, ≈ 1.1 lb lost") sits over the chart. Two bars side by side would make
  you subtract heights in your head.
- **Eaten vs goal** is one series against a dashed goal line.
- Only days with both numbers get a balance bar. Today is faded and left out of the
  total until the day is over.
- The two balance colors passed the dataviz palette check (colorblind separation and
  contrast) in light and dark mode. The legend names only the kinds that appear.

## 3. Chart marks stay in their slot and never overlap

- A bar stays inside its day's column. If a chart ever shows two bars a day, they sit
  side by side with a 2 to 3 px gap, never on top of each other.
- Bars start at one baseline (or the zero line). They are thin, at most 22 px wide on a
  phone, with the end away from the baseline rounded.
- A reference line (the goal) is a thin dashed line under the bars. Its value goes in the
  legend ("Goal 2,000"), not as a label in the plot, where it collides with bars.
- When color carries meaning (deficit vs surplus), a legend names it. Identity never
  rides on color alone: the bar's direction and its signed value say it too.

**Checked:** each bar inside its day; no two bars overlap.

## 4. Text never collides and is never cut off unexpectedly

- Labels that can grow (food names, dates, numbers) either wrap or end in an ellipsis.
  They never run under other text.
- On a phone, put a label over its bar (the contributor list) rather than squeezing both
  into one line.
- Numbers use tabular figures.

**Checked:** no two pieces of text overlap in the header, period heading, filter chips,
chart legend, charts, calendar, stats, meal headings and contributor bars. Text that
overflows its box must show an ellipsis.

## 5. Phone first

- Design at 360 px wide, then let wider screens add room. Nothing may make the page
  scroll sideways, and nothing may stick out past a card's padding.
- Leave slack for wider fonts: phones and machines draw the same text at different
  widths (CI's runner drew the day table 4 px too wide for a 360 px phone). Tables keep to 4 or 5 short columns on a phone, with tight cell padding,
  and hide the least useful column (`.hide-sm`).
- Every link and button in the header, period heading and filter chips is at least
  32 × 32 px to tap. Give a small text link vertical padding (with a negative margin, if
  the layout must not move).
- The brand shows only its mark on a phone; the name comes back at wider sizes.

*Why:* the 5-column day table was 15 px wider than its card at 360 px. It only made
the page scroll sideways with CI's slightly wider font, so it went unseen locally.

**Checked:** no sideways scroll; nothing sticks out of a card; tap targets ≥ 32 × 32.
The 360 px run is repeated in DejaVu Sans, a wide font that this machine and CI both have.

## 6. Light and dark mode both work

Colors come from the CSS variables (`--ink`, `--ink-2`, `--eat`, `--burn`, …), which
have a light and a dark value. Don't hard-code a color that only works on one ground.

**Checked:** every view in both modes, with no script errors.

## 7. Look at it

The check catches geometry. It can't tell whether a page reads well. After a visual
change, take a phone-sized screenshot (390 px wide) of the views you touched, in both
modes, and look at it before you push.
