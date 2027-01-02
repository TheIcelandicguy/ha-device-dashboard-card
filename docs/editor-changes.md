# Editor changes, before and after

The card gets screenshotted constantly. The **editor** almost never did, so
changes to it shipped on a description — "this is tidier now" — which is an
assertion rather than something you can check. This page is the check: when a
control is added, removed, relabelled or moved, the pair goes here.

Newest first. Each entry names the version it shipped in, the change, and what
to look at — because two screenshots of a dense form do not point at their own
difference.

---

## Unreleased — a panel on a phone fits the sticky block

`npm run check:designer -- --fields-only --panel-shot <name{v}.png>` at
412 × 915, 360 × 800 and 915 × 412 (fake `hass`, invented names), a panel
design open in the designer. The befores are the bundle before the change.

**What to look at:**

- **The panel.** Before: scaled for a guess at the block's height, so its foot
  was cut off and the sticky block scrolled (66 %, 55 % and 29 %). After: scaled
  for the height really left in the block, the whole panel shows and the block
  does not scroll (46 % at 412 × 915).
- **The lines above it.** The size and 100 % line, Shown as, the pages and the
  breadcrumb now share wrapping lines on a phone: on its side, one line.
  At 1280 px nothing moves.
- **On its side** the block is short (40 % of the screen), so the panel is
  small; the 100 % box, or the handle that hides the panels, gives it more room.

