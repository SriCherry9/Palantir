# Skin Twin print system

A summary of the system.

- **Stock and inks:** --paper #ffffff, --ink #141418 (text, lines, main action), --cyan #00a0dc, --magenta #ee3d8b, --yellow #ffd400; status --success #00697a (teal), --warn #9a4d00 (apricot), --danger #b51d63 (raspberry), each with a soft -bg tint; --focus #1d5f9e.
- **Type:** two fonts. Headings and logo: Dela Gothic One in ink with cyan and magenta out of register (--misreg). Subtitles outside verdict cards (Skin type, Skin conditions, Food, Age, tagline) are plain Livvic semibold in ink. Tertiary titles in story cards (`.subhead` other than h2, `.fold-title`) are plain Livvic semibold in ink, like the other subtitles. The final verdict title (`h2.subhead`) is Dela Gothic One with cyan and magenta out of register. Key figures: Dela Gothic One with cyan and magenta out of register (--misreg).
  Livvic for everything else: body, fields, buttons, labels and annotations. Sentence case.
- **Product names in the final verdict** (plain text in product cards): a faint wash and an underline whose shape is the call: solid = Buy, dotted = Hold off, wavy = Don't buy, double = suggested to add (`.prod`, `.weak`, `.fails`, `.new`). A `.why` line or the row text beneath gives the reason; product cards marked Buy or Don't buy have no `.why` line.
- **Scene:** drawn forest and river strip on the scan screen, pixel contour lines, outline flowers.
- **Artwork:** 29 micro-organisms as fine pixel art (one-pixel dark ink edges, ordered 4x4 dither shading, a nucleus ink, a one-pixel offset line); captured portrait and skin cross-section dithered; live camera preview plain.
- **Product entry:** search field with a result list, photo drafts with a thumbnail, and a routine layer selector.
- **Slider:** every slider is a ruler: ticks ink in up to the value, a magenta pointer carries the value in a black tag; the native range stays for keyboards and screen readers.
- **Choice chips:** a round radio mark where only one can be picked (Skin type); a square tick box where any number can (Skin conditions, Food).
- **Shape and depth:** square corners, 1px lines, 4px spacing base, yellow and cyan offset instead of shadows.
- **Files:** tokens.css (values), components.css (controls), skin.css (screens), app.js (behaviour).

## Catalogue card and product photo
- Photo (`.shot`): square, hairline border, white ground; label it when it is the only name of the product.
- Catalogue (`dialog.catalog`): search and type filters, 24 cards a page with page numbers at the bottom, Add keeps the dialog open.

## Accessibility (WCAG 2.2 AA)
- Open item: moving artwork follows the device reduce-motion setting but has no on-page pause (2.2.2).
- Open item: the skin model turns by dragging or arrow keys, with no tap alternative (2.5.7).
- Controls are at least 24px; large text wraps and is not cut off; layouts reflow to 320px.

## Scan to skin layers
One ordered-dither take (8×8 Bayer): the page dissolves around the portrait, zooms into the sampled patch, the patch falls back into four layer slabs, and the dots clear onto the model. 4.4 s, tap or any key skips, and reduced motion goes straight to the model.

## Sticky model and verdict index
- The model stays pinned to the end of the story; the closing note sits inside the story (`.story-end`). Score rows keep two lines so the model does not resize.
- On wide screens the factors sit above the model and scroll only when they would leave it too little height.
- The final verdict opens with an index (`.tally`): a count for each underline in that card.
