# TOCB guest phone: shopping-ease and motion review

**Date**: 1 Dec 2026 · **Screens**: guest phone (welcome, menu, diet, bowl builders, dish sheet, cart, order status) and the artifact launcher
**Method**: skills make-interfaces-feel-better, web-design-guidelines (Vercel, fetched 1 Dec), audit-as-ux-eng; motion: web-animation-design, gsap-core / scrolltrigger / plugins / performance. Playwright on phone widths 320, 360, 390 and 430 with an automatic check for overflow, cut text and overlap; flows run end to end; animations counted with `document.getAnimations()` with reduced motion on and off.
**Status**: findings only. Nothing fixed yet; waiting for Keerthi's OK.

## Step 1: shopping ease

### User journey (390 px)
| Step | | Note |
|---|---|---|
| Scan, welcome, dine-in or takeaway | OK | Clear; place and kitchen wait shown |
| Find a dish | WARN | First dish starts ~1,300 px down (1.7 screens) under the stay card, oven strip, What's on, Farm to fork |
| Browse by category | WARN | 22 chips in one sideways row; the cut chip at the edge gives no hint the row scrolls |
| Set a diet | OK / WARN | Works and fits the server; sheet layout is ragged (uneven chip rows, a centred toggle label that wraps "me" alone at 320 px) |
| Search | OK | Matches names; good empty state ("No dish matches … Clear search") |
| Open a dish | OK | Sheet with source, spice, allergens |
| Build a bowl | OK / WARN | Clear groups and live drawing; chips with a note ("not vegan", "+₹60") are taller than their neighbours, so rows look broken |
| Cart | WARN | A built bowl's choices squeeze into a narrow column between the stepper and the price (10 lines at 320 px); mobile number field is 29 px tall |
| Place order | OK | Swipe or button; token and queue position shown at once |
| Order status | OK | Steps, bill so far |

### Must fix
| # | Issue | Where | Fix |
|---|---|---|---|
| 1 | The launcher draws the phone ~220 px wide (sized by window height), narrower than any phone. This is what made the header wrap to three lines, the search read "Search di" and "Ros Omelette" run into its price in Keerthi's screenshots | artifact launcher | Render the phone at a real size (390×844) and scale it to fit; add a size switch: small 360 / standard 390 / large 430 |
| 2 | Sideways rows cut cards and text unevenly: "Chocolate Tart · 3 lef", event and farm cards sliced mid-word | oven strip, What's on, Farm to fork, builders row | One rule for every row: cards sized so one full card plus a clear ~20% peek of the next shows; text inside a card wraps or clamps, never clips; first and last card line up with the page margin |
| 3 | The menu is pushed below the fold by four promo blocks | menu home | Compact stay card (one line until tapped); fold oven + What's on + farms into one row of small tiles; first dishes visible on the first screen at 390 px |
| 4 | Built-bowl lines in the cart are very tall and narrow | cart | Name and price on the first line, choices underneath at full width (clamped to 2 lines with "more"), stepper on its own row |

### Should fix
| # | Issue | Fix |
|---|---|---|
| 5 | Category chips: no sign the row scrolls; the active chip can sit off screen | Soft fade at the right edge; scroll the active chip into view |
| 6 | Chips with a second line (spice "Gentle, for most visitors", builder "not vegan", "+₹60") break row heights | One chip height per group; notes move inline after the label or to a small badge |
| 7 | Diet sheet: "Only show dishes that fit me" centred and wrapping; Clear/Done crowd the hint | Left-aligned switch row; hint above the buttons; sheet buttons full-width pair |
| 8 | Tap targets under 40 px: dish names (24 px tall; the card is the real target, fine), mobile number input 29 px | Input to 44 px; dish name keeps the card as its target |
| 9 | Prices and counts change size as they update | `font-variant-numeric: tabular-nums` on prices, totals, timers and counts (only one rule has it today) |
| 10 | Headings and card titles wrap with orphans | `text-wrap: balance` on headings and card titles, `pretty` on descriptions |