| Before | After |
|---|---|
| ![412 × 915 before: the panel cut off at the block's foot](images/editor/unreleased-panel-phone-412x915-before.png) | ![412 × 915 after: the whole panel inside the block](images/editor/unreleased-panel-phone-412x915-after.png) |
| ![360 × 800 before](images/editor/unreleased-panel-phone-360x800-before.png) | ![360 × 800 after](images/editor/unreleased-panel-phone-360x800-after.png) |
| ![915 × 412 before: no room left for the panel](images/editor/unreleased-panel-phone-915x412-before.png) | ![915 × 412 after: the lines on one line, the panel under them](images/editor/unreleased-panel-phone-915x412-after.png) |

## Unreleased — the tile designer: buttons, sliders and a stepper on a free tile

`npm run check:designer -- --free-only --free-shot <name{v}.png>` at 1280 × 800
and on a 412 × 915 phone (fake `hass`, invented names). The first pair is the
same picture before and after: a new free rows tile, *Úti yfirlit*, with the
weather station chosen in Add from a device. The befores are the bundle before
the change. The other afters are the `-controls` pictures, on a fleet with a
colour light, a warm–cool light, a fan of three speeds and a thermostat
(`fakeFleet`'s `extra` 'controls'), which has no before of its own; a before is
repeated beside them.

**What to look at:**

- **A device chosen.** Before: **Readings** and **Switches**. After: the same,
  then **Buttons** (the heater's switch again, as a button), and for a light
  **Sliders** — one per thing it can set, "Loftljós · Brightness", "Loftljós ·
  Colour" — and for a thermostat **Thermostats**. The boxes and Add several…
  are unchanged.
- **A tile of controls and a button's settings.** A dimming button, a
  brightness and a warm–cool slider, a thermostat's stepper, a scene's button,
  the fan's button and, in a Row, its speed slider; the outline names each by
  what it presses ("Loftljós button"). Settings on the button: Reads, Name,
  Icon, Dim on hold, Look and Effect.
- **On a phone.** The new groups two to a line, each part 40 px tall.

| Before | After |
|---|---|
| ![Before: a chosen device's Readings and Switches](images/editor/unreleased-free-controls-device-before.png) | ![After: the same device, with Buttons after Switches](images/editor/unreleased-free-controls-device-after.png) |
| ![Before: a chosen device's Readings and Switches](images/editor/unreleased-free-controls-device-before.png) | ![After: a light's Switches, Buttons and Sliders](images/editor/unreleased-free-controls-light-after.png) |
| ![Before: a chosen device's Readings and Switches](images/editor/unreleased-free-controls-device-before.png) | ![After: a free tile of buttons, sliders and a stepper, a button's settings open](images/editor/unreleased-free-controls-settings-after.png) |
| ![Before: on a phone, the device list](images/editor/unreleased-free-controls-phone-before.png) | ![After: on a phone, a light's Buttons and Sliders two to a line](images/editor/unreleased-free-controls-light-phone-after.png) |

---

## Unreleased — the panel card's own editor, and the designer on one display

There was no editor before: Home Assistant showed the panel card's config as a
YAML box. So these are *after* pictures only, from `check:designer`'s test page
(fake `hass`, invented Icelandic names, the page white as Home Assistant's
dialog): `npm run check:designer -- --panel-editor-only --panel-editor-shot
<name{v}.png>`, the editor alone at 1280 × 800 and on a 412 px phone.

![The design body: Stofa · 464 × 404, Design panel, Fill with Room name, Temperature, the Lights list (Name, Icon, Up, Down, Remove, Add) and Heating, "Not used by this design" with gamalt and Remove, then Language and Height](images/editor/unreleased-panel-editor-design.png)

**What to look at:** the panel's name and screen, **Design panel**, then
**Fill** — a field per blank in the design's order, labelled by the blank's
label; a list's items each with Name, Icon, Up, Down and Remove, and Add under
them —, the fill key no blank uses under **Not used by this design** with one
Remove, then **Language** and **Height** (the line under it says empty fills
the window). Without Home Assistant's entity picker on the page a field is a
text field listing the entities that fit; in Home Assistant it is the picker.

| The earlier room settings | No design | An invalid design |
|---|---|---|
| ![The legacy body: a paragraph saying the display keeps working, and Convert to a design](images/editor/unreleased-panel-editor-legacy.png) | ![No design: "This panel has no design yet.", Design panel and the line under it](images/editor/unreleased-panel-editor-empty.png) | ![An invalid design: its name, its first error in red, Design panel](images/editor/unreleased-panel-editor-invalid.png) |

![The design body on a 412 px phone: every field and button 40 px high, Name and Icon each on a line of their own](images/editor/unreleased-panel-editor-phone.png)

**Not used by this design says what keeps it.** The designer's Apply used to
drop these keys while the editor said only its Remove did; now Apply keeps
them, and a line under the keys says so. Same run, same 1280 × 800 page.

| Before | After |
|---|---|
| ![Before: Not used by this design with gamalt and Remove, nothing more](images/editor/unreleased-panel-editor-strays-before.png) | ![After: the same, with "The display reads none of these. They stay, through Apply in the designer too, until Remove takes them out." between the keys and Remove](images/editor/unreleased-panel-editor-design.png) |

**What to look at:** the one grey line under *gamalt*; nothing else moves but
what is below it. The phone picture above has the line too.

**Design panel's designer.** Before and after from the same runs: before, a
panel opened from *My panels* (`--panel-only --panel-shot`, `''` and
`-phone`); after, the designer opened by Design panel (`-designer`,
`-designer-phone`).

| Before | After |
|---|---|
| ![Before: the panel edit bar with ← Designs, the name, the id, Undo, Redo, Use on a display, Save and Close; Shown as a select](images/editor/unreleased-panel-editor-bar-before.png) | ![After: the bar with the name, Undo, Redo, Save a copy to My panels, Apply and Close; Shown as This display, as text](images/editor/unreleased-panel-editor-bar-after.png) |
| ![Before: the panel on a phone, ← Designs, the name and Save on the first line](images/editor/unreleased-panel-editor-bar-phone-before.png) | ![After: the name and Apply on the first line, Save a copy to My panels, Undo, Redo and Close on the second](images/editor/unreleased-panel-editor-bar-phone-after.png) |

**What to look at:** no **← Designs**, no id and no **Use on a display**:
**Apply** stands where Save does, and **Save a copy to My panels** before it.
**Shown as** names the one use, *This display*, with no select, Rename or
Delete. The rest of the workbench is as it was. Closing with changes not
applied asks (`-prompt`), and a panel card with no design opens New design
with only Panel (`-new`):

| Close with changes not applied | No design: New panel |
|---|---|
| ![Apply your changes? with Apply, Discard and Cancel](images/editor/unreleased-panel-editor-prompt.png) | ![New panel for this display: Name, only Panel under A tile for, the screen and the start, no ← Designs](images/editor/unreleased-panel-editor-new.png) |

---

## Unreleased — a panel's pages in the designer

`check:designer`'s test page (fake `hass`, invented Icelandic names). Before and
after from `npm run check:designer -- --pages-only --panel-shot <name{v}.png>`:
the YAML panel with a page, its More box button selected, at 1280 × 800
(`-pages`) and on a 412 px phone (`-pages-phone`), the bundle before the change
and after it.

| Before | After |
|---|---|
| ![Before: the panel workbench, "This panel has 1 more page. Edit it in YAML for now." under it, the button's settings without Opens or More box](images/editor/unreleased-panel-pages-before.png) | ![After: a page strip (Main, Vifta, + Page) under Shown as, Opens and More box in the button's settings, Preview's own strip of Main and Vifta, and no YAML line](images/editor/unreleased-panel-pages-after.png) |
| ![Before: the panel on a phone](images/editor/unreleased-panel-pages-phone-before.png) | ![After: the panel on a phone, the page strip under Shown as in 40 px buttons](images/editor/unreleased-panel-pages-phone-after.png) |

**What to look at:** the **page strip** under Shown as — Main, each page by its
title, **+ Page** — where "This panel has 1 more page. Edit it in YAML for now."
was. A button's settings gain **Opens** (Nothing, another page, Back on a page)
and, for one that fills its box, **More box**. Preview has its own strip, which
follows the workbench's page. Nothing else moved.

A page shown, nothing selected (`-pages-page`): the page's own settings, Title
and Remove page, above the Panel settings.

![The Vifta page on the workbench: the strip with Vifta pressed, Page · Vifta with Title and Remove page above the Panel settings, Preview on Vifta too](images/editor/unreleased-panel-pages-page.png)

---

## Unreleased — a panel's blanks and uses in the designer

`check:designer`'s test page (fake `hass`, invented Icelandic names). Before and
after from `npm run check:designer -- --panel-only --panel-shot <name{v}.png>`:
a panel at 1280 × 800 with its button selected (`''`) and the same panel on a
412 px phone (`-phone`), the bundle before the change and after it.

| Before | After |
|---|---|
| ![Before: the panel workbench, the button's settings with Reads](images/editor/unreleased-panel-blanks-before.png) | ![After: Shown as above the panel, Repeating block in Parts, Reads then Entity in Settings, and Fill and Blanks under Settings](images/editor/unreleased-panel-blanks-after.png) |
| ![Before: the panel on a phone, four tabs](images/editor/unreleased-panel-blanks-phone-before.png) | ![After: the panel on a phone, Shown as above it and a fifth tab, Blanks](images/editor/unreleased-panel-blanks-phone-after.png) |

**What to look at:** **Shown as** above the panel, the use whose fill it draws,
with Rename and Delete once there is one (here none: No use). Parts ends with
**Repeating block**. A part's **Reads** now says how it reads — This entity…, a
blank, each item, a total, or New blank… — and the entity picker under it is
called **Entity**. Under Settings (on the phone, the new **Blanks** tab after
Settings) come the shown use's **Fill** and the **Blanks**. Nothing else moved.

The new block, on the YAML panel with two uses (`-blanks`, `-fill`), its phone
tab (`-blanks-phone`) and Use on a display's use picker (`-display-uses`):

| Blanks | Fill |
|---|---|
| ![The Blanks block: a row per blank with its label, kind, List, name and Remove, and Add a blank](images/editor/unreleased-panel-blanks-rows.png) | ![The Fill for Eldhús: the room name, and the lights list with each item's entity, name, icon, Up, Down and Remove, and Add](images/editor/unreleased-panel-blanks-fill.png) |
| ![On a phone: the Blanks tab, the Fill in 40 px controls](images/editor/unreleased-panel-blanks-tab-phone.png) | ![Use on a display: Use, a picker of the uses, the YAML for Gangur, "For Gangur. Paste it…"](images/editor/unreleased-panel-blanks-display.png) |

---

## Unreleased — the tile designer: New design makes a panel

`check:designer`'s test page (fake `hass`, invented Icelandic names), New design
at 1280 × 800. Before: Free tile chosen, the name *Stofa yfirlit*. After: from
`npm run check:designer -- --panel-only --panel-shot <name{v}.png>`
(`-new-free`), the same choice: Free tile chosen, the name *Stofa yfirlit*.

| Before | After |
|---|---|
| ![Before: A tile for offers Devices or Free tile; Free tile chosen, Rows or Canvas](images/editor/unreleased-new-design-panel-before.png) | ![After: A tile for offers Devices, Free tile or Panel, each with its line under it; Free tile chosen, Rows or Canvas](images/editor/unreleased-new-design-panel-after.png) |

**What to look at:** *A tile for* has a third choice, **Panel**. Each choice
now stands on its own line with its description under it (Devices' was part of
its label), so each line belongs to its radio. With Free tile chosen, Start
from is as it was. With Panel chosen (`-new`, not shown) the starts are replaced
by **Screen** (the 4" Wall Display, the same under Home Assistant's header, or
Custom, with the size and rows it gives under them) and **Start from** (Room,
with the room to read, or Blank).

---

## Unreleased — the example in Specific entities

`check:designer`'s test page (fake `hass`, the editor in its 460 px column),
with the Design tab and then the Graphs & Sensors tab drawn and every section
opened, cropped to the *Specific entities* field. Taken by a one-off script over
that page, not a committed flag. Inside Home Assistant, once its entity picker
has loaded, the field is that picker and shows no example; this text is what the
plain field shows until then.

There is no before picture, on purpose: the old example was a real computer's
sensor id, and a picture of it would publish the name this change takes out.
Nothing else in the field moved: the same grey text in the same place, with
another id in it.

| Under the sensor chips | Under the graph sensors |
|---|---|
| ![Specific entities under the sensor chips, example sensor.bordtolva_cpu_load](images/editor/unreleased-entity-placeholder-sensors-after.png) | ![Specific entities under the graph sensors, example sensor.bordtolva_cpu_load](images/editor/unreleased-entity-placeholder-graphs-after.png) |

**What to look at:** the grey example in the empty field only. It now names an
invented computer, Borðtölva, with a reading of the same kind as before (a CPU
load with no device class).

---

## Unreleased — the Design row, and Unit on house info

The Design row: `npm run check:designer -- --editor-only --editor-shot
<name{v}.png>`, the editor's Design tab at Global scope on a 404 px wide page
(fake `hass`, invented names), cropped from Tile style to the row after Design.
`-dangling` is a card with `design: farin` and no `designs`; `-hint` a card
with designs. The befores are the same command over the bundle before the
change. Unit: `--free-only --free-shot`'s `-info-settings` at 1280 × 800, the
before from the bundle before the change (its clock is the time each picture
was taken).

| Before | After |
|---|---|
| ![Before: design farin set with no designs, and no Design row at all](images/editor/unreleased-editor-design-row-dangling-before.png) | ![After: the Design row with farin — missing, set here, ↺ and the line that it is skipped](images/editor/unreleased-editor-design-row-dangling-after.png) |
| ![Before: the hint says designs are written in YAML and links the YAML tab](images/editor/unreleased-editor-design-row-hint-before.png) | ![After: the hint names Design tiles, as a link, and the dashboard's code editor](images/editor/unreleased-editor-design-row-hint-after.png) |
| ![Before: Lights on as a List, with a Unit field](images/editor/unreleased-house-info-unit-before.png) | ![After: Lights on as a List, no Unit field](images/editor/unreleased-house-info-settings-after.png) |

**What to look at:**

- **A design set with no designs.** Before: no Design row, so the dangling
  `design: farin` could only be found in YAML. After: the row, *farin —
  missing*, *set here* with ↺, and "There is no design called farin in designs —
  it is skipped."
- **The hint under the picker.** Before: "Designs are written in YAML for now —
  open the YAML tab", a tab that only shows YAML. After: "Make designs with ◇
  Design tiles at the top of this tab, or write them under designs: in the
  dashboard's code editor", the first a link that opens the designer.
- **Unit.** Before: Unit under Names shown on a part set to List, where a unit
  replaced the names. After: no Unit there; it shows on a count shown as a
  number (and on a part that already has one, so it can be cleared).

---

## Unreleased — the tile designer: another card's design, and a design with errors

`npm run check:designer -- --safety-only --safety-shot <name{v}.png>` at
1280 × 800 (fake `hass`, invented names). The befores are the same pictures
from the bundle before the change. The private copy *Mitt kort breytt* last
published *Mitt kort* under `kort`; this dashboard holds another design there,
*Annað kort*.

| Before | After |
|---|---|
| ![bar before](images/editor/unreleased-designer-safety-bar-before.png) | ![bar after](images/editor/unreleased-designer-safety-bar-after.png) |
| ![Update before](images/editor/unreleased-designer-safety-prompt-before.png) | ![Update after](images/editor/unreleased-designer-safety-prompt-after.png) |
| ![errors before](images/editor/unreleased-designer-safety-errors-before.png) | ![errors after](images/editor/unreleased-designer-safety-errors-after.png) |

**What to look at:**

- **The edit bar.** Before: "Published · unpublished changes", as if the
  dashboard's design were yours. After: "This dashboard holds a different design
  under this id", amber, with Update published copy and Unpublish beside it.
- **Update published copy pressed.** Before: nothing asked — the other card's
  design was replaced and the toast said so. After: *Replace "Annað kort" on
  this dashboard?* with **Replace it**, **Publish as a new design** and
  **Cancel**, focus on Cancel; nothing is written until one is chosen.
- **A design with two errors.** Before: "The design has an error… Undo the last
  change to fix it." with nothing to undo, under the tile and in Preview. After:
  "The design has 2 errors, so the card draws its error tile. The first is in
  nope_role_a value: remove it, or fix it in YAML.", and Preview counts them too.

---

## Unreleased — the tile designer: House info on a free tile

`npm run check:designer -- --free-only --free-shot <name{v}.png>` at 1280 × 800
and on a 412 × 915 phone (fake `hass`, invented names): a new free rows tile,
*Hús* (the befores are *Stofa yfirlit* with a Label tapped in, the same
`--free-shot` pictures from the bundle before the change). The settings picture
has no before of its own, since nothing like it existed; the first before is
repeated beside it. Its clock is the time the picture was taken.

**What to look at:**

- **Parts on a free tile.** Before: Show, then Add from a device. After: **House
  info** between them — an *Add with name* box, then **House** (Lights on,
  Switches on, Covers open, Doors / windows open, Locks unlocked, Alerts, Power
  now, People home, Clock, Date) and **System** (Devices offline, Needs
  attention, Low batteries, Lowest battery, Updates waiting, Devices, Home
  Assistant version), each a part. Layout, Show and Add from a device are
  unchanged.
- **A house info tile and its settings.** Five items added with their names;
  Devices offline is amber (one relay is unavailable) and Low batteries teal
  (none), the colours of Highlight when not zero. The selected Lights on part,
  set to List, draws the two lamps' names; Settings has **Shows**, **Room**,
  **As**, **Names shown** and **Highlight when not zero** above Size and the
  look (**Unit** too on a count shown as a number). The numbers are the fake fleet's, on the workbench and in
  Preview alike.
- **On a phone.** The same group, its parts two to a line and 40 px tall, and
  the box 40 px tall.

| Before | After |
|---|---|
| ![Before: a free tile's Parts, Show then Add from a device](images/editor/unreleased-house-info-parts-before.png) | ![After: House info between Show and Add from a device, its House and System parts](images/editor/unreleased-house-info-parts-after.png) |
| ![Before: a free tile's Parts, Show then Add from a device](images/editor/unreleased-house-info-parts-before.png) | ![After: a tile of house info items, Lights on selected as a list, with its settings](images/editor/unreleased-house-info-settings-after.png) |
| ![Before: on a phone, Show then Add from a device](images/editor/unreleased-house-info-phone-before.png) | ![After: on a phone, House info's parts two to a line](images/editor/unreleased-house-info-phone-after.png) |

## Unreleased — the tile designer: Parts on a free tile

`npm run check:designer -- --free-only --free-shot <name{v}.png>` at 1280 × 800
and on a 412 × 915 phone (fake `hass`, invented names): a new free rows tile,
*Stofa yfirlit*, with a Label tapped in. The befores are the bundle before the
change, same store, config and viewport. The last two afters use a fleet with
more devices (`fakeFleet`'s `extra` 'free': a weather station the card does not
show, among others), so they have no before of their own; the first before is
repeated beside them.

**What to look at:**

- **The end of Parts.** Before: the line "Readings and switches from your devices
  come next." After: **Add from a device** — "Find a device" over a search field,
  then every device as a button with its room after its name, scrolling inside
  Parts. Row, Column, Grid, Space, Text and Label above it are unchanged.
- **On a phone.** The same, the search and the device rows 40 px tall and one to
  a line (the layout and show parts keep their two columns).
- **A device chosen.** "← All devices", the device's name, *Add several…*, **Add
  with name** and the new **Include device name**, then **Readings** and
  **Switches** as parts.
- **A finished tile.** Readings and a switch from the weather station and a
  reading from a relay, each captioned as a Text with the device's name, and a
  Label.

| Before | After |
|---|---|
| ![Before: the line saying readings and switches come next](images/editor/unreleased-designer-free-from-device-before.png) | ![After: Add from a device with the search and the device list](images/editor/unreleased-designer-free-from-device-after.png) |
| ![Before: on a phone, the line saying readings and switches come next](images/editor/unreleased-designer-free-from-device-phone-before.png) | ![After: on a phone, the search and 40 px device rows](images/editor/unreleased-designer-free-from-device-phone-after.png) |
| ![Before: no way to add a device's readings to a free tile](images/editor/unreleased-designer-free-from-device-before.png) | ![After: a chosen device with both boxes ticked, its Readings and Switches](images/editor/unreleased-designer-free-from-device-chosen-after.png) |
| ![Before: no way to add a device's readings to a free tile](images/editor/unreleased-designer-free-from-device-before.png) | ![After: a free tile mixing readings and a switch from two devices](images/editor/unreleased-designer-free-from-device-tile-after.png) |

## Unreleased — the tile designer: a free tile is placed on the dashboard

`npm run check:designer -- --free-only --free-shot <name{v}.png>` at 1280 × 800
(fake `hass`, invented names). The account and dashboard as in the entry below,
plus *Rofar*, a published free tile with a reading and a switch, not yet in
Special tiles; the card has one view, which does not turn Special tiles on. The
befores are the bundle before the change, same store, config and viewport; the
before of the bar shows it after **Use on** was pressed, which then only said
why it could not open.

**What to look at:**

- **The edit bar.** Before: *Use on* (unavailable) and a *Publish* that could not
  publish. After: **Show on dashboard**, open, holding one box, *Show in Special
  tiles*, the note that this card's view does not show Special tiles, and Done;
  the bar has *Unpublish*, as any published design does.
- **Preview.** Before: a line saying there is nothing to preview a free tile on.
  After: the tile as Special tiles draws it ("As it shows in Special tiles."), and
  at 150 px ("On a 150 px tile."), with Live controls at the top.
- **The design list.** A free design's row now says where it is used: *In Special
  tiles* or *Not shown*. Device designs' rows are unchanged.

| Before | After |
|---|---|
| ![Before: Use on unavailable on a free tile, and Publish that only said why not](images/editor/unreleased-designer-free-place-before.png) | ![After: Show on dashboard open on a published free tile, with Show in Special tiles and the views note](images/editor/unreleased-designer-free-place-after.png) |
| ![Before: Preview says there is nothing to preview a free tile on](images/editor/unreleased-designer-free-preview-before.png) | ![After: Preview draws the free tile as Special tiles shows it, and on a 150 px tile](images/editor/unreleased-designer-free-preview-after.png) |
| ![Before: free rows carry the chip Free tile only](images/editor/unreleased-designer-free-where-before.png) | ![After: free rows also say In Special tiles or Not shown](images/editor/unreleased-designer-free-where-after.png) |

## Unreleased — the tile designer: a free tile can be started

`npm run check:designer -- --free-only --free-shot <name{v}.png>` at 1280 × 800
(fake `hass`, invented names). The account holds *Veggspjald* (a free canvas,
private) and *Yfirlit*'s copy (free, published); the dashboard holds *Yfirlit* and
the relay design *Kort*. The befores are the bundle before the change, same
store, config and viewport.

**What to look at:**

- **New design.** A first question, *A tile for*: Devices (as before) or **Free
  tile**, with its line "A tile of its own, tied to no device. It shows in Special
  tiles." Free tile hides *What is it for?* and offers Rows or Canvas to start
  from; Create needs only a name. With Devices chosen the form is the one before,
  one question lower.
- **The design list.** A free design's row carries the chip **Free tile** where
  a device design names its kinds; before, all three free rows read *Any kind*.
  *Kort* still reads *Relay*.

| Before | After |
|---|---|
| ![Before: New design asks for kinds and Simple, Blank or Canvas](images/editor/unreleased-designer-free-new-before.png) | ![After: New design asks first whether it is for devices or a free tile; Free tile chosen, Rows or Canvas](images/editor/unreleased-designer-free-new-after.png) |
| ![Before: the free designs read Any kind in both lists](images/editor/unreleased-designer-free-list-before.png) | ![After: the free designs carry the chip Free tile in both lists](images/editor/unreleased-designer-free-list-after.png) |

## Unreleased — free tiles in the Design picker and Conflicts

The editor on a fake `hass` (the recipe under *How to capture a pair*, headless,
nothing from a live instance), Design tab at Global, the Tile family open, 560 px
wide. The config has a device design *Kort*, a free design *Yfirlit*
(`free: true`) picked as the card's `design`, and
`special_tiles: [yfirlit, kort, vantar]`. The befores are the bundle before the
change, same config and viewport.

**What to look at:**

- **The Design row.** Before: *Yfirlit (yfirlit)* with the validator's "unknown
  key free" under it. After: *Yfirlit (yfirlit) — a free tile*, and the line "yfirlit
  is a free tile: it is drawn only in Special tiles, so device tiles skip it." The
  option list (not pictured) no longer offers a free design: before it was *No
  design, Kort, Yfirlit*; after *No design, Kort*, plus the free design picked here
  shown once, marked, so it can be undone. A card without free designs sees no
  change.
- **Conflicts.** Before: the design's error and "The card does not read:
  special_tiles". After: three lines — `kort` in `special_tiles` is not a free
  tile, `vantar` is not found, and the card picks `yfirlit`, which device tiles
  skip.

| Before | After |
|---|---|
| ![Before: the Design row shows Yfirlit with an unknown-key error under it](images/editor/unreleased-special-tiles-design-row-before.png) | ![After: Yfirlit marked as a free tile, with a line saying device tiles skip it](images/editor/unreleased-special-tiles-design-row-after.png) |
| ![Before: Conflicts lists the design's error and an unknown special_tiles key](images/editor/unreleased-special-tiles-conflicts-before.png) | ![After: Conflicts lists a non-free and a missing special tile, and a card pick of a free design](images/editor/unreleased-special-tiles-conflicts-after.png) |

## Unreleased — Views tab: Show Special tiles section

From `npm run check:designer -- --views-only --views-shot <png>`: the view card
*Allt* of a card with one special tile, expanded, at 1280 px wide. The new
switch sits under Show Favourites section. It is drawn only when the card has
special tiles, or the view already sets `show_special`.

| Before | After |
|---|---|
| ![Before: the view card has Show Favourites section and Group by room](images/editor/unreleased-view-show-special-before.png) | ![After: Show Special tiles section between Show Favourites section and Group by room](images/editor/unreleased-view-show-special-after.png) |

## Unreleased — the tile designer: one sensor with its name

From `npm run check:designer` (`--sensor-rows-shot <name{v}.png>`): a new
sensor design *Tölvuyfirlit* on the invented PC *Borðtölva*, Parts scrolled to
"This device's sensors", at 1280 × 800 (`''`) and at 412 × 915 (a phone, touch,
the Parts tab; `-phone`); and a new design *Tölva með nafni* with **Add with
name** ticked and CPU load tapped (`-named`). The befores are the bundle before
the change, same viewport and same steps.

**What to look at:**

- **The line under the hint.** After: an **Add with name** checkbox, unticked
  in these pictures; it has since been made to start ticked, unless the browser
  remembers it off.
  In Parts' 168 px column it sits under **Add several…**, which keeps its full
  width and its place; the list starts one line lower. On the phone it shares
  the button's line, at the right, 40 px high.
- **The added sensor** (`-named`, no before: the box is new). The tile shows
  CPU load's name and its reading on one line; the outline has a Row holding
  *CPU load* and *CPU load value*, the Row selected; under the tile "CPU load
  added to the tile" beside the line that the design fits Borðtölva only.

| Before | After |
|---|---|
| ![Before at 1280 × 800: This device's sensors starts with Add several…, then the list](images/editor/unreleased-designer-sensor-name-before.png) | ![After: Add with name under Add several…, unticked, then the list](images/editor/unreleased-designer-sensor-name-after.png) |
| ![Before on a phone: Add several… full width above the sensors](images/editor/unreleased-designer-sensor-name-phone-before.png) | ![After on a phone: Add several… with Add with name beside it on one line](images/editor/unreleased-designer-sensor-name-phone-after.png) |
| | ![Add with name ticked and CPU load tapped: a Row of its name and reading on the tile, selected, "CPU load added to the tile"](images/editor/unreleased-designer-sensor-name-added.png) |

## Unreleased — the tile designer: several sensors on a canvas are separate parts

From `npm run check:designer` (`--sensor-rows-shot <name{v}.png>`): a new
sensor design *Tölvurúður* from New design's Canvas start on the invented PC
*Borðtölva*, **Add several…** with CPU load, Disk use and Memory use ticked,
the workbench after Add at 1280 × 800 (`-canvas`) and at 412 × 915 (a phone,
touch, the Outline tab; `-canvas-phone`). The befores are the bundle before the
change, same viewport and same steps.

**What to look at:**

- **The tile.** Before: one Column box, 12 cells wide and 6 high, with the
  three rows drawn at their own size at its top and empty cells under them —
  the box that cut its last rows on a narrow tile. After: three rows directly
  under the name, each a Label (8 cells) and its reading (4 cells), no box and
  no empty band.
- **The outline and the selection.** Before: Column › Row › caption and value,
  the Column selected with its settings (Direction, Gap…). After: six parts in
  reading order (CPU load, CPU load value, …), the first caption selected, its
  settings (Shows, Text, Column, Row, Width 8, Height 1); the breadcrumb reads
  *Tile › CPU load*.
- **Preview's 150 px tile** (desktop, bottom right): before, the rows at their
  own size; after, the rows shrink with the cells, text at its 10 px floor.

| Before | After |
|---|---|
| ![Before at 1280 × 800: a Column box 12 × 6 holding three rows, the Column selected](images/editor/unreleased-designer-canvas-sensors-before.png) | ![After: three rows of a caption and a reading as separate parts, the first caption selected](images/editor/unreleased-designer-canvas-sensors-after.png) |
| ![Before on a phone: the box on the tile, the outline's Column and Rows](images/editor/unreleased-designer-canvas-sensors-phone-before.png) | ![After on a phone: the three rows on the tile, the outline's six parts](images/editor/unreleased-designer-canvas-sensors-phone-after.png) |

## Unreleased — the tile designer: a tied design draws on its device only

From `npm run check:designer` (`--useon-shot <name{v}.png>`): the dashboard
design *Tölvan*, which reads a sensor of the invented PC *Borðtölva*, opened
from the list with **Use on** open, at 1280 × 800. The before is the bundle
before the change; the after is the same design after Save and Update published
copy (`-own`), which write `own_only: true`.

**What to look at:**

- **Use on**, under the tied sentence ("This design reads Borðtölva's own
  sensors, so it fits that device only."): a new line, "Other devices skip this
  design." Every rung is still listed and nothing is disabled; the list moves
  down by that one line.

| Before | After |
|---|---|
| ![Before at 1280 × 800: Use on with the tied sentence above Card](images/editor/unreleased-designer-own-only-useon-before.png) | ![After: the same, with "Other devices skip this design." under it](images/editor/unreleased-designer-own-only-useon-after.png) |

The Tile settings, from `--own-shot <name{v}.png>`: the same design opened
untouched, nothing selected, at 1280 × 800 (`{v}` empty). The before is the
bundle before the change. A third picture (`-off`) is the box unticked by Space.

**What to look at:**

- **Settings › Tile**, first: a checkbox "Only on Borðtölva" (for a design with
  no one owner on this card, "Only on the device whose sensors it reads"),
  ticked, with "Other devices skip this design." under it. Shown only for a
  design that reads a fixed entity. Background and the fields below move down
  by those two lines.
- Unticked (`-off`): the line reads "Every tile this design is on shows these
  readings.", the line under the workbench tile and Preview's caption read
  "This design shows Borðtölva's readings on every tile it is on.", and Preview
  no longer shows Borðtölva alone: its pins work and it picks devices as for any
  design.

| Before | After | Unticked |
|---|---|---|
| ![Before at 1280 × 800: Tile settings starting with Background](images/editor/unreleased-designer-own-only-tile-before.png) | ![After: "Only on Borðtölva" ticked above Background, "Other devices skip this design." under it](images/editor/unreleased-designer-own-only-tile-after.png) | ![The box unticked: "Every tile this design is on shows these readings.", Preview on another device](images/editor/unreleased-designer-own-only-tile-off.png) |

## Unreleased — the tile designer: several sensors at once, as rows

From `npm run check:designer` (`--sensor-rows-shot <name{v}.png>`): a new
sensor design *Tölvuyfirlit* (the Simple start: the name) on the invented PC
*Borðtölva*, Parts scrolled to *This device's sensors*, at 1280 × 800 (`{v}`
empty) and at 412 × 915 (a phone, touch; `-phone`, the Parts tab). The befores
were captured before the change. The dialog is new, so its pictures have no
before: at 1280 × 800 with CPU load, Disk use and Memory use ticked
(`-dialog`), the same on the phone (`-dialog-phone`), and the workbench after
Add (`-added`).

**What to look at:**

- **Parts.** Under the section's line, before the list, a full-width button
  **Add several…** (40 px tall on the phone). It shows only when the section
  lists two or more sensors. Nothing else in Parts moved down but the list.
- **The dialog** sits over the designer, the page behind dimmed: *Add several
  sensors*, a line saying each ticked sensor becomes a row, **Select all**,
  **Clear** and the count at the right ("3 selected"), the section's sensors in
  its order and with its names (the long object id wraps), and **Cancel** /
  **Add**. The list scrolls inside the dialog. With nothing ticked, Add is
  drawn faded and says why when pressed. On the phone it is the screen's width,
  each row 40 px, Cancel and Add stacked full width.
- **After Add.** One Column under the name, holding a Row per sensor: the
  sensor's name as a Label (the pill, grown to the row's width) and its reading.
  The Column is selected (outline, breadcrumb *Tile › Column*, its settings),
  under the tile "3 sensors added to the tile" and the line that the design fits
  Borðtölva only; Preview shows it on Borðtölva alone, as for one sensor.

| Before | After |
|---|---|
| ![Before at 1280 × 800: This device's sensors starts with its list](images/editor/unreleased-designer-sensor-rows-before.png) | ![After: Add several… above the list](images/editor/unreleased-designer-sensor-rows-after.png) |
| ![Before on a phone: the sensors in two columns](images/editor/unreleased-designer-sensor-rows-phone-before.png) | ![After on a phone: Add several… full width above them](images/editor/unreleased-designer-sensor-rows-phone-after.png) |
| | ![The dialog at 1280 × 800: three sensors ticked, 3 selected, Cancel and Add](images/editor/unreleased-designer-sensor-rows-dialog.png) |
| | ![The dialog on a phone: full width, 40 px rows, Cancel and Add stacked](images/editor/unreleased-designer-sensor-rows-dialog-phone.png) |
| | ![After Add: a Column of three rows, a label and a reading each, selected, with "3 sensors added to the tile"](images/editor/unreleased-designer-sensor-rows-added.png) |

---

## Unreleased — the tile designer: twin sensors named short

One pair from `npm run check:designer` (`--twins-shot`), 1280 × 800: a new
sensor design on the invented laptop *Fartölva*, whose seven network adapters
all have the name *vEthernet (Default Switch)* and ids ending in an invented
32-character hash; two of them added, the first selected, Parts scrolled to
*This device's sensors*.

**What to look at:**

- **Parts** (left). Before, each adapter carried its whole object id in
  brackets, seven lines of hex per button. After, two lines each: the name and
  the last six characters of the hash, "(…d2f4a8)". The whole id is in the
  button's tooltip.
- **Breadcrumb** (above the tile). Before, a line of hex running past the tile
  into the outline. After, "Tile › vEthernet (Default Switch) (…d2f4a8) value".
- **Outline** (middle). Before, both rows read "vEthernet (Default Switch)
  (fartolva_net" — cut before the part that differs. After, the name is cut and
  "(…d2f4a8) value" / "(…e1d2c9) value" stay in view.
- **Settings heading.** Before, three lines and running out of its panel.
  After, two lines inside it.

| Before | After |
|---|---|
| ![Before at 1280 × 800: each adapter's Parts button seven lines of hex, the breadcrumb running past the tile, both outline rows cut before the hash](images/editor/unreleased-designer-sensor-twins-before.png) | ![After: two-line Parts buttons ending in the hash's last six, the breadcrumb on one line, the outline rows ending in (…d2f4a8) value and (…e1d2c9) value](images/editor/unreleased-designer-sensor-twins-after.png) |

---

## Unreleased — the tile designer: a device's own sensors as parts

Three pairs from `npm run check:designer` (`--sensors-shot`), same viewports: a
design *Tölvan* opened from the dashboard, holding the name and one value that
reads `sensor.bordtolva_cpu_load` by id (written in YAML before, since the
designer could not add one), on the invented PC *Borðtölva* in *Skrifstofa*:
at 1280 × 800 with that value selected, and at 412 × 915 (a phone, touch) on
the Parts tab, scrolled to its end, and on the Settings tab.

**What to look at:**

- **Parts** (left column; the phone's second picture). After, below Control, a
  section *This device's sensors* lists the PC's readings that no part above
  covers — CPU load, Disk free, Disk use… then the diagnostic Swap use and
  Uptime. The CPU temperature is not there (Temperature value reads it), nor
  the GPU load, which has no reading. A reading with no name shows its object
  id, one long word, wrapped inside the button rather than widening Parts; the
  two named *Hiti* carry their object ids (since shortened to what differs, see
  the entry above). Before, the PC had nothing past the
  role parts.
- **Settings** (middle column; the phone's third picture). Before: *Value* and
  "Reads a fixed entity, sensor.bordtolva_cpu_load. Edit it in YAML." After:
  the heading *CPU load value* and a **Reads** picker over the same list. The
  outline and the breadcrumb say *CPU load value* too.
- **Under the tile.** After: "This design reads Borðtölva's own sensors, so it
  fits that device only."
- **Preview** (right). Before, the PC's CPU load was drawn on *Baðherbergi
  H&T* — another device's tile showing this one's reading, unsaid. After, the
  preview draws the design on Borðtölva alone and says why, and *Pin a device*
  says pins do not apply while it does.

| Before | After |
|---|---|
| ![Before at 1280 × 800: Parts ends at Control, the value's settings say Edit it in YAML, the preview shows the H&T](images/editor/unreleased-designer-sensors-desktop-before.png) | ![After: This device's sensors under Control, Reads in the settings, the line under the tile, the preview on Borðtölva](images/editor/unreleased-designer-sensors-desktop-after.png) |
| ![Before on a phone: Parts ends at Control](images/editor/unreleased-designer-sensors-phone-before.png) | ![After on a phone: the PC's sensors in two columns below Control, the long object id wrapped](images/editor/unreleased-designer-sensors-phone-after.png) |
| ![Before on a phone: the value's settings say Edit it in YAML](images/editor/unreleased-designer-sensors-phone-settings-before.png) | ![After on a phone: CPU load value, with Reads](images/editor/unreleased-designer-sensors-phone-settings-after.png) |

---

## Unreleased — the tile designer keeps clear of a phone's status bar and home indicator

One pair from `npm run check:designer` (`--safe-shot`), same viewport: a new
relay design *Skjöldur* at 412 × 915 (a phone, touch) with the safe-area insets
of an iPhone in the Home Assistant app emulated — 59 px at the top, 34 px at the
bottom. The red bands are drawn over the picture by the check to show where the
status bar and the home indicator fall; they are not part of the designer.

**What to look at:**

- **The top bar.** Before, back, the name and Save sat under the status bar
  (top red band), where they cannot be read or pressed. After, the bar starts
  below it, and the strip above it is drawn in the bar's colour. The design
  list and New design do the same, and on its side the notch is left free.
- **The bottom** (not in the picture, which shows the top of the scroll). The
  open panels' end, and the tab strip with the panels hidden, now stay 8 px
  above the home indicator: 42 px at the bottom where there were 90. A phone
  that reports no inset keeps the 72 px it had.

| Before | After |
|---|---|
| ![The phone before: the top bar under the red status-bar band](images/editor/unreleased-designer-safe-area-before.png) | ![After: the top bar below the band, the strip above it in the bar's colour](images/editor/unreleased-designer-safe-area-after.png) |

---

## Unreleased — the tile designer: sizing parts on a canvas

Three pairs from `npm run check:designer` (`--resize-shot`), same viewport in
each pair: the canvas design *Ljós á striga* for a dimmer (name, a switch beside
it, a brightness slider on row 3 and the brightness value under it), opened from
"On this dashboard" with its switch selected, at 1280 × 800 and at 412 × 915 (a
phone, touch; `-phone`, the Outline tab), and the phone's Preview tab
(`-preview`). The befores were captured before the change, on the bundle that
could place and move canvas parts but not size them. The afters have the
"private copy" toast dismissed, so it does not cover the tile or Preview's note.

**What to look at:**

- **The selected switch** has a teal handle on each corner. Dragging one sizes
  the part in whole cells, the opposite corner staying put; on the phone the
  handles take a 28 px touch. A handle reaches into the part by at most a
  quarter of its size, so the middle of a part always moves it.
- **Under the workbench tile** nothing new: the advice is Preview's.
- **Settings** (desktop) has **Width** and **Height**, in cells, under Column and
  Row, each with its range.
- **Preview** has one more tile under the others, 150 px wide and captioned
  "Herbergi dimmer on a narrow tile (150 px), as a wall panel shows it." It is
  drawn only for a canvas design. Under it, a plain note: "On a tile this narrow,
  Switch is 16 px high: hard to press. On a tile this narrow, Brightness slider is
  20 px high: hard to press." The starter's switch is three cells by two, and a
  switch keeps its shape, so on a wall panel's tile it is drawn 16 px high. It is
  advice; nothing is refused.
- Not in the shots: arrow keys move the selected part a cell and Shift+arrows
  size it, from the tile or its outline row, and each change is said under the
  tile ("Brightness value is now 6 wide, 2 high").

| Before | After |
|---|---|
| ![The switch selected at 1280 px, before: an outline, no handles, Column and Row only](images/editor/unreleased-designer-canvas-resize-before.png) | ![After: four corner handles, Width and Height, a 150 px tile in Preview with its note under it](images/editor/unreleased-designer-canvas-resize-after.png) |
| ![The phone, before](images/editor/unreleased-designer-canvas-resize-phone-before.png) | ![The phone, after: 28 px handles on the selected switch](images/editor/unreleased-designer-canvas-resize-phone-after.png) |
| ![The phone's Preview, before](images/editor/unreleased-designer-canvas-resize-preview-before.png) | ![The phone's Preview, after: the 150 px tile under the others, and its note](images/editor/unreleased-designer-canvas-resize-preview-after.png) |

---

## Unreleased — the tile designer: a canvas you place parts on

Three pairs from `npm run check:designer` (`--canvas-shot`), same viewport in
each pair: New design at 1280 × 800 with the name *Eldhús ljós* and Dimmer
ticked (`-new`); and a canvas design for a dimmer, *Ljós á striga* (name, a
switch beside it, a brightness slider on row 3 and the brightness value under
it), opened from "On this dashboard" at 1280 × 800 and at 412 × 915 (a phone,
touch; `-phone`). The befores were captured before the change, on the bundle
that could already draw a canvas design but not edit one.

**What to look at:**

- **New design** has a third start, **Canvas — a grid of cells; drag parts to
  any place on it**, under Simple and Blank, chosen in the after.
- **The tile.** Over a canvas design the workbench draws the cells as faint
  dots: 12 columns and as many rows as the canvas has (at least four), plus
  room under the last row so a part can be dropped on a new one. While a part is
  dragged, an amber box of its size marks the cells it would take, red where it
  is refused (another part is there, or it is below the last row), with the
  reason under the tile.
- **Show layout** is gone beside the device picker for a canvas design: the
  cells are the layout. It is still there for a Row / Column design.
- **The outline** lists the parts in reading order (by row, then column) —
  before, it showed only *Tile*.
- **Parts** has no Space on a canvas: an empty cell is the space.
- Not in the shots: a selected part's four move buttons (left, right, up, down
  one cell), and its **Column** and **Row** fields in Settings in place of Size
  and Grow. Sizing came after; see the entry above.

| Before | After |
|---|---|
| ![New design, before: Simple and Blank](images/editor/unreleased-designer-canvas-new-before.png) | ![New design, after: Canvas chosen beside Simple and Blank](images/editor/unreleased-designer-canvas-new-after.png) |
| ![A canvas design at 1280 px, before: no cells, the outline only Tile](images/editor/unreleased-designer-canvas-before.png) | ![The same design after: cell dots over the tile, the outline in reading order](images/editor/unreleased-designer-canvas-after.png) |
| ![The phone, before](images/editor/unreleased-designer-canvas-phone-before.png) | ![The phone, after: cell dots over the tile, no Space in Parts](images/editor/unreleased-designer-canvas-phone-after.png) |

---

## Unreleased — the tile designer on a phone: a handle that hides the panels

From `npm run check:designer`, all three at 412 × 915 (a phone, touch), with
the layout view on, on the same Simple relay design given a Row, Power value and
Energy value, on Parts: before (`--sheet-shot`'s `{v}` empty, run on the bundle
before the change), after with the panels open (the same file after) and after
collapsed (`-collapsed`). The before was captured before the change.

**What to look at:**

- **The handle.** A 20 px band over **Parts · Outline · Settings · Preview**
  with a short grey line in the middle. Everything above it — the top bar, the
  device picker, the tile and the line under it — has not moved; the tabs and
  Parts start 20 px lower.
- **Collapsed.** A tap on it, or a drag down, hides the panels: the tab strip
  with its handle sits near the bottom of the screen — above the same 72 px kept
  clear for a phone's navigation bar as when the panels are open — and the tile
  block above has the rest of the height (here mostly empty, since the tile is
  short). A tile taller than that room makes the block scroll, by a finger on
  the picker or the lines around the tile, not on the tile itself, which takes
  presses for selecting parts. A tap on the handle, a drag up or a tab brings
  the panels back.
- Not in the shots: the handle's focus ring (a teal outline inside its band,
  from the keyboard), and that Live controls turns off while the panels are
  hidden.

| Before | After |
|---|---|
| ![The phone on Parts, before: the tile block, then the tab strip](images/editor/unreleased-designer-phone-sheet-before.png) | ![The phone on Parts with a handle line over the tabs](images/editor/unreleased-designer-phone-sheet-after.png) |
| | ![The phone with the panels collapsed: the tile above, the handle and tabs at the bottom](images/editor/unreleased-designer-phone-sheet-collapsed.png) |

---

## Unreleased — the tile designer: Show layout

Two pairs from `npm run check:designer`, same viewport and the same design in
each pair: a new relay design with Power value added to its line at
1280 × 800 (before: `--shot`; after: `--layout-shot`, `{v}` empty), and on a
phone (412 × 915) a Simple design given a Row, Power value and Energy value
(before: `--phone-shot`; after: `--layout-shot`'s `-phone` file). The befores
were captured before the change.

**What to look at:**

- **The switch.** *Show layout*, a checkbox after the device picker, on. The
  picker itself and the tile have not moved.
- **The outlines.** A dashed outline round the tile's own column (*Column*) and
  each Row, each with its name in a small box on its top edge — on the left for
  the tile's column, on the right for a container inside it, so nested names do
  not sit on each other. A deeper container gets another shade.
- **The slots.** A dashed **+** at the end of each Row and a full-width one at
  the bottom of the tile (*Add a new line*). The parts are drawn a little apart
  to make room: the tile is taller than before, and the line under it says so
  ("Layout view adds space between parts. Preview shows the real tile.").
  The preview is unchanged — compare its tiles with the workbench's.
- **What sits under a slot.** The card draws a small "+" label where each slot
  goes, which is what makes it take up room. The slot button is opaque and
  covers it, so only the button's own **+** shows.
- **On the phone** each slot is 24 px, as on a computer, and grows into the
  room after the last part rather than over it, so the first line's **+** sits
  just past the switch, still on the tile. The parts are spaced by 4 px there
  instead of 6. (Slots were 40 px at first; on a nested design they covered
  the values beside them and each other.)
- Not in the shots: a pressed **+** turns teal and solid, and Parts then adds
  there; the Per channel part goes grey while a slot inside a Per channel block
  is chosen. During a drag the outlines show even with the checkbox off, and a
  container that cannot take the part is darkened.

| Before | After |
|---|---|
| ![The workbench at 1280, before](images/editor/unreleased-designer-layout-view-before.png) | ![The workbench with Show layout on: outlines, labels and + slots](images/editor/unreleased-designer-layout-view-after.png) |
| ![The phone's tile, before](images/editor/unreleased-designer-layout-view-phone-before.png) | ![The phone's tile with Show layout on: 24 px slots](images/editor/unreleased-designer-layout-view-phone-after.png) |

---

## Unreleased — the tile designer: Remove without a keyboard, a list that fits a phone, a caption that names its tile

Four pairs from `npm run check:designer`: the design list on a phone
(`--list-shot`, 412 × 915, two published designs and a private copy of one),
the phone's Outline tab with a part selected (`--phone-shot`, its `-outline`
file), a value's settings at 1280 × 800 (`--look-shot`) and the preview of a
tile two columns wide (`--tile-shot`, its `-wide` file).

**What to look at:**

- **The list on a phone.** Each list has a line under its heading saying what
  it holds (*Private to you. A dashboard does not use these until you
  publish.* / *Saved in this card's settings. These can be used on tiles.*).
  A row wraps: the name, its chip and the kinds first, then Open and Delete or
  Unpublish on their own line at the right, so a long name no longer pushes the
  buttons off the screen. The chip is the short word (*Unpublished changes*,
  *Published*); the sentence about when it is stored stays in the edit bar. The
  design id is not shown below 700 px.
- **The outline's selected row on a phone.** A fifth button, **Remove**, after
  the four arrows. The rows and the breadcrumb buttons are 40 px tall at this
  width (only here). A greyed arrow can still be reached with Tab and says why
  when pressed. In the top bar's second line **Publish** comes first, and the
  line fades at the edge where it is cut, so it reads as one that scrolls.
- **A part's settings at 1280.** They end with **Remove part**. In the outline
  the Remove button goes under the four arrows, since the side column has no
  room for five in a line. The range hints under number fields, the parts
  list's group headings and Use on's headings are the brighter secondary grey
  (at least 4.5:1 on their panel).
- **The wide tile's caption** names the tile that shows the width — *Eldhús
  relay shows the width…* — where it used to say *The first tile*, which was
  untrue whenever the card drew that device second, as it does here.
- Not in the shots: on a new, unpublished design **Use on** is greyed out but
  still a button. Pressing it opens its panel in the usual place with *Publish
  first to choose where it is used.* and a **Publish** button. The top bar
  itself measures as before.

| Before | After |
|---|---|
| ![The design list on a phone, before](images/editor/unreleased-designer-phone-list-before.png) | ![The design list on a phone: rows wrap, buttons on their own line](images/editor/unreleased-designer-phone-list-after.png) |
| ![The phone's outline with a part selected, before](images/editor/unreleased-designer-phone-outline-before.png) | ![The phone's outline: Remove after the arrows, 40 px rows, Publish first](images/editor/unreleased-designer-phone-outline-after.png) |
| ![A value's settings at 1280, before](images/editor/unreleased-designer-part-settings-before.png) | ![A value's settings ending with Remove part](images/editor/unreleased-designer-part-settings-after.png) |
| ![The wide tile's caption, before: "The first tile"](images/editor/unreleased-designer-wide-caption-before.png) | ![The wide tile's caption names Eldhús relay](images/editor/unreleased-designer-wide-caption-after.png) |

---

## Unreleased — the tile designer's Tile settings, a switch's Shape, a slider's Thickness

The tile designer on a relay design, first with nothing selected, then with
its switch selected, then at Width 2 (`npm run check:designer -- --tile-shot <name{v}.png>`;
1280 × 800, and 412 × 915 with touch on the Settings tab).

**What to look at:**

- **Nothing selected** used to say *Select a part on the tile or in the outline
  to change it.* It now shows the **Tile** settings: **Background** and
  **Accent** (the same swatches as a part's Colour), **Corner radius**,
  **Padding**, **Minimum height** and **Width in columns**, then the line *Tile
  size, columns and gap are set in the editor's Design tab.* A width wider than
  the room's columns adds *This room has 3 columns, so the tile is 3 wide here.*
  under the field (not in the shots).
- **The breadcrumb's first step, *Tile*,** now clears the selection and so shows
  these settings, and with nothing selected the breadcrumb reads *Tile* (marked
  current; before, *Nothing selected*); the outline's *Tile* row still selects
  the tile's own column (Direction, Gap, Align…), which no longer has a
  Background of its own unless one was written in YAML.
- **A switch's settings** gain **Shape**, under *Reads*: Switch, Round button,
  Pill (no Pill on an input button). A slider's gain **Thickness** after Min and Max (Default, Thin, Medium,
  Thick) — not in the shots, which select a switch.
- **Width in columns 2 or more** (the last pair, `-wide`: the tile's own
  settings filled in and Width 2, against the same *nothing selected* before)
  changes three things. Under the workbench tile, which stays one column wide,
  is the line *On the dashboard this tile is 2 columns wide. See Preview.*, in
  the plain note colour, not amber. The
  preview switches to two columns and **one tile spans both**, showing the
  width; the others draw the same design one column wide. Above them a plain
  caption names it: *Eldhús relay shows the width. The others are one column
  wide for comparison.* At Width 1 or empty, none of this shows.
- Otherwise the tile, the parts list and the preview did not move. With nothing
  selected the settings column is taller, which is the one pinned rectangle
  that changed (and, at 900 and 720 px, what sits below it).

| Before | After |
|---|---|
| ![Nothing selected, before: one line of help](images/editor/unreleased-designer-tile-before.png) | ![Nothing selected: the Tile settings](images/editor/unreleased-designer-tile-after.png) |
| ![A switch's settings, before](images/editor/unreleased-designer-tile-toggle-before.png) | ![A switch's settings with Shape](images/editor/unreleased-designer-tile-toggle-after.png) |
| ![Nothing selected on a phone, before](images/editor/unreleased-designer-tile-phone-before.png) | ![The Tile settings on a phone](images/editor/unreleased-designer-tile-phone-after.png) |
| ![A switch's settings on a phone, before](images/editor/unreleased-designer-tile-phone-toggle-before.png) | ![A switch's settings on a phone with Shape](images/editor/unreleased-designer-tile-phone-toggle-after.png) |
| ![Nothing selected, before: one line of help](images/editor/unreleased-designer-tile-before.png) | ![Width 2: the note under the tile, the wide first preview tile and its caption](images/editor/unreleased-designer-tile-wide-after.png) |

---

## Unreleased — the tile designer's settings get Colour, Weight and Show icon

The tile designer, a value selected (`npm run check:designer -- --look-shot
<png>`; 1280 × 800, and 412 × 915 with touch on the Settings tab).

**What to look at:**

- **Show icon**, a checkbox under *Unit*: only on a value that reads something.
  Ticked, the reading's icon is drawn before the number.
- **Colour**, above *Weight*: eight swatches — *Theme default* (struck
  through, pressed here because the value has no colour), the six theme
  colours drawn in the colours this tile is drawn with (Accent, Text, Muted,
  Surface, Warning, OK), and *Custom* (the rainbow). The current choice is named
  at the right of the heading. Custom opens the browser's colour picker and a
  hex field under the swatches (not in the shots); a colour the field refuses
  shows *Use a theme colour or a hex colour such as #38d9c0.* under it.
- **Weight** (Default, Normal, Medium, Bold) on a text, a value and a Label.
- **Background** has the same swatches; it shows on a row, column, grid, Per
  channel block or Label instead of (or, on a Label, as well as) Colour — not in
  the shots, where a value is selected.
- On the phone the swatches are 40 px touch targets in one row that wraps.
- Nothing else moved: the desktop layout's pinned rectangles are unchanged.

| Before | After |
|---|---|
| ![A value's settings before](images/editor/unreleased-designer-look-before.png) | ![A value's settings with Show icon, Colour swatches and Weight](images/editor/unreleased-designer-look-after.png) |
| ![A value's settings on a phone, before](images/editor/unreleased-designer-look-phone-before.png) | ![A value's settings on a phone with the swatches](images/editor/unreleased-designer-look-phone-after.png) |

---

## Unreleased — a "Design tiles" button on the Design tab

Design → any scope. The tile designer is a separate file loaded on demand, and
this is the way in.

**What to look at:**

- The new **◇ Design tiles** button above *Scope — what am I editing?*. It is
  at the top of the tab at every scope, not inside a section, so it is never
  folded away.
- Pressing it opens the tile designer full screen over the edit dialog: the
  *My designs* and *On this dashboard* lists, and from there the workbench and
  preview of a design. Close or Escape asks first when a design has unsaved
  changes. (The *after* shot predates the designer's contents and shows only
  the button.)
- Not in the shots: if the designer file is missing or from another release,
  a red line under the button says *The designer could not be loaded (…).
  Reinstall or update the card, then hard-refresh.* and nothing else changes.

| Before | After |
|---|---|
| ![Design tab before](images/editor/unreleased-design-tiles-button-before.png) | ![Design tab with the Design tiles button](images/editor/unreleased-design-tiles-button-after.png) |

**The designer on a phone** (412 × 915, touch; `npm run check:designer --
--phone-shot <png> --dpr 2`). Below 700 px of the designer's own width:

- The top bar is two lines, not three: *← Designs*, the name and **Save** on
  the first; the id, Undo, Redo, *unsaved*, Use on, Private, Publish and Close
  on a second that scrolls sideways (cut off at the right edge in the shot).
- The device picker, the breadcrumb and the tile come first and stay at the top
  while the rest scrolls (at most 40% of the screen tall), with the line for a
  refused drop under the tile.
- Under the tile, a tab strip — **Parts · Outline · Settings · Preview** — shows
  one at a time; Parts is two columns of buttons instead of one full-width list.
  Before, Parts filled the first screen and the tile was below it.
- Under the *Parts* heading, a line that shows only on a phone: *Tap a part to
  add it, or hold and drag it onto the tile.* A swipe over the buttons scrolls
  the list; a held button lights up teal before it can be dragged.
- At 700 px and wider nothing changed: the desktop shot is byte-identical.

| Before | After |
|---|---|
| ![The designer on a phone, before](images/editor/unreleased-designer-phone-before.png) | ![The designer on a phone: two-line bar, the tile on top, tabs](images/editor/unreleased-designer-phone-after.png) |

---

## Unreleased — a Design picker in the Tile family

Design → any scope → Tile. Tile designs are written in YAML under `designs:`;
choosing one for a layer meant writing `design: <id>` by hand.

**What to look at** (the card here has two designs, a valid *Compact* and a
broken *draft*, and `design: compact` at card level):

- The new **Design** row directly under **Tile style**. At Global it reads
  *Compact (compact)* with **set here**; its first option is *No design*. At a
  device it reads **Inherit — Compact (compact)** with **from Card**, and
  offers *None* to undo the card's design for this device only.
- The line under the picker says what the design in force applies to. Pick
  *draft* and it lists the design's errors instead, five at most.
- The one-line pointer to the YAML tab, where designs are written for now.
- With no `designs:` in the config the row is not drawn at all, so most cards
  see no change.

| Before | After |
|---|---|
| ![Global scope before](images/editor/unreleased-design-row-global-before.png) | ![Global scope with the Design row](images/editor/unreleased-design-row-global-after.png) |
| ![Device scope before](images/editor/unreleased-design-row-device-before.png) | ![Device scope with the Design row](images/editor/unreleased-design-row-device-after.png) |

---

## v1.8.0 — a device's colour, type and energy source get controls

Design → pick a device. Three per-device keys the card has always read could
only be set in YAML: `color`, `profile` and `energy_entity`.

**What to look at:** the new **This device — colour, type and energy source**
block above **Safety**. *Type* lists every profile and leads with what was
detected; choosing that again clears the override. *Energy source* lists every
energy meter in Home Assistant, the device's own first, because the usual reason
to set it is a Utility Meter helper that belongs to no device.

| Before | After |
|---|---|
| ![Device scope before](images/editor/v1.8.0-device-identity-before.png) | ![Device scope with the new block](images/editor/v1.8.0-device-identity-after.png) |

---

## v1.8.0 — a device type's accent colour

Design → pick a device type. `profile_styles[type].color` could only be set in
YAML.

**What to look at:** the new **This type — colour** block under Card chrome. The
swatch shows the colour in force; the reset arrow appears once the type has its
own.

| Before | After |
|---|---|
| ![Type scope before](images/editor/v1.8.0-type-colour-before.png) | ![Type scope with the colour block](images/editor/v1.8.0-type-colour-after.png) |

---

## v1.8.0 — scopes below Global can say "Inherit", and "Default" means Default

Design → pick a room (or a view, a type, a device) → Tile. The tile-style picker
used to light **Default** whenever the scope set nothing, even when the card
drew the tiles as something else, and clicking it wrote nothing. The energy
window lit **Total** the same way.

**What to look at** (the card here is `tile_style: power-monitor`,
`energy_period: today`, and the room sets neither):

- **Tile style** gains an **Inherit — Power** pill, and **Power** carries a
  dashed outline as the inherited style. Before, **Default** is lit, which is
  not what the room's tiles draw. Default is now a real choice: it writes
  `tile_style: default` for the room.
- The power-monitor rows (Display, Elements) appear because the inherited style
  is power-monitor.
- **Energy window** starts with **Inherit (Today)**; before, **Total** is lit.

| Before | After |
|---|---|
| ![Room scope before](images/editor/v1.8.0-room-scope-tile-before.png) | ![Room scope with Inherit pills](images/editor/v1.8.0-room-scope-tile-after.png) |

---

## v1.8.0 — the sensor groups report what the card will draw

Design → Global → Electrical / Environmental / Device info / Alerts. With
`sensors: []` — which is what **Deselect all** writes — the card shows no chips,
but the sections read "All shown (default)" with a full badge.

**What to look at:** the header line and the badge. Before: "All shown
(default)", `All / 8`. After: "None shown", `0 / 8`. In between it reads "n of m
shown".

| Before | After |
|---|---|
| ![Sensor group before](images/editor/v1.8.0-sensor-groups-before.png) | ![Sensor group reporting none shown](images/editor/v1.8.0-sensor-groups-after.png) |

---

## v1.8.0 — the YAML tab writes YAML that parses

The YAML tab printed values bare. `accent_color: #f4601e` is a comment to a YAML
reader, a title containing `: ` is a syntax error, and the No Room entry of
`areas` came out as an empty item.

**What to look at:** `title`, `accent_color` and the second `areas` item are
quoted in the after shot. Copy also works on plain-http Home Assistant now, and
says whether it did.

| Before | After |
|---|---|
| ![YAML tab before](images/editor/v1.8.0-yaml-tab-before.png) | ![YAML tab with quoted values](images/editor/v1.8.0-yaml-tab-after.png) |

Smaller changes from the same pass, not pictured: **Reset look** needs a second
click and keeps what is not a look (device actions, embedded cards, attention
mutes); the Views tab's tile-style override offers the same styles as Design,
with an inherit pill; the Columns stepper starts at 3; unset colour swatches
show the active theme's colour; a fresh card no longer reports "3 changes";
**Expand all** reaches Design's inner sections.

---

## v1.8.0 — a Layout choice on every view

Views → a view card now has **Layout: Tiles | Glance** under **Group by room**.
Glance is the wall-panel layout: one large Needs attention count over a chip per
room with its lights on.

**What to look at:** the new **Layout** row and its hint. The hint changes with
the choice — on Tiles it says what Glance is for; on Glance (the after shot) it
says what the view now draws and that the filter still applies.

| Before | After |
|---|---|
| ![View card before](images/editor/v1.8.0-view-layout-before.png) | ![View card with Glance selected](images/editor/v1.8.0-view-layout-after.png) |

---

## v1.8.0 — "A device is detected wrong?" at the foot of Discovery

Reporting a misdetected device used to mean pasting a device registry. Rooms &
devices → Discovery now ends with a **Copy detection report** button: a redacted
description of what the card detected — integration, manufacturer, model,
firmware and entity types per device, and what the card decided each one is —
with no device names, rooms, entity ids, IP or MAC addresses in it.

**What to look at:**

- The new **A device is detected wrong?** block under **Hide entity types**: a
  hint saying what the report holds and what it leaves out, then **Copy
  detection report** and **Download as file**.
- The after shot has the button pressed, so the report is open underneath.
  It is always shown as well as copied — whoever shares it can read it first.
- The two amber lines are both real states, caught here because the shot was
  taken over plain http from a 122-device house: the browser has no clipboard
  API there, so the text is selected for Ctrl+C instead; and the report is
  longer than a GitHub issue body, so the file is the way to send it. On https
  with a smaller fleet the line reads "Copied — n devices, n characters" in
  green.

| Before | After |
|---|---|
| ![Discovery section before](images/editor/v1.8.0-detection-report-before.png) | ![Discovery section with the report open](images/editor/v1.8.0-detection-report-after.png) |

---

## v1.7.0 — a new "Hold to dim" toggle under Design > Tiles

Narrow tiles (two-plus columns on a phone, or any tile ≤170px) stand the
brightness slider upright, but it is still a thin target to hit with a thumb.
`dimmer_hold` (default off) replaces it with a press-and-hold gesture instead:
hold a dimmable tile for ~450ms, then drag up or down over the tile's height
to set 1–100%, with a percentage overlay while dragging — this turns the light
on if it was off, starting the drag from a nominal 1%. A mouse skips the hold —
clicking and dragging dims immediately. The slider and the gesture are never
shown together.

**What to look at:** the new **Hold to dim** row between **Native controls**
and **Tile size** — same control style as its neighbours (a labelled toggle
with a one-line hint), off by default.

| Before | After |
|---|---|
| ![Hold to dim toggle off](images/editor/v1.7.0-hold-to-dim-before.png) | ![Hold to dim toggle on](images/editor/v1.7.0-hold-to-dim-after.png) |

---

## v1.6.1 — "All" in a view filter now means all

A view's **Filter** offers pills for profiles, entity domains, integrations and
rooms. Ticking them all was supposed to be the same as filtering by nothing.
It wasn't: the pill lists were hand-written and had drifted behind the code, so
"All" selected a subset and quietly hid every device of a kind that had no pill.

**What to look at:**

- The header above the pills. **`FILTER (EMPTY = ALL DEVICES)`** → **`FILTER —
  PICK WHAT TO INCLUDE. A GROUP WITH NOTHING PICKED INCLUDES ALL OF IT.`** The
  old wording said what an *empty* group does and left the direction of a
  *filled* one to be guessed — and it was guessed backwards, as an exclude list.
- The **PROFILES** row. 12 pills before, 15 after: `lock`, `media` and `generic`
  were missing, so a fully-ticked filter excluded every device of those kinds.
- Not visible here: **entity domains** had 10 of 21. That group sits behind the
  **Advanced** toggle, which is off in both shots.

Both lists now derive from the source of truth — `ALL_PROFILES` (the
`PROFILE_LABELS` keys) and `ALL_DEVICE_DOMAINS` (the `DEVICE_DOMAINS` set) in
`src/helpers.ts` — so a pill cannot go missing again, and `npm run test:card`
asserts that every pill ticked matches exactly what no filter matches.

| Before | After |
|---|---|
| ![Views tab before](images/editor/v1.6.1-view-filter-before.png) | ![Views tab after](images/editor/v1.6.1-view-filter-after.png) |

---

## How to capture a pair

The editor is a custom element, so it renders headlessly without a dashboard
around it:

```js
const ed = document.createElement('ha-device-dashboard-editor');
ed.hass = hass;
ed.setConfig(config);
document.body.appendChild(ed);
await ed.updateComplete;
ed._tab = 'views';                     // 'devices' | 'views' | 'design' | 'graphs' | 'yaml'
// accordions start closed — click the section header to open one
ed.shadowRoot.querySelectorAll('.sec-hdr')[0].click();
```

Drive it through the DevTools Protocol the same way `.tmp-shoot.mjs` drives the
card: seed `hassTokens` in localStorage on the HA origin from `.ha-token`, then
`Page.captureScreenshot` with a clip once `updateComplete` has resolved.

Three things that are easy to get wrong:

- **Take the *before* shot first**, against the bundle as it is now. Once the
  edit is made it is gone, and reconstructing it from an old `dist/` is work.
- **Use the same viewport and the same config for both**, or the diff is buried
  under reflow. Crop both to one height.
- **Read the frame before committing it.** These go in a public repo — room and
  device names are fine, an IP or a notification is not.

Images live in `docs/images/editor/`, named
`v<version>-<subject>-{before,after}.png`.
