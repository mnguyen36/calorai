# Design rules for the food diary

These rules keep `index.html` readable on a phone. Each one comes from a real bug.
`scripts/check_ui.js` checks them, so run it before you commit any change to the page:

```sh
npm i --no-save playwright   # once; skip where Playwright is already installed
node scripts/check_ui.js     # exit 0 = pass, 1 = a list of what broke and where
```

It serves the repo, opens the latest day, a day with nothing logged, the latest week, the
busiest week (the most days with both eaten and burned bars) and the latest month, at
360 px (also with a wider font), 390 px and 1100 px wide, in light and dark mode. The
page's clock is pinned to 9 pm on the latest logged day, so "today" (bold, partly logged)
is always in view, whatever day the check runs. `--url URL` checks a page that is already served, and `--root DIR`
checks another copy of the site (for example an old `index.html` next to `data/`).
CI runs the same check on every push that touches the page (`.github/workflows/ui-check.yml`).

## 1. Every class belongs to one component

A class styled on its own (`.bar { … }`) applies everywhere that name appears. Give each
component its own prefix or a distinct name (`.topbar`, `.jump-n`, `.more-body`), and
style its parts through it (`.colchart .bar`).

*Why:* the nav redesign styled the header as `.bar` (sticky, `margin: 0 -16px`,
`padding: 0 16px`). The week chart's bars were also `.bar`, so they took on that padding
and margin. Each day's two bars grew to 32 px, slid over each other, and the chart
looked clunky. **Checked:** a class with a global rule that sets layout (position, margin,
padding, size, display, flex/grid, border, background…) must not also be a part of
another component's selector.

## 2. Pick the chart for the question

- **Eaten vs burned, per day (week):** a bullet chart. Burned is a pale column with a blue
  top edge (the day's budget), and eaten is a solid bar inside it. The empty room above
  the bar is the deficit, and the net ("−594") sits on top. A day where you ate more than
  you burned shows the extra as an orange segment above the column. The goal line and
  the period's total ("−3,722 kcal, ≈ 1.1 lb lost") stay in the same card, so one chart
  answers "how much did I eat, burn, and net?".
- **Eaten vs burned, over time (month):** running totals as two lines, eaten and burned
  added up day by day. The shaded gap between them is the deficit so far, labeled in a
  free margin beside the line ends. The points are spaced evenly over the days that have
  both numbers; a calendar axis squeezed a few tracked days into one corner. The totals
  go in the legend, not on the lines, where the lines run through them.
- Tried and dropped: net bars from a zero line (no amounts, and all-deficit weeks hang
  upside down), a dumbbell of two dots a day (no zero line, so big and small days look
  alike), and two bars side by side (you subtract heights in your head).
- **Eaten vs goal** with no burned data is one series against a dashed goal line.
- Only days with both numbers count toward a net. Today is left out of totals until the
  day is over, and its burned column is drawn with a dashed top.
- Blue (burned/deficit) and orange (surplus) passed the dataviz palette check
  (colorblind separation and contrast) in light and dark mode. The legend names only the
  kinds that appear.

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
- A chart's date labels never wrap, and the plot ends above them. In the week chart the
  weekday sits over the day's number ("Mon" / "21"), because "Wed 23" on one line doesn't
  fit a 360 px phone. Columns use `minmax(0, 1fr)`, so a bold "today" can't widen its
  column and squeeze the others.

*Why:* on the first day of a new week, today's bold label widened its column, "Wed 23"
wrapped onto two lines, and the axis line ran through "Mon 21". The check missed it
because it ran on a day when this week held no "today" in view.

**Checked:** no two pieces of text overlap in the header, period heading, filter chips,
chart legend, charts, calendar, stats, meal headings and contributor bars. Text that
overflows its box must show an ellipsis. Each line of a chart's date labels stays on one
line, and the plot never reaches into the labels.

## 5. Phone first

- Design at 360 px wide, then let wider screens add room. Nothing may make the page
  scroll sideways, and nothing may stick out past a card's padding.
- Leave slack for wider fonts: phones and machines draw the same text at different
  widths (CI's runner drew the day table 4 px too wide for a 360 px phone). Tables keep to 4 or 5 short columns on a phone, with tight cell padding,
  and hide the least useful column (`.hide-sm`).
- Every link and button in the header, period heading and filter chips is at least
  32 × 32 px to tap. Give a small text link vertical padding (with a negative margin, if
  the layout must not move).
- The sticky bar holds only navigation, no logo: previous and next either side of
  Day / Week / Month, so you can move through time from anywhere on the page, and at the
  end a calendar icon with today's date that jumps to today (or this week or month). It
  is lit when you are elsewhere and greyed out when you are already there.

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
