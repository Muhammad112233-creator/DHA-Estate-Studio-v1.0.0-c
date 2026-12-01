# DHA Estate Studio

Offline real estate advertisement design studio for DHA Lahore. Personal use.
No backend, no server database, no API keys, no subscription, no watermarks.

**Current build: version 1.0.0, Stage 15 of 15 (final testing and optimisation).** All 15 stages are built.
Every screen in the sidebar works and the studio opens with no internet. Nothing in the app pretends to work
before it does. **Read `TESTING.md`** for what was tested (1,761 automated checks in Chromium), what was
fixed in the last stage and, importantly, what could not be tested on your own PC.

## What Stage 15 changed

Mostly checking, not features: screens at six sizes, a full phone workflow, 1,368 extreme-text designs,
memory, speed and full-storage tests. Fixes: the Settings offline card now releases its listeners when you
leave it, History drops stale thumbnails, the top search box text was corrected, and design previews have
screen-reader labels. Details are in `TESTING.md`.

## Everyday workflow

1. **Once:** Maps > add a DHA map PDF/image for a phase > crop each block you sell in. Images > add photos.
2. Brand Settings > add your estate name, phone and logo.
3. Create Advertisement > fill the form (leave unknown fields empty; empty fields never appear in the design) > Generate.
4. Pick one of the three designs > Edit if needed > Export (PNG, JPG or PDF).
5. Inventory and History keep every property and every design. Backup & Restore weekly, and keep the file outside the browser.

## What works in Stage 14 (PWA and offline use)

- **Works with no internet.** The first time you open the studio from `http://127.0.0.1` or
  `http://localhost`, a service worker (`service-worker.js`) saves every file the studio needs (pages,
  scripts, styles, fonts, icons and the pdf.js files for PDF maps, 92 files, about 5 MB) in the browser.
  After that you can close Live Server, switch off Wi-Fi, open a new tab and the studio still opens,
  saves properties, imports maps, builds and exports advertisements.
- **Status.** The sidebar shows "Online · offline ready" (or "Offline mode"). Settings has a new card,
  **Offline use and installation**, with the saved version, file count and size, and these buttons:
  _Install app_, _Check for updates_, _Rebuild offline copy_.
- **Install as an app.** In Chrome or Edge, once the studio is ready, the _Install app_ button (or the
  install icon in the address bar) adds it to your desktop and start menu and opens it in its own window.
  The app icon is a plain gold "D" tile made for this project. It is not a DHA logo.
- **Updates never surprise you.** When you publish a new version, the old one keeps running until you
  press **Reload to update** in the bar that appears. Your properties, maps, photos, designs and
  settings (IndexedDB and localStorage) are never touched by an update. If the new version cannot be
  downloaded completely, nothing is changed and the working version stays.
- **Opened by double-click (`file://`)?** The studio still runs, but browsers do not allow offline caching
  or installation there. The card says so and names the fix: use Live Server.

### Publishing a change (for you, the developer)

1. Edit the files.
2. Change `VERSION` at the top of `service-worker.js` and `DHA.VERSION` in `js/settings.js` to the same new number.
3. Reload. The studio shows "A new version is ready"; press **Reload to update**.

New `.js` and `.css` files are picked up automatically if they are linked from `index.html`. Files that
nothing links to (like the pdf.js extras) are listed in `EXTRA` inside `service-worker.js`.
**While you are editing code, turn on Settings > Offline use > Developer mode.** It asks the server for the
newest file first (so you do not have to bump the version for every edit) and uses the saved copy only when
the server cannot be reached.

### Stage 14 limits you should know about

- **Needs `localhost`, `127.0.0.1` or HTTPS.** Not `file://`, and not a plain `http://` address on your network.
- **Offline copy is per address.** `127.0.0.1:5500` and `localhost:5500` each keep their own copy and their own data.
- **The first visit must be online (or on the running server).** The offline copy is made then.
- **An update needs the server running** to download. Rebuilding or checking is disabled while offline.
- **Reload to update** asks the browser to reload; if an editor has unsaved work the browser's usual
  "leave site?" question may appear. Choose _Cancel_ if you want to finish first.
- **Live Server's auto-refresh** script is blocked by the studio's security policy (it was already in earlier stages), so refresh by hand.
- **Install** is offered only by Chromium browsers (Chrome, Edge). I could not trigger the real browser install
  prompt in the automated tests: they check that the manifest is installable (Chromium reports no
  installability errors) and that the button calls the browser's prompt, with a simulated event.
- **Browser storage can still be cleared by the browser or by you.** The offline copy and your data live in the
  same place; keep making backups.
- **Tested** in Chromium only (Playwright), on a local Python server, not on Windows, Edge, Firefox or Safari.

## What works in Stage 13 (Brand Settings and Backup & Restore)

### Brand Settings

Open **Brand Settings** in the sidebar. Everything is saved on this computer only.

- **Estate name, dealer name, phone, WhatsApp** (or "same as phone"), a **line under the estate name** (for example
  "DHA Phase 6, Lahore"), **two brand colours**, a **font** for the estate name (Inter, Playfair Display,
  Montserrat or Cormorant Garamond, all bundled) and a **logo**.
- **Logo:** PNG, JPG or WebP up to 8 MB. It is checked by its contents (not its file name), shrunk to at most 800 px,
  and kept as a PNG, so a transparent background stays transparent. SVG is refused on purpose.