### Already good (keep)
No `transition: all`; zoom not blocked; every removed focus outline has a visible replacement; safe areas handled; reduced motion handled; live region for cart updates; empty search state; Intl for times.

## Step 2: motion

TOCB uses no GSAP: motion is CSS plus Web Animations in the builders. Adding GSAP or ScrollTrigger is not needed (no scroll-linked or pinned effects; native scroll stays). The skills' rules still apply: transform and opacity only, ease-out under 300 ms for UI, one signature moment per screen, a still fallback for reduced motion.

**Reduced motion: PASS.** With it on, nothing animates on any screen, and every screen is fully visible.

**Running with motion on (390 px):**
| Screen | Running now | Loops forever |
|---|---|---|
| Welcome | fireflies ×3 | 3 |
| Menu | steam ×6 (oven strip) | 6 |
| Bowl builder | 5 toppings re-animate on one tap (430–630 ms) | 0 |
| Cart | swipe hint | 1 |
| Order status | fireflies ×3, steam ×2, bowl steam ×3, queue chips ×4, pulsing dot (box-shadow) | 9 |

| Before | After |
|---|---|
| Order status runs 13 animations, 9 forever | One signature moment: the cup's steam while the order is cooking; fireflies, second steam and pulse removed; queue chips appear once |
| `@keyframes steam` defined twice (lines 205 and 535): the oven version silently replaces the status-screen version | One name per animation (`steam` and `oven-steam`) |
| Six oven steam loops on the menu, forever | Steam on the strip's one heading icon only, 3 cycles then still |
| Welcome fireflies loop forever | Fireflies drift once on arrival, then rest |
| `pulse` animates `box-shadow` (repaints every frame) | Pulse a pseudo-element with `transform: scale` + `opacity` |
| Builder: one tap re-animates every topping, 430–630 ms | Only the new topping animates, 220 ms ease-out; removals fade 150 ms |
| Builder default `duration: 620` | 240 ms; drawings that change base colour 300 ms |
| Swipe-to-order hint loops forever | Nudge twice when the cart opens, then still |
| `.stop-clock` arc 800 ms, `.rbar` background 600 ms | 300 ms ease-out |
| Swipe snap-back 450 ms | 250 ms ease-out |
| Dish cards replay a staggered rise on every category tap | Rise only on first load; category changes swap instantly |
| Tea pour uses `clip-path` + scale 350 ms | Keep (a rare, signature moment), 300 ms |

Keep: the bowl drawings (they are the product), sheet slide-in, press scale on buttons, the "Ready!" pop on the status screen.

## Added 2 Dec: text sizes (measured at 390 px)
| Screen | Sizes in use (px) | Text under 12.5 px |
|---|---|---|
| Welcome | 12, 13, 16, 17, 36 | 4 |
| Menu top | 10, 11.5, 12, 13, 17, 20, 21 | 14 (10 px "Gokulam · Mysuru"; 11.5 px section and event labels) |
| Dish list | 10, 11.5, 12, 13, 14, 15, 18, 20 | 11 (allergen tags, kcal line, "Make it your way") |
| Diet sheet | 10–24, nine sizes | 14 (spice notes, tags) |
| Bowl builder | 12, 14, 16, 22 | 6 (group labels) |
| Cart | 11, 11.5, 12–22 | 4 (11 px labels) |
| Order status | 12–25 | 3 |

| Before | After |
|---|---|
| 6 to 9 sizes per screen, 10 to 36 px | One scale of 5: 12 (small capitals labels only), 14 (descriptions, tags, kcal, notes), 16 (dish names, buttons, body), 20 (section and card titles), 28 (screen titles; welcome name 32) |
| 10 px place line, 11–11.5 px tags, labels and kcal | Nothing under 12 px; tags, kcal and chip notes at 14 px |
| Prices in mixed sizes | Prices 16 px, tabular figures |

Fixed already (2 Dec): the scrollbar inside the artifact's phone frame (a desktop browser draws it; real phones hide it). Hidden for the phone frame only, in browser/bridge.js; republished.
