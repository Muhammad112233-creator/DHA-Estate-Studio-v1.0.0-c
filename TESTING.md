# Testing report (Stage 15, version 1.0.0)

This file says what was tested, how, what was found, and, just as important, what was **not** tested.
Read the "Not tested" section before you rely on the studio for client work.

## How it was tested

All automated tests ran in the build environment (a Linux server), not on your Windows PC.
Unit tests run the logic code on its own in Node.js. Browser tests drive a real **Chromium** with
Playwright against a local web server (the same kind of thing Live Server is). Outside programs
checked the files the studio produces: Python `zipfile` and `unzip -t` for backups, `pdfinfo`,
`pdftoppm` and `qpdf --check` for PDFs, PNG headers for images.

| Area | Checks that passed |
|---|---|
| Unit tests (logic only) | 446 |
| Stages 1 to 13 browser tests (dashboard, form, database, maps, cropping, photos, templates, layout, variations, editor, export, inventory/history, brand and backup) | 1,088 |
| Stage 14 browser tests (offline reload, update flow, failed downloads, developer mode, install button, `file://`) | 73 |
| Stage 15 browser tests (screens at six sizes, phone workflow, extreme text, memory, speed, full storage, accessibility structure) | 154 |
| **Total** | **1,761, none failing in the final run** |

## What Stage 15 checked

- **Static audit.** No `http(s)://` address in the app's own code, no `eval`, no leftover debug logging,
  no TODO or placeholder text, no external request during any test. The page's security policy blocks
  remote scripts and connections. (pdf.js contains web addresses inside its own comments and error
  text; the policy stops it from ever contacting them.)
- **Screens at six sizes** (360, 412, 768, 1024, 1366 and 1920 px wide): every screen opened with no
  console error, no sideways scrolling and nothing cut off at the screen edge.
- **Full workflow on an emulated phone** (Pixel 7, touch only): upload photos and a map, crop a block with a
  finger drag, fill the form, pick photos, generate three designs, export PNG, JPG and PDF (checked as real files),
  edit a design by touch, make a backup, reload with no connection.
- **Extreme text.** 19 awkward property records (very long names, 30 features, a 400-word description,
  the largest price the form accepts, Urdu text, emoji, pasted HTML) x 12 styles x 3 formats x brand bar on or
  off = 1,368 designs. No error, nothing drawn outside the picture, no blank design, a price or phone number
  was never cut short. Long landmark or name text is shortened with "..." by design. Pasted HTML is drawn as plain text.
- **Memory.** 14 rounds of generate, export, preview, edit, history, photos and maps left the page's
  memory flat (the count of page elements before and after was identical).
- **Speed** with the processor slowed 4x in Chromium: three designs ready in about 1.1 s, editor open
  about 1.1 s, a 1080 x 1920 PNG about 0.8 s, a PDF about 0.9 s. Inventory of 600 properties opens in about
  0.5 s and a search answers in about 0.4 s.
- **Full storage.** With the browser's database refusing writes, uploading a photo saves nothing half-way and shows
  "Your device is out of storage space..."; with local settings full, nothing crashes.
- **Accessibility structure** on every screen: every button and field has a name, no repeated ids,
  one main heading, a page language, a main area, pictures have text alternatives, and keyboard focus is visible.

## Problems found and fixed in Stage 15

1. **Settings kept listening after you left it** (a leak in my Stage 14 offline card). Fixed: it now
   removes everything when you leave the screen.
2. **History kept old thumbnails of designs that had since changed.** Fixed: they are dropped at once,
   and the cache is smaller.
3. **Out-of-date text in the top search box** promised property search "with their modules". Now it points to
   the Inventory and History search boxes.
4. **Design previews had no text alternative** for screen readers on the dashboard; the editor's invisible
   drawing layer was announced. Fixed.
5. Three of my own tests were wrong (not the app) and were corrected; this is recorded so you know
   the final numbers come from tests that can fail. For example, with the service worker blocked, an offline
   load really does fail.

## Not tested (please do this yourself)

- **Your Windows PC.** Not run on Windows, Edge, Firefox or Safari, or on a real phone or tablet.
  Speed was measured on a different, faster computer with the processor slowed down, so it is only a guide for
  an i5-4670S with 8 GB RAM and integrated graphics.
- **Your real DHA map files.** Tests used drawn sample maps and sample PDFs. Large scanned maps (hundreds of MB)
  and password-protected or unusual PDFs may behave differently.
- **Thousands of photos.** Tested with a few photos, one 24 MB backup, and 600 properties; not with a
  multi-gigabyte photo library.
- **Real install prompt.** Chromium reports the app as installable, but the browser's own install dialog
  cannot be triggered by the test, so "Install app" was tested with a simulated prompt.
- **Urdu text.** It is drawn and joined correctly using your computer's own fonts, but no Urdu font is bundled,
  so its look depends on the fonts installed on the PC (Windows has several).
- **Long-term use.** No test ran for days. Browsers can clear storage if the computer is very low on disk.
  Back up regularly.

## Ten-minute check for your own PC

1. Open the folder in VS Code, right-click `index.html`, **Open with Live Server** (Chrome or Edge).
2. Settings > "Offline use and installation": wait for **Ready for offline use**.
3. Add one real DHA map PDF (Maps), choose its phase, and crop one block. Reopen it from Create.
4. Add 3 real photos (Images), crop one of them.
5. Create a property (all fields you normally use) and press **Generate**.
6. Check the three designs for text you dislike; open one in the editor and move something.
7. Export PNG, JPG and PDF at your usual size and open the files outside the browser.
8. Brand Settings: add your estate name, phone and logo, generate again.
9. Backup & Restore: create a backup, and keep that file somewhere outside the browser.
10. Stop Live Server, switch off Wi-Fi, reload the page: the studio should still open with your data.

If anything fails, note the screen, what you pressed and the text of any message, and send it.