- A **live preview** shows a real sample design in all three sizes and any of the twelve styles, with your brand on it.
- **Brand bar:** with an estate name or a logo set, every _new_ design gets a bar along its bottom edge with the logo,
  the estate name and your line, in your primary colour with an accent line in the secondary colour. The design itself
  is drawn slightly shorter to make room, so nothing is covered. There is a switch to turn the bar off.
  Text on the bar is white or near-black, whichever reads better on your colour.
- **Nothing else is ever added:** no studio name, no watermark, no third-party branding. With nothing set there is no bar
  and designs look exactly as they did before.
- **Contact defaults:** a new property starts with your dealer name and phone. A design also falls back to them when a
  property leaves that field empty (a property with its own phone keeps it).
- **Designs keep the brand they were made with.** Each chosen design stores a snapshot (names, colours, font, logo
  reference). Changing your brand later never changes a design you already made; choose a design again (or Regenerate)
  to give it the new brand. A hand-edited design keeps its brand bar exactly as you left it.
- The brand bar is made of ordinary layers ("Brand bar", "Brand logo", ...), so the Design Editor can move, recolour or
  delete them in one design.

### Backup & Restore

- **Export a complete backup:** one `.zip` file with properties, photos, DHA maps, cropped regions, advertisements
  (with hand edits and export history), templates, brand settings and logo, and saved preferences. After it is made
  the studio **reads the file back and checks every file's checksum** before offering it. Opening the zip in Windows
  Explorer shows readable JSON files plus the pictures (nothing is hidden or encrypted). **It includes your private
  notes, so keep it private.**
- **Validate:** choosing a backup checks it completely before anything changes: the ZIP structure, every file's
  checksum, the manifest and format version, that each part parses, that no item is missing its identifier or listed
  twice, that item counts match the manifest, that every picture a record points to is present, and that nothing
  unexpected is inside. Problems are listed in plain words and Restore is not offered for a bad file.
- **Restore** has two modes. **Merge** adds only what is not on this device yet and never changes or deletes anything
  already here. **Replace** makes the device match the backup: it first offers to download a safety backup of the
  current data, then asks again in red. Everything is written in **one database transaction**, so if it fails part-way
  (for example the disk is full) the existing data is exactly as it was.
- **Clear local data:** shows what will be deleted, offers "my data only" (keeps brand, logo and preferences) or
  "everything", and needs the word DELETE typed. Unsaved drafts are removed with it.
- A backup made by a newer version of the studio (or that is not a studio backup at all) is refused with a clear
  message instead of being half-read.

### Stage 13 limits you should know about

- **Brand colours colour the brand bar only.** The twelve design styles keep their own palettes (so a design can never
  end up unreadable); they are not recoloured by your brand.
- **Designs made before Stage 13 have no brand snapshot** and stay without a bar. Choose them again to add the bar.
- **Old logos are kept.** Replacing or removing the logo does not delete the old picture, because designs made earlier
  still use it. Logos are small (at most 800 px).
- **Backups are not compressed and not encrypted.** Size is about the size of your photos and maps. The format has no
  ZIP64, so one backup (and each file inside) must stay under 4 GB and 65,000 files.
- **The browser decides where the download goes.** The studio cannot see the folder and cannot write to a folder you
  choose; move the file somewhere safe yourself (USB drive, cloud storage). A backup left on the same computer does not
  protect against that computer failing.
- Unsaved **drafts** (a half-filled form, an unsaved editor session) are not backed up. The theme and sidebar
  position stay as they are on each device and are not part of a backup.
- **Restore changes data in the browser only;** reload the studio afterwards (a button is shown) so every screen
  shows the restored data.
- Merge keeps the copy already on the device when both have the same item, even if the backup's copy is newer.
- The restore memory use grows with the number of records (they are read into memory to be checked); pictures are
  not copied into memory, they are read from the file only when stored. Tested with a 24 MB picture and a few
  properties, not with thousands of photos.
- Tested in Chromium (desktop and a 390 px phone layout) only.

## What works in Stage 12 (Property Inventory and Advertisement History)

### Property Inventory

- **Search** over title, location, features, dealer, description and notes. Every word you type must appear (any order).
- **Filters:** DHA phase, block, property type, purpose (rent / sale), status, and **price range** ("Price from" and
  "Price up to" accept `50 lakh`, `2.5 crore`, `4500000`). All filters combine. The block menu follows the phase
  you chose and only lists blocks that exist in your properties.
- **Sort** by recently updated, newest added, price (low to high or high to low) or title.
- A line under the boxes says "Showing 2 of 5 properties" and **Clear filters** brings everything back. Changing a
  status, duplicating or deleting keeps your filters.
- **Update status** (Available, Rented, Sold, Unavailable), **Duplicate**, **Edit**, **Add property**, **Delete** and
  **Generate** were already there. Each row now shows how many saved designs the property has, with a link to them.
- Deleting a property says how many saved designs stay behind in Advertisement History.

### Advertisement History

Every design you chose (Select, Edit or Export on Generate) is listed with a drawing of it. Search by title, style,
phase, block or dealer; filter by property, format, style, hand edits and whether it was exported; sort by recently
changed, newest, recently exported or title.

- **Preview**: a large drawing with the details saved in the design (property, location, price, style, format,
  number of photos, map block, hand edits, dealer, last exports). Arrow keys move between designs.
- **Edit**: opens the Design Editor on that design.
- **Export again**: opens the export dialog starting from that design's last export (type, size, resolution, fit/fill).
- **Regenerate**: opens Generate for the same property in the same format, with the property's _current_ details,
  so new designs can be made. The old design stays in history. Disabled when the property has been deleted.
- **Duplicate**: adds a copy (with the hand edits, without the export log). The original is not touched.
- **Delete**: asks first, says what is removed (the design, its hand edits, its export log) and what is not
  (the property, its photos, the maps, and files you already exported).
- Badges: **Edited by hand**, **Property changed since** (the property was edited after the design was made; a
  status change such as Sold does not count), **Property deleted**, and **N pictures missing** (a photo was removed
  from the Image Library; the design is still drawn).
- The dashboard's "Recently created advertisements" now lists the latest four with small drawings.

### What a history record preserves

| Brief item        | Where it is kept                                                                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Property details  | a copy of the property's details inside the design (survives edits or deletion of the property)                                                                                                            |
| Selected template | style and variation                                                                                                                                                                                        |
| Image references  | the ordered list of Image Library pictures chosen                                                                                                                                                          |
| Map references    | the phase and block; the saved map region is looked up when the design is drawn                                                                                                                            |
| Design settings   | format, hand edits (every layer), export log                                                                                                                                                               |
| Branding settings | the dealer name and phone stored with the property details; since Stage 13 also a snapshot of the brand (estate name, colours, font, logo reference) for designs chosen after Brand Settings was filled in |

### Stage 12 limits you should know about

- **Maps are references, not copies.** If you replace or delete a saved map region after making a design, the design
  is drawn with the region as it is now. Pictures are also references: delete a photo from the Image Library and
  the design shows that photo as missing (it is flagged, not crashed).
- **Regenerate does not edit the old design.** It makes new ones from the property's current details. There is no
  "update this design from the property" button, so your hand edits are never overwritten.
- **When a property is deleted** its designs stay and can still be edited and exported, but they cannot be regenerated.
- **Brand snapshot:** (added in Stage 13) designs chosen before then have none.
- Filters are not remembered after you leave the screen (so a forgotten filter never hides your properties).
- A price range leaves out properties that have no price.
- Thumbnails are drawn one at a time as they scroll into view, so a very long history fills in gradually.
- Tested in Chromium (desktop and a 390 px phone layout) only.

## What works in Stage 11 (Export)

Press **Export** on a Generate Advertisement card, in the large preview, in the "chosen designs" list, or in the
Design Editor toolbar. On Generate, Export keeps the design the way Select does (a saved property is needed); in the
editor it exports **what is on the page right now**, including changes you have not saved (the dialog says so, and
the saved design is not changed).

- **File types:** PNG, JPG and PDF. All three are made on this computer; nothing is uploaded.
- **Sizes:** Story / Status 1080 x 1920 (WhatsApp Status, Facebook Story, Instagram Story), Square post 1080 x 1080
  (Facebook Post, Instagram Post), Landscape advertisement 1920 x 1080, or **Custom** width and height. Presets can
  be exported at **1x, 2x or 3x** (3x story = 3240 x 5760).
- **The design is drawn again at the final size**, not stretched, so text and shapes stay sharp. Photos are decoded
  at up to 4096 px on their longest side and are never enlarged beyond the pixels they really have.
- **A size with a different shape from the design** (a story design on a square, say) asks you to choose:
  **Keep whole design** (white or black bars) or **Fill the picture** (the design is enlarged and the edges are
  cropped; the dialog shows how much, for example "about 44%"). The preview in the dialog shows the result.
- **Quality:** JPG 98 / 92 / 80%. PDF "Standard" stores the picture as a 95% JPG; "Lossless" stores the exact pixels
  (up to 16 megapixels).
- **PDF** is one page whose size is the picture size (96 pixels per inch, so 1080 x 1920 px = 810 x 1440 pt).
  It is written by the app itself (`js/export-core.js`), with no library.
- **No watermark, no app interface, no margins** in the file. JPG and PDF have no transparency, so see-through
  areas become white. A PNG keeps transparency only when a design has its background layer deleted and is exported at its own shape; otherwise bars or white fill the space.
- **File names** are built from the title, style and size (`DHA-1-Kanal-House-Luxury-Gold-1080x1920.png`) and can be
  typed over; characters Windows rejects are replaced.
- **Checks before you get the file:** the finished PNG/JPG header is read back and must match the size you asked
  for; a PDF must start and end correctly. If a check fails, nothing is downloaded and the dialog says so.
- **Your last choices** (file type, resolution, quality, fit/fill, bar colour, custom size) are remembered.
- Each export is noted on the design (last 20: type, size, name, time) so Advertisement History can offer
  "Export again" (it starts from that design's last export). Nothing else about the design, property or pictures is touched.

### Stage 11 limits you should know about

- **Limits you cannot lift from inside the app:** 100 to 8192 px on each side and 40 megapixels, because a
  browser runs out of memory on larger canvases (the PC this was planned for has 8 GB). The dialog explains
  every refusal. "Fill" is also refused when the cropped-away working picture would exceed the limit.
- **Designs are built for three shapes** (story, square, landscape). Exporting to another shape means bars or
  cropping; it does not re-lay-out the design. To get a native layout, change the format on the Generate page.
- **No DPI / print-size metadata** is written in PNG or JPG, and PDF pages are sized at 96 px per inch. For
  printing a large poster, export at 2x or 3x or a custom size and let the printer scale it.
- **Colours are sRGB only.** There is no CMYK output, so a print shop's colours can differ from the screen.
- **Where the file goes is decided by your browser.** It normally goes to the Downloads folder; the app cannot
  choose the folder, and it cannot tell whether you later move or delete the file.
- **The "check" reads the file header and structure**, not every pixel. The tests in this project did decode
  the PNG, JPG and PDF files with PIL, poppler, qpdf and pypdf (this project's test run, not something the app does for you).
- PNG files at 3x are several megabytes and take a few seconds on a modest PC; the dialog shows progress.
- Tested in Chromium (desktop and a 390 px wide phone layout), not on a real phone. Safari and Firefox were not tested.

## What works in Stage 10 (Design Editor)

On a Generate Advertisement card (or in the preview, or in the "chosen designs" list) press **Edit**. The
design is kept for the property and opens in the **Design Editor**. You can also open the editor from the
sidebar and pick any chosen design.

- **Select and move**: click a part to select it, drag to move. Shift-click (or Shift-click in the Layers list)
  selects several; Ctrl+A selects all editable layers. Pink guides snap to the page edges, the page centre
  and the edges and centres of other layers while you move (hold Alt to switch snapping off).
- **Resize and rotate**: corner and side handles, a rotate handle (Shift = 15° steps), or type exact values
  for X, Y, width, height and rotation. Text corners scale the whole text; text side handles change the width.
- **Text**: words, typeface (the four bundled families only), weight (only weights that are really bundled, so
  nothing is faked), size, colour with transparency, alignment, line and letter spacing, CAPITALS, italic
  (where a real italic exists), shadow. Text keeps the size you choose and grows downward; it is never cut off.
- **Colours and shapes**: fill (one colour or the design's own gradient stops and angle), border, corner
  radius, shadow, opacity, line thickness and dashes. The page background is edited with nothing selected.
- **Layers**: list with names, show/hide, lock, drag to reorder, plus Bring to front / forward / backward /
  Send to back and align-to-page buttons. Backgrounds and full-page pictures are chosen from the list so they
  never block clicking what is on top.
- **Add**: text, rectangle, circle, line, a **picture** or **logo** from the Image Library (the picker can
  upload a new file), and the **block map** you cropped in the DHA Maps Library. If the property's block has
  no saved map the editor says so and adds nothing; no map is ever drawn from guesses.
- **Replace picture** swaps a photo in place.
- **Undo / redo** (Ctrl+Z, Ctrl+Y; 120 steps), **zoom** (buttons, Ctrl+wheel, +/-, 0 = fit), **pan** (hand
  tool or hold Space), keyboard nudge (arrows, Shift = 10), duplicate (Ctrl+D), delete.
- **Save** (Ctrl+S) keeps the layers with the design. **Save as copy** makes a second design from your edits.
  **Original design** throws the hand edits away (after asking) and draws the design from its style again.
- **Unsaved work is not lost**: it is also kept as a draft in this browser, and you are offered to restore it
  next time you open that design. Leaving the page with unsaved changes also triggers the browser's warning.
- Choosing the same design again on the Generate page never throws away hand edits.

### Stage 10 limits you should know about

- **Text is edited in the Properties panel**, not by typing on the canvas. Double-click on text jumps to the box.
- **No box (marquee) selection**: use Shift-click or Ctrl+A.
- **Guides appear while moving, not while resizing or rotating.**
- **Fonts are limited to the four bundled families** (Inter, Playfair Display, Montserrat, Cormorant Garamond);
  there is no font upload. Rotation of lines is done by moving their end points.
- **No grouping, no cropping handles** (use "Fill the box" and the crop sliders), no image filters, no free
  drawing, no curved text.
- **A picture removed from the Image Library later** leaves a "missing picture" layer; it stays in the list
  so you can replace or delete it.
- **Saved edits belong to one design record.** Changing the property's facts afterwards does not rewrite the
  words you edited by hand (that is the point of hand edits); use "Original design" to draw it fresh.
- Touch screens: dragging and the hand tool work, but pinch-zoom of the page is not implemented (use the
  zoom buttons). The editor was tested in Chromium (desktop and a 390 px phone width), not on a real phone.
- Export to PNG, JPG and PDF arrived in Stage 11 (see above).

## What works in Stage 9 (Three variations)

Open **Generate Advertisement** (sidebar, the Generate button in the Inventory list, or the
Generate button on the Create form). Pick a saved property, your unsaved draft, or one of four
labelled samples. The app draws three designs at once:

- **A - Premium Luxury**, **B - Modern Professional**, **C - Minimal Elegant**. Each slot picks from its own
  set of styles, using the Stage 8 ranking for that property, so a plot with a saved block map gets the
  Plot design and an apartment gets the Apartment design.
- **The three must differ in layout, not just colour.** Before showing them the page measures where the
  photo, title, price, contact and map sit in each design (in all three sizes) and avoids any pair that
  is too close (minimum 0.15 on that measure). A recoloured copy of one layout measures 0.
- **Preview** (large, with arrow keys and a size switch), **Select** (keeps the design with the property,
  its photo order, the size and a copy of the property details), **Regenerate** (moves that slot to another
  style of the same character that is not already on screen, otherwise it rotates the cover photo),
  **Regenerate all three**, and **Duplicate** (up to nine cards on screen, **Remove copy** takes one off).
- Chosen designs are listed under the cards with thumbnails and survive a reload. Removing one asks first
  and never touches the property or its photos.
- Sample and unsaved-draft designs can be looked at but not kept; the page tells you to save the property.

### Stage 9 limits you should know about

- **The designs are chosen from the twelve fixed styles**, not invented per property. Regenerate cycles
  through the styles that suit the slot; when every style of a slot is already showing, it rotates the cover.
- **"Genuinely different" is a measurement of box positions**, and the 0.15 limit is my assumption. For a
  plot with a map but no photo, and for an almost empty property, there are fewer parts to compare, so
  those pairs can score 0.10-0.15 (checked by eye: they still look different).
- **Export** arrived in Stage 11. Edit (added in Stage 10) keeps the design and opens the editor;
  "Edit details" opens the property form; Select only keeps the design.
- **A chosen design needs a saved property.** Deleting a property does not delete its chosen designs
  (they keep their own copy of the details); the history screen for them arrives in Stage 12.

## What works in Stage 8 (Intelligent layout engine)

The engine is plain JavaScript rules in `js/layout-engine.js`. There is no AI model, no API and no
network. It only **recommends**; it never edits a saved property. Open **Advertisement Templates**
and choose a property to see it work.

- **Recommended style** with reasons, shown at the top of the gallery. Every style gets a match
  percentage and a one-line reason; "Order styles by" switches between best match and style number.
- **It works out what kind of property this is**: a house, apartment, plot or commercial property;
  whether it is premium (price, plot of a kanal or more, large covered area, features such as pool,
  basement, home theatre or lift); and how much there is to say (little, normal, a lot).
- **Examples from your brief**: a premium house leads to the luxury styles; a furnished apartment
  for rent to the interior collage; a residential plot with a saved block map to the Plot style
  (without a map it drops down, because the Plot style would show only a sketch); a shop or office to
  the commercial and corporate styles.
- **Cover photo**: if you have sorted your photos by room in the Image Library, the engine suggests
  the best cover for the property type (exterior first for a house, living room first for an
  apartment, floor plans never lead; sharper, better-shaped and favourite photos also count).
  It changes a photo's place only when another one clearly leads. A tick box lets you switch this
  off, and only the preview changes: your saved photo order is never touched.
- **How each style is laid out**: the large preview lists how the style places the image, typography,
  price, location, map, contact section and colours. A test checks the map claim against the real
  drawings.
- **Your default style** gets a small bonus in the ranking. It does not override a clearly better match.
- The ranking also yields three clearly different compositions (for Stage 9, which will build the
  Premium Luxury, Modern Professional and Minimal Elegant variations).

### Stage 8 limits you should know about

- **Typography, price, location, map, contact and colours are chosen by choosing a style.** Each of the
  twelve styles has its own fixed composition; the engine picks between them. It does not yet mix
  and match, for example, one style's colours with another's layout. The editor in Stage 10 is where
  you adjust details by hand.
- **The thresholds are my starting assumptions, not market data** (for example Rs. 100 million for a
  premium house for sale, Rs. 400,000 a month for a premium house rent, one kanal for a large plot).
  They are listed in one place, `RULES` at the top of `js/layout-engine.js`.
- **It cannot see what is in a photograph.** Cover-photo suggestions rely on the category you gave
  the photo, its size and its shape. Unsorted photos keep your own order.
- The match percentage is a guide to compare styles for one property, not a quality score.

## What works in Stage 7 (Professional advertisement templates)

Open **Advertisement Templates** in the sidebar.

- **Twelve design styles**, each drawn live on a canvas from the property you choose: 1 Luxury Gold,
  2 Premium Black and Gold, 3 Modern White and Blue, 4 Corporate, 5 Minimal Luxury, 6 Premium
  Apartment, 7 Modern House, 8 Commercial Property, 9 Professional Plot, 10 Modern Glassmorphism,
  11 Elegant Dark, 12 Premium DHA Branding.
- **Three sizes** per style: Story / Status 1080x1920, Square post 1080x1080, Landscape 1920x1080.
  Each size has its own composition, not a stretched copy.
- **Preview with** saved properties, your unsaved draft from Create Advertisement, or four clearly
  labelled sample properties (house, apartment, plot, commercial). Samples are never saved.
- **Large preview** with Previous / Next (also the left and right arrow keys) and a format switch.
- **Make default** remembers one favourite style in this browser (LocalStorage). It is only a
  stored preference for now; later stages will start new advertisements from it.
- **Empty fields never appear.** The layouts measure the content first and place only what exists:
  no price means no price panel, no contact means no contact block, no photo means a neutral
  placeholder drawing, and so on. Long text is wrapped and shrunk to fit; as a last resort it is
  cut with an ellipsis, so nothing overlaps or leaves the page.
- **Photos and maps are used.** The photos you attached (first = cover) are placed with a focal-point
  crop. For plots the saved block map (with your location marker) is placed beside the details.
  The gallery tells you when a property has no photo or no saved block map.
- Everything is local: the new fonts (Montserrat and Cormorant Garamond) are bundled, nothing is
  downloaded, no network request is made.

**Not in Stage 7:** export to PNG, JPG or PDF (Stage 11), choosing a style automatically from the
property type and producing three variations (Stages 8 and 9), editing a design by hand (Stage 10),
and saving generated advertisements to History (Stage 12). The buttons for those do not exist yet.

### Stage 7 limits you should know about

- **Placeholder artwork is abstract.** When a property has no photo, a flat drawing of a house,
  apartment block, shopfront or plot grid stands in. It is not a photograph and you should add real
  photos before using an advertisement.
- **Plots without a saved block map** show a simple sketch instead. Nothing about DHA geography is
  invented: the real map appears only after you crop and save that block in the Maps Library.
- **"Premium DHA Branding"** is a green-and-gold style with the words "DHA LAHORE" set in
  type. It does **not** contain the official DHA logo. Add your own logo in Stage 13 if you are
  entitled to use it.
- **Glassmorphism** uses the browser's canvas blur filter. It was tested in Chromium (Chrome and
  Edge use the same engine). Other browsers without that filter would show plain translucent panels.
- **Fonts** are limited to the bundled Inter, Playfair Display, Montserrat and Cormorant Garamond.
- **Urdu or other right-to-left text** is not designed for in these templates; Latin text only.
- Contrast and layout were checked by automated overlap, bounds and size tests (see below) and by
  looking at the rendered pictures. I did not run a numeric contrast-ratio audit.

## What works in Stage 6 (Image management)

- **Image Library**: upload many JPG, PNG or WEBP photos at once (button or drag and drop). Each
  file is checked by its real content, not its name. A per-file report says exactly why a file
  was refused (not an image, GIF, PDF, empty, over 60 MB, over 80 megapixels, damaged).
- **Organise**: category, tags, favourites, rename, search, sort, and filters for originals and
  edited versions. Thumbnails load lazily. Photos shot on a phone appear the right way up.
- **Originals are never modified.** The file you upload is stored byte for byte. Editing creates
  a separate edited picture that remembers its settings, so you can reopen and adjust it.
  _Save as new version_ adds another picture; _Update this version_ re-renders the same one.
- **Photo editor**: crop by shape (square, 4:5, 5:4, 4:3, 3:4, 16:9, 9:16) with drag and zoom,
  rotate in quarter turns, flip, brightness, contrast, colour strength, blur, a colour overlay
  (solid or a fade from the top or bottom), rounded or oval mask, and output type (JPG, WEBP or
  PNG), quality and longest side with a live file-size estimate. The preview is what is saved.
- **Large photos**: editing uses a reduced working copy; the full photo is decoded only when you
  save and released straight after. Photos are never enlarged beyond their real size.
- **Replace** a photo with a better copy (properties and edited versions keep working).
- **Attach photos to a property**: card 7 on the property form. Up to 12 photos, first = cover,
  reorder, remove, upload from inside the picker. Deleting a library photo warns you first
  and lists the properties it affects; a property then shows a "Photo missing" notice.

**Not in Stage 6:** placing photos into a finished advertisement (done in the Stage 7 templates; hand placement comes in Stage 10).

### Stage 6 limits you should know about

- Cropping uses fixed shapes with drag and zoom. There are no free-form handles and no fine
  "straighten" angle (rotation is in 90° steps).
- Brightness, contrast, colour and blur use the browser's canvas filter. They were tested in
  Chromium (Chrome/Edge). If a browser lacks it, the editor says so and those sliders do nothing.
- Everything is processed on the CPU on the main page, one photo at a time. A 70 megapixel photo
  needs roughly 280 MB of memory for a moment when saved; if the browser runs out, the editor
  suggests a smaller longest side and keeps your edits.
- A mask needs PNG or WEBP to stay transparent. In JPG the cut corners become white (the editor
  warns you). If a browser cannot write WEBP, PNG is used and you are told.
- Pinch zoom was tested with synthetic touch events only, not on a real phone.
- Photos live in this browser's storage (IndexedDB). Back them up with Backup & Restore (Stage 13).

## What works in Stage 5 (Map cropping and retrieval)

- **Crop blocks**: open any map and draw a rectangle around a block by hand. Zoom with the
  mouse wheel, the buttons, two fingers or `+` / `-`; pan with the **Move map** tool or by holding
  `Space`. Resize with the eight handles, move by dragging inside, or nudge with the arrow keys
  (`Shift` + arrows resize). A live preview and a **full quality preview** (drawn from the
  original file) show exactly what will be saved
- **Save by phase and block**: choose the DHA phase, type the block (`B`, `Block B` and `b` are the
  same block) and save. A name is filled in for you. Multi-page PDFs remember the page
- **Automatic retrieval**: in Create Advertisement, choosing a phase and typing a block shows the
  saved region straight away. If there is none, it says so and takes you to the library
- **Location marker**: click the region to place a pin (or use the arrow keys). It is saved with
  the property, and cleared if you change the block, so it is never shown on the wrong map.
  It never appears in the listing text
- **Block regions tab** in the library: every saved region with a preview, **Adjust** (reopens the
  editor) and **Delete**. One region per phase and block; saving over an existing one asks first
- **Search** (maps and block regions) and **Replace map file** (from Details). Replacing keeps
  your regions, cuts them again from the new file, and warns if the new file has a different
  shape or fewer pages, since a region there would be deleted or might not line up
- Regions are stored as fractions of the page, so a sharper copy of the same map keeps them
  aligned and gives sharper results. Saved regions are redrawn from the **original** file at the
  size needed, never enlarged from a thumbnail
- Deleting a map says how many saved regions go with it, and removes them together

**Not in Stage 5:** placing the region and marker into a finished advertisement (Stages 8 to 10).
The marker is stored and shown in the form; the layout engine will use it later.

### Stage 5 limits you should know about

- While editing, a PDF page is drawn once at up to 4096 pixels on its longest side, so extreme
  zoom in the editor looks soft. The saved region, its preview and retrieval are redrawn sharply
  from the PDF
- Pinch zoom was tested with generated touch events only, not on a real touch screen. Mouse and
  keyboard were tested in full
- Only one region can exist per phase and block (for example, one "Block B" in Phase 6). If a
  block spans two map sheets, crop the part you advertise most or merge them into one image first
- Everything you type is kept as a draft about 0.4 seconds after you stop. Closing the tab in
  that instant can lose the last keystroke
- No automatic block detection. Every rectangle is drawn by you

## What works in Stage 4 (DHA Maps Library)

- **Add maps**: choose files or drop them on the page. PDF, PNG, JPG and WEBP, up to
  150 MB each, many at once. Pick the DHA phase (1 to 9, "Other area" or "not set") first
- **Real file checks**: a file is identified by its contents, not its name. A text file
  renamed `.png`, a GIF, an empty file, a password-protected PDF, a damaged PDF and an image over
  80 megapixels are each refused with a plain reason. A refused file changes nothing
- **Originals are stored unchanged** (checked byte for byte). A small thumbnail is stored beside each
  one, so the library opens fast even with large maps
- **Preview** any map; multi-page PDFs have page buttons. **Details** renames a map,
  changes its phase or adds a note. **Delete** always asks first, and says if saved block
  regions would go with it
- Filter by phase; adding the same file twice asks before keeping both
- Failures are handled: when storage is full the batch stops and says so, and a map and
  its file are always saved together or not at all

Cutting out blocks was added in Stage 5. Nothing reads the map or guesses where a block is.

### Stage 4 limits you should know about

- Very large PDFs are read into memory when opened. The test files were small (the biggest was
  about 270 KB), so behaviour with 100 MB PDFs on your PC is untested
- PDF previews are drawn at up to 2400 px on the longest side. Stage 5 will render at the
  resolution needed for cropping
- PDFs that use non-embedded Chinese, Japanese or Korean fonts may show blank text
  (character maps are not bundled)
- Image decoding uses your computer's memory: a 70 MP image needs roughly 280 MB briefly
  (calculated from 4 bytes per pixel, not measured). The largest image tested was 27 MP
- Database version is now 2 (a new `mapFiles` store). Existing properties are kept; this was
  tested by upgrading a real version-1 database

## What works in Stage 3 (IndexedDB)

- **Save property**: the form now saves to the browser's IndexedDB. The saved
  record survives closing the browser and restarting the computer
- **Edit**: open any saved property from the inventory; the same form loads it.
  Edits you have not saved are kept as a separate draft for that property, so
  leaving the page never loses them. You can restore or discard them
- **Property Inventory** (basic list): edit, duplicate, change status
  (Available, Rented, Sold, Unavailable) and delete, always with a
  confirmation before anything is removed. Search, filters and sorting
  were added in Stage 12 (see below)
- **Dashboard** numbers are real. "Available for rent" and "Available for sale"
  count only properties whose status is Available, so a sold house drops out
- **Application Settings > Data on this device**: real storage usage, how many
  items are stored, and a button asking the browser to protect your data
- **Failure handling**: a full disk, a blocked browser (private window), or
  data from a newer version each produce a plain message. A failed save never
  loses what is on screen, and a failed write is never reported as saved
- Every store the brief lists exists already (properties, images, maps, map
  regions, templates, advertisements, designs, settings) with fixed indexes,
  including a [phase, block] index for map retrieval. Only properties are used
  in the interface so far; the others are tested at database level

### Data layout (for developers)

`js/database.js` is a small versioned wrapper. To change the layout later, add a
function to the end of `MIGRATIONS`; never edit an earlier one. Every write
resolves only after the transaction commits.

A saved property looks like this:

```
{ id, schema, createdAt, updatedAt, status, purpose, type, phase, block,
  amount, title, location, searchText,
  data: { ...every form field, exactly as typed... } }
```

The flat fields exist so lists and filters do not have to re-read `data`.
`data` is the source of truth. Private notes are stored in `data` and never
appear in previews, copied text or advertisements.

### Storage limits you should know about

- Data lives in this browser profile, for this exact address. `localhost:5500`
  and `127.0.0.1:5500` are separate stores. Pick one and keep using it
- Clearing browsing data or site data deletes it. Make a backup from Backup &
  Restore (Stage 13) regularly and keep the file somewhere else
- Chrome may clear a site's data under heavy disk pressure unless it grants
  "persistent storage". The settings page shows whether it has and lets you ask.
  Chrome decides, and may refuse
- Private or incognito windows do not keep data. The studio detects this and says so

## What works in Stage 2 (Create Advertisement)

- The full property form from the brief: purpose (rent/sale), type, DHA phase,
  block, street, house, sector, landmark, areas, rooms, parking, floors,
  furnishing, features, price, contact and description
- Fields adapt to the property type (a plot shows plot size and dimensions, a
  shop shows washrooms, an apartment hides plot area, and so on). Values you
  typed are kept if you switch type and back
- Pakistani money: type `125000`, `1,25,000`, `85 lakh` or `2.5 crore`; it is
  tidied to `250,000` and shown as `Rs. 250,000 · 2.5 Lakh`
- Areas in Sq. Ft., Marla or Kanal. Values are shown exactly as entered and are
  never converted, because the size of a marla differs between sources
- Pakistani phone numbers are recognised in any common format and shown as
  `0300-1234567` (`+92` and `0092` forms work). Odd numbers only warn
- A live listing preview that shows only fields that have a value
- Automatic draft saving in this browser, restored when you come back
- **Copy listing text**: a clean caption for WhatsApp or Facebook
- Private notes are for you only and never appear in the preview or copied text
- Block names are free text on purpose, so they always match your own maps

**Not in Stage 2:** photos (Stage 6), maps (Stages 4 to 5) and design generation
(Stages 7 to 9). Saving to the inventory was added in Stage 3.

## What works in Stage 1

- Premium dashboard with overview cards (true zeros until Stage 3 adds storage)
- Sidebar with all 11 sections, desktop collapse, mobile drawer
- Light, dark and system theme, remembered between visits
- Global search over sections (Ctrl+K or `/`), keyboard navigable
- Notification bell with saved history
- Online/offline indicator
- Application Settings page (theme, compact sidebar, clear notifications)
- Keyboard and screen-reader support, reduced-motion support
- Fonts and icons bundled locally; the page makes no external requests

## Windows setup (VS Code)

You need only two free things.

1. **Install VS Code**: https://code.visualstudio.com
2. **Install the Live Server extension**: in VS Code press `Ctrl+Shift+X`,
   search for **Live Server** (publisher: Ritwick Dey), click **Install**.

No Node.js, npm or Python is needed to run the app.

## Run the app

1. Unzip `DHA-Estate-Studio` somewhere permanent, for example `C:\DHA-Estate-Studio`.
2. In VS Code choose **File > Open Folder** and pick that folder.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Your browser opens at `http://127.0.0.1:5500`. Use Chrome or Edge.

Live Server is only a development helper that serves the files on your own
computer. It is not a backend and the finished app does not depend on it.

**Do not rely on double-clicking `index.html`.** The studio does open that way
(`file://`), but service workers (offline mode and installation, Stage 14) are not
available from `file://`. Offline behaviour was tested on `localhost` only.
Open it once through Live Server and it can then work without it.

## Project structure

```
DHA-Estate-Studio/
  index.html            app shell
  TESTING.md            what was tested, what was not, a ten-minute check for your PC
  manifest.json         app name, colours and icons (installable app)
  service-worker.js     offline cache, versioned; see "Publishing a change"
  assets/icons/         app icons (192, 512, maskable, apple-touch, favicon)
  css/                  pwa.css, style.css (tokens, components), dashboard.css, forms.css, inventory.css, maps.css, images.css, templates.css, generate.css, editor.css, export.css, history.css, brand.css, responsive.css
  js/                   app.js (router), settings.js, ui.js, dashboard.js, icons.js, theme-boot.js,
                        property.js (data model, money, phone, validation, summary),
                        database.js (IndexedDB layer and migrations),
                        inventory.js (property repository, dashboard stats, inventory list),
                        maps-core.js (file checks, thumbnails, pdf.js loader, region maths and drawing),
                        regions.js (saved block regions, retrieval by phase + block),
                        maps.js (map repository and the Maps Library view),
                        crop.js (the block-cropping editor),
                        images-core.js (photo logic and canvas rendering, no storage),
                        images.js (photo repository, Image Library view, photo picker),
                        image-editor.js (the photo editor),
                        scene.js (canvas scene engine: shapes, gradients, images, glass, text fitting),
                        ad-content.js (property record -> the words and numbers an ad may show),
                        templates.js (style registry, layout builder, artwork, photo and map loading),
                        styles-a.js, styles-b.js, styles-c.js (the twelve styles),
                        layout-engine.js (local rules: property type, style ranking, cover photo),
                        templates-view.js (Advertisement Templates gallery),
                        ads.js (chosen designs repository),
                        generate.js (Generate Advertisement view: three variations),
                        editor-core.js (editor logic: geometry, guides, history; testable without a page),
                        editor.js (Design Editor view),
                        export-core.js (export sizes, limits, fit/fill maths, file names, PDF writer; testable without a page),
                        export.js (export dialog, drawing, encoding, checking, download),
                        lists-core.js (search, filter and sort rules for inventory and history; testable without a page),
                        history.js (Advertisement History view and the thumbnail drawing queue),
                        brand-core.js (brand rules, colours, snapshot, brand-bar layout; testable without a page),
                        brand.js (brand store, logo handling, Brand Settings view),
                        backup-core.js (CRC-32, ZIP writer and reader, backup layout and validation; testable without a page),
                        backup.js (export, validate, restore, clear local data, Backup & Restore view),
                        pwa.js (registers the service worker, offline status, updates, install, Settings card),
                        create.js (Create Advertisement view: new and edit)
  assets/fonts/         Inter, Playfair Display, Montserrat, Cormorant Garamond (woff2) with licences
  libraries/lucide/     Lucide icon licence (icons are inlined in js/icons.js)
  libraries/pdfjs/      pdf.js 6.5.438 (legacy build), worker, wasm decoders, fonts, licence
  maps/  templates/     reserved for later stages
```

Later stages add `database.js`, `property.js`, `maps.js`, and so on, exactly as
in the project brief. Scripts are plain files (no build step, no modules).

## Dependencies

Bundled locally: fonts (Inter, Playfair Display, Montserrat, Cormorant Garamond), Lucide icons and pdf.js. See `OPEN_SOURCE_CREDITS.md`.

## Honest limitations

- **File access:** a browser app cannot write into a folder you choose without
  asking. Everything is stored in the browser's IndexedDB (Stage 3), so clearing
  site data deletes it. Use Backup & Restore regularly and keep the file elsewhere.
- **Storage is per browser and per address.** `localhost:5500` and
  `127.0.0.1:5500` are different stores. Pick one address and keep using it.
- **PDF maps** are read with the bundled pdf.js (Apache-2.0), loaded only when a PDF is used.
- **Maps are never read automatically.** You crop each block once by hand and the
  app reuses your saved region.
- **Local AI** (background removal and similar) is optional research only. Your
  PC (8 GB RAM, integrated GPU) is modest, so it is not planned for the core app.

## Roadmap

1 Dashboard (done) · 2 Property form (done) · 3 IndexedDB (done) · 4 Maps library (done) · 5 Map
cropping (done) · 6 Images (done) · 7 Templates (done) · 8 Layout engine (done) · 9 Variations (done) · 10 Editor (done) ·
11 Export (done) · 12 Inventory and history (done) · 13 Branding and backup (done) · 14 PWA offline (done) ·
15 Testing and optimisation (done)
