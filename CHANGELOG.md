# Changelog

All notable changes to HA Device Dashboard. Versions are git tags; the
Marketplace installs from them.

## Unreleased

### Designed tiles

A design is your own layout for a tile: a small tree of rows, columns, text,
values, toggles and sliders, bound to what a device has (its power, its state,
its battery) rather than to one device's entities, so one design can draw a
whole fleet. Write designs under `designs:` in the card's YAML, each with an id,
and pick one with `design: <id>` on the card, a view, a room
(`area_styles`), a device type (`profile_styles`) or a single device
(`device_styles`). It follows the same order as the other tile settings — the
device wins over its type, then its room, then the view, then the card — and
`design: none` stops the lookup, undoing a design set further up.

Any of those places can hold a **list** of designs instead of one —
`design: [light_slider, power_rows]` — and each tile draws the first design
that fits it. A design that does not fit a device — one listed for other device
types, or one that finds nothing on the device to show — is skipped, and the
tile takes the next design in line, or its normal tile when none is left; so
does an id that is not under `designs`. A design with a mistake in it draws its
errors in place of the tile, so it cannot fail silently — on the device types
it is for, when its `applies_to` is itself correct. Designs are written in YAML
or built in the designer (below); the editor's Design tab has a **Design**
picker for every layer, shows what the chosen design applies to or what is
wrong with it, and lists broken or missing designs among its conflict warnings.

More of what a design does:

- **Checks on a design.** A misspelt key is an error that names it; so
  are a toggle or slider that drives nothing, a slider on a fixed entity, a
  `min` that is not below `max`, and a toggle on a fixed entity it cannot
  switch. An empty `applies_to` means every type.
- **Readings agree with the rest of the card.** Channels follow the order Home
  Assistant registered the entities, so channel 1 is the tile's usual on/off even
  after a rename. `update` skips beta firmware unless `include_beta_updates`,
  and `battery` is the lowest battery — what Needs attention reports. A climate
  slider uses the thermostat's own range and step. On / Off / Online / Offline /
  Up to date follow the dashboard's language, and a valve reads Open / Closed.
- **Colour and controls.** A state's colour reaches a bar's fill, an on toggle
  and a slider. Controls are named after their entity for screen readers, have
  a larger touch target for wall panels, and the error tile names the device.
  A control's `grow` reaches the line it sits in, so a slider given `grow: 1`
  fills its row instead of keeping the browser's default width.
- **Custom colours, weight and value icons.** `color` and `background` take a
  hex colour — `"#38d9c0"`, `"#abc"`, or `"#38d9c080"` with alpha — as well as
  the theme tokens; anything else (`red`, `rgb(…)`) is an error that names the
  key. `weight: normal | medium | bold` sets the font weight, and a `value`
  bound to a role can set `icon: true` to draw that role's icon before the
  number. A colour cannot hide the focus ring or an offline tile's dimming.
- **Toggle shapes and slider thickness.** A `toggle` takes `shape: button` (a
  round power button, filled when on) or `shape: pill` (the On / Off word, in the
  dashboard's language); `switch`, or no shape, draws a switch.
  An `input` toggle shaped `button` or `pill` is momentary and never shows as on. A
  `slider` takes `thickness: s | m | l` — a track 4, 8 or 14 px thick with a thumb
  to match, upright too. Both keep the focus ring, the disabled look and the
  40 px touch target; a shape on anything but a toggle, or a thickness on anything
  but a slider, is an error that names it.
- **The tile's own look, and wide tiles.** A design's `tile` block sets that
  tile's `background` and `accent` (a toggle, bar or slider inside follows the
  accent), `radius`, `padding` and `min_height`, over the theme, for the tiles
  that draw the design only. `span: 2` to `4` makes the tile that many grid cells
  wide — never more than the room's columns, at most 2 on a card 600 px wide or
  less, 1 at 380 px, and not in Favourites. Tiles keep their order, so a row can
  end with a gap. Tapping, long-press, the focus ring and an offline tile's
  dimming stay the card's. `docs/examples/design-wide-tile.yaml` uses all of it.
- **A Label in a grid** keeps its text's width instead of stretching across
  its cell.
- **The Conflicts panel** flags a type or device that picks a design whose
  `applies_to` leaves it out, a missing id inside a list (that id only), a
  card-wide design every view stops before with `none`, and a design called
  `none`, which can never be picked. The Design row shows a list set at a layer
  read-only; the picker writes one id.

### The tile designer

Build a design by dragging parts onto a real tile instead of writing YAML. The
editor's Design tab has a **◇ Design tiles** button that opens the designer over
the whole screen. It is a second file, `ha-device-dashboard-designer.js`, fetched
from beside the card the first time the button is pressed, so the card itself
grows by only a few kilobytes. The Marketplace installs both files; a manual
install copies both. If the file is missing,
or comes from another release, the editor says so under the button and carries on.
The card finds the designer beside itself whether its resource is a JavaScript
Module, as the README recommends, or a plain JavaScript file (`type: js`).
Loaded as a plain JavaScript file the card declares no global names, so it
cannot collide with another card loaded the same way.

- **Lists and new designs.** *My designs* ("Private to you. A dashboard does
  not use these until you publish.") and *On this dashboard* ("Saved in this
  card's settings. These can be used on tiles."). A row's chip is one word or
  two (*Published*, *Unpublished changes*); on a phone a row wraps, with Open and
  Delete or Unpublish on a line of their own, down to 320 px. A new design
  has a name, the kinds of device it is for, and starts from *Simple* (the name
  and a switch, and for lights that dim a second line with a brightness slider)
  or *Blank*. The tile stacks its parts: a part added to it goes
  under the first line, and a Row is one more line.
- **The workbench.** The parts are Row, Column, Grid, Space and Per channel;
  Name and Room; a value, a bar and an icon per reading the devices have; a
  Label; a Switch, an Input button, and a Brightness, Position or Temperature
  slider — each offered only when the devices have what it reads. Drag one onto
  the tile; an amber line shows where it lands. Move parts by dragging, select one
  to set its reading, unit, size, alignment, gap or grow, a slider's role and its
  Min and Max, a grid's Columns, or turn a row, a column, a grid or the tile
  itself side by side, stacked or into a grid (Direction). Delete or Backspace
  removes it while the outline, the breadcrumb or the tile has focus (never from
  a settings control), and so do the selected outline row's **Remove** button and
  **Remove part** at the end of its settings; focus then goes to the row of the
  part that held it. Ctrl+Z undoes and Ctrl+Y (or Ctrl+Shift+Z) redoes; Undo or
  Redo pressed until it greys out hands focus to the other one. The outline and
  breadcrumb reach every part from the keyboard. A move the design cannot take —
  a row into itself — is refused, and the reason shows under the tile; an edit
  that is made is said there too, quietly, for a screen reader ("Room added to
  Row", "Moved up", "Room removed"). A design with errors says how many, and
  names the first in plain words, or the part it is in ("The design has 2
  errors, so the card draws its error tile. The first is in Power value: remove
  it, or fix it in YAML."). Such a design can be repaired here: an edit that
  adds no error is taken, so each bad part can be removed in turn and the design
  can still be renamed; one that adds an error is refused. It is published only once it has none.
- **Colour, weight and a value's icon.** A selected part has **Colour** (a
  text, value, icon, Label, bar, switch or slider) and **Background** (a row,
  column, grid, Per channel block or Label): a row of swatches — Theme default,
  Accent, Text, Muted, Surface, Warning and OK drawn in your theme's real
  colours, and Custom, which opens the browser's colour picker and a hex field
  (`#rgb`, `#rrggbb`, or `#rrggbbaa` for transparency; the `#` is optional). A
  half-typed or unknown colour writes nothing and says "Use a theme colour or a
  hex colour such as #38d9c0." under the field. A colour already in a design
  that is neither (from YAML) is drawn as none, never handed to the browser, and
  its hex field shows the text with that reason. Dragging the colour picker
  recolours the tile as you go and is one undo step when you let go. A text, a
  value and a Label also have **Weight** (Normal, Medium, Bold), and a value
  bound to a reading has **Show icon**, the reading's icon before its number.
- **The tile's own look, a switch's shape, a slider's thickness.** With no part
  selected (or after *Tile* in the breadcrumb, which then reads just *Tile* and
  keeps the focus) the settings are the **Tile
  settings**: Background and Accent (the same swatches), Corner radius, Padding,
  Minimum height and Width in columns (1–4). A number out of range is clamped and
  a fraction rounded, and the field shows the number written; an empty field goes back to the default. A width wider than
  the room's columns says "This room has 3 columns, so the tile is 3 wide here."
  The workbench keeps a wide tile one cell wide and says how wide it is on the
  dashboard; the preview shows it across two columns among normal tiles, with a
  caption naming the device that shows the width ("Eldhús relay shows the width.
  The others are one column wide for comparison.").
  The grid's own tile size, columns and gap stay in the editor's Design tab. The
  tile's own column has no Background of its own — the tile's is the
  one; one already written in YAML is kept and offered, so it can be changed or
  cleared. A switch has **Shape** (Switch, Round button, Pill — no Pill on an input
  button, which is never on, unless it already is one) and a slider **Thickness** (Default, Thin, Medium, Thick). Each
  change is one undo step.
- **Moving without a pointer.** Alt+↑ / Alt+↓ move the selected part among its
  neighbours, Alt+← moves it out of the row, column, grid or Per channel block it
  is in, to just after it, and Alt+→ into the container beside it (the one before
  it, at its end, else the one after it, at its start). The selected outline row
  has the same four moves as buttons, and Remove, on every screen size, named for
  where the part goes ("Move Name out of Row"). A button whose move cannot be
  made is greyed out but stays in the Tab order; pressing it says why. A
  container a move leaves empty goes in the same step, and each move is one undo.
- **Show layout.** A checkbox beside the workbench's device picker, on unless
  this browser remembers it off. It outlines every Row, Column, Grid and Per
  channel block on the workbench tile, labelled on its edge (*Row*, *Column*,
  *Grid · 2*, *Per channel*), and puts a dashed **+** where the next part can
  go: the end of a Row, the bottom of a Column, the next cell of a Grid, a new
  line at the bottom of the tile, and in each channel of a Per channel block,
  named for its place ("Add at the end of Row", "Add a new line", "…, each
  channel"). The workbench draws the parts a little apart to make room, and
  says so: "Layout view adds space between parts. Preview shows the real tile."
  Only the workbench's drawing is spaced: the design, its undo steps, Save,
  Publish and a forced close never carry it. A **+** pressed, or reached with
  Tab after the tile and chosen with Enter, takes the parts tapped in Parts next,
  in order; a part it cannot take (Per channel inside a Per channel block) is
  greyed out, stays in the Tab order and says why when pressed. Selecting a
  part, Escape, or any other change to the design (an undo, a remove, a move)
  lets go of it. A part dragged onto a **+** lands there. During a drag the outlines
  and **+** show even with the checkbox off, and a container that cannot take
  the part is dimmed. On a phone each **+** is at least 40 px.
- **On a phone.** Below 700 px wide, or below 500 px tall (a phone on its side;
  a keyboard that shrinks the page does not count, and the layout never switches
  on height while you type in a field),
  the top bar is two lines (back, the name and Save; then Publish and the rest,
  scrolling sideways, faded at the edge where it is cut), the device picker and the tile stay
  at the top while you scroll, and **Parts · Outline · Settings · Preview** show
  one at a time under them. Adding a part keeps you on Parts; tapping a part of
  the tile opens its Settings. Parts are two columns of buttons: a swipe scrolls
  them, a tap adds a part, and a part held for a moment can be dragged up onto
  the tile. A finger that slides off a part before lifting adds nothing, even
  sideways, and a hold counts on a busy phone that runs late. Where the app
  draws the page under the status bar, a notch or the home indicator (the Home
  Assistant app on an iPhone), every view of the designer keeps clear of them:
  the top bar starts below the status bar, and on its side the notch is left
  free. The last control, and the tabs with the panels hidden, stay 8 px above
  the home indicator; a phone that reports none (an Android app drawn under the
  three-button navigation bar) keeps 72 px free. A settings
  field is scrolled into view when the keyboard opens. Leaving the Preview tab
  turns Live controls off. A short line over the tabs hides the panels for more
  room for the tile: tap it, or drag it down, and only the tabs are left, at
  the bottom, with the tile above them; tap it again, drag it up or tap a tab
  to bring them back. Live controls goes off while the panels are hidden. Remove part in Settings goes back to Outline. Outline
  rows, breadcrumb buttons and Use on's rows are at least 40 px tall there.
  Turning the phone, or resizing across 700 px, keeps
  the selected part, the chosen device and the pins.
- **The preview.** The design on a few of your own devices of those kinds — one per
  channel count, plus an unavailable one — redrawn with every change. Pin a device
  to add it. A device the design does not fit shows its normal tile, and the
  preview names it. With no device of those kinds it says "No device of this
  kind is on this dashboard."
- **Readable small print.** Group headings, Use on's headings and the range
  under a number field are drawn at a contrast of at least 4.5:1 on their panel.
- **Nothing switches by accident.** Both of the designer's cards are inert: no tap
  reaches a device. The preview's **Live controls** makes its controls work, says
  "Controls now switch real devices." while it is on, and is off again for every
  design opened. With it on, the preview's tiles keep their full width.
- **Private, then published.** Save keeps a design in your Home Assistant user
  data (or this browser when that cannot be written), where no dashboard sees it.
  Publish copies it into the card's `designs:` — stored when the dashboard is
  saved — and says "Published. Choose where it is used with Use on, then press
  Save in the card editor."; the first time, Use on opens by itself, and focus
  moves to Unpublish. Before that, Use on is greyed out but still opens: its
  panel says "Publish first to choose where it is used." and has a Publish
  button of its own. **Use on** picks the card, a view, a room (including No room) or a
  device, adding the design to that layer's list; a tick behind an earlier design
  for the same kinds says **after** *its name*, since the card tries that one
  first. Unpublish takes it off the card and out of every layer; the private copy
  stays. Delete removes the private copy and keeps it listed unless it could make
  sure it is gone: "Could not delete it from your account. Try again." when Home
  Assistant cannot be reached or refuses, "Could not delete it. Try again." when
  this browser cannot let go of its copy. Open on a dashboard design whose private
  copy differs asks which to open: your private copy, or the dashboard's version,
  which replaces the private copy only at your next Save — if the edit dialog
  closes first, the private copy is kept as it was, and any changes are saved as
  a new private design, "*name* (unsaved copy)". When the designs in your
  account cannot be read, a new design's id gets four random characters
  (`stofa_k3qz`), so a later save cannot take an id the account already holds.
  The designer changes no other setting of the card.
- **A design is never written over by another.** A new design's first save, or a
  copy made from the dashboard, never replaces a design already saved in its
  place — one another tab saved under the same name included: it is saved beside
  it, and the designer says so. New design waits until your designs have been
  read. A private design that only shares its place with a different design on
  the dashboard shows as Private, and Publish puts it beside that design, which
  stays exactly as it was. When the dashboard's version was opened while your
  account could not be read, Save checks again and keeps any different private
  copy, saving the edits as a new design that is still the published one.
- **Your published copy is not someone else's.** The private copy remembers what
  it last published, and what it published before that, so its own earlier
  version still on a dashboard is never taken for another design. When the dashboard holds a different design in its place —
  another card or dashboard keeps its own design under the same id — the edit
  bar says "This dashboard holds a different design under this id" (the list:
  "Different design here"), and Update published copy first asks *Replace
  "name" on this dashboard?*: **Replace it**, **Publish as a new design** (beside
  it, which stays exactly as it was) or **Cancel** (nothing written; Escape is
  Cancel). Unpublish asks the same, with Unpublish it and Cancel. A copy
  published before it remembered asks once, saying it cannot tell, and knows
  from then on.
- **Any name can be saved.** A design named Constructor or Prototype — words
  the card's YAML cannot keep a design under — gets a usable id of its own, and
  one opened from the dashboard under such a word is saved and published under a
  new id, the dashboard's design left as it is.
- **Discard means discard.** After Discard, nothing of the discarded edits is
  saved later, when the edit dialog closes. When the browser closes the designer
  without letting it ask (a phone's back pressed twice), the unsaved work is saved
  as a private design, as it is when the edit dialog closes. A name still being
  typed counts as a change: Save keeps it, and closing asks about it. Save runs
  once at a time, and the Save your changes? buttons wait for it, so a design is
  never stored twice by pressing Save again or closing while it saves. **← Designs**,
  Close and Escape pressed while Publish runs wait for it, and a Publish that
  finishes after you left the design opens nothing and moves no focus.
- **Use on keeps your place.** Ticking a device in Use on's search moves it up
  the list, and focus moves with it, so Space again unticks the same device.
- **A failed load is tried again.** When the designer could not be loaded (a
  dropped connection), the next press of Design tiles tries again.
- **An undo during a drag ends the drag.** Ctrl+Z or Ctrl+Y pressed while a part
  is being dragged ends the drag, and letting go then changes nothing.
- **Less work on a busy house.** The designer finds the devices again only when a
  registry or the card's settings change, not on every state change Home
  Assistant sends.
- **Grid.** A grid of parts in columns — two to start, 1 to 6 in its settings —
  filling each line before the next. A part dragged over it lands where the
  amber bar stands, between two cells, at the end of a line or in the empty cell
  after the last.
- **Bars, icons, Labels and Space.** A bar for a reading with a natural range
  (power, brightness, humidity, battery, signal, a cover's position), with Min,
  Max and a horizontal or vertical Direction; an icon for on/off, battery,
  signal, online or update; a Label with its own text or a reading; and a Space
  that takes the room its line has spare. Each is offered only when the devices
  have what it reads. When the device on the workbench lacks a reading a part
  needs, a line under the tile names it and the parts the card leaves out. A
  vertical bar stays thin in a row even when it is set to grow.
- **Per channel.** A block the card draws once for every channel of the device,
  so one design shows a 2PM's two switches and their power and a 1PM's one;
  offered when the devices have channels. A part outside it reads the first
  channel, or the one its **Channel** setting picks; on a device without that
  channel the line under the tile says "…has no channel 2". A part moved into
  the block drops its own channel, and a block cannot go inside another (the
  designer says so in those words). A design with a block opens on the device
  with the most channels, and adding the first block moves the workbench there
  unless you picked the device yourself.
- **Not in the designer yet:** `states`
  rules and starting from a built-in tile. Write those in YAML; the designer keeps
  them when it opens such a design.

### A design can be a canvas

A design's root can be a `canvas`: the tile as 12 columns of square cells,
each part placed with `at: { x, y, w, h }` (column, row, width and height, in
cells). The cells grow with the tile, so a layout keeps its proportions from a
narrow wall-panel tile to a wide desktop one, and each part fills its box — text
at about 60 % of the box's height (never under 10 px), an icon the box's smaller
side, a switch as tall as its box (or as wide, when the box is narrower than the
switch), a bar and a slider as long as theirs. A part a
device cannot draw leaves its cells empty and the tile keeps its height. A row,
column, grid or Per channel block placed on a canvas is one box, laid out inside
as before. Two parts sharing a cell, a part past the edge, `at` off a canvas or a
canvas below the root is an error that names the path. Designs without a canvas
draw exactly as before.

The designer makes them: New design has a third start, **Canvas** — the name, a
switch beside it, a brightness slider under them for lights that dim and a power
reading under that for devices that measure it. The workbench draws the cells as
dots over the tile, with room under the last row to drop onto a new one. A part
dragged from the list lands at its usual size, centred on the column under the
pointer and kept inside the 12 columns. A tap puts it at the first free place —
or, with a Row, Column, Grid or Per channel block (or a part in one) selected,
into that block — and a full canvas says "No free place that size. Make room or
resize a part." An amber box shows the cells a dragged part will take and turns
red where it cannot go ("Another part is there.", or "That is past the edge of
the tile." below the last row). Drag a part to move it (against an edge it stops
there), or use the outline's four buttons (one cell left, right, up or down)
or **Column** and **Row** in its settings; a part dropped on a Row, Column, Grid
or Per channel block on the canvas goes inside it. The outline lists the parts in
reading order. On a canvas there is no Space part and no Show layout.

The selected part has a handle on each corner: drag one to resize the part in
whole cells, the opposite corner staying put, down to one cell. Dragged over
another part the outline stays at the last size that fits, and letting go keeps
that size; dragged there and back, nothing changes and nothing is added to undo.
A handle reaches into the part by at most a quarter of its width and height, so
the middle of even a one-cell part moves it, and a press on a neighbour selects
the neighbour. On a phone the handles take a 28 px touch. Escape, an undo, or
choosing another part mid-resize leaves the part as it was. With the tile or the
part's outline row focused, an arrow key moves the part a cell and Shift with an
arrow makes it a cell wider, narrower, higher or lower; its settings have
**Width** and **Height** beside Column and Row. Each is one undo step and is
said ("Name is now 6 wide, 2 high"). Preview draws a canvas design on one more
tile, 150 px wide, as a wall panel shows it, and under it names up to three
switches or sliders drawn under 24 px high there ("On a tile this narrow, Switch
is 16 px high: hard to press."). It measures the control as drawn — a switch
keeps its shape, so a wide, low box gives a switch only as high as the box
allows — and a Per channel block shares its height among the device's channels.
It is advice, not a refusal.

### The designer offers a device's own sensors

A device whose readings have no role — a PC's CPU load, memory use, disk — had
nothing to add in the tile designer. Parts ends with **This device's
sensors**: the sensors and binary sensors of the device on the workbench that
have a reading and that no part above already covers (a relay's power and
energy are not listed twice), named as they are under the device, the
diagnostic ones last. Each adds the reading alone, a `value` with that
`entity`, by a tap, a drag, a slot or onto a canvas (4 × 1), like any value; a
caption is a Label beside it. Two sensors with one name are told apart by
what differs in their object ids, short — "Hiti (a)" and "Hiti (b)", or a
hash-tailed id's last six characters, "vEthernet (Default Switch) (…d2f4a8)" —
in Parts, in Reads, in the outline and the breadcrumb, in the Settings heading
and in what an edit says; the whole entity id shows on hover. A long outline
row is cut on one line, keeping the part that tells twins apart in view, and a
long name with no space wraps rather than widen Parts. A screen reader hears an outline row
or crumb by its name alone: the entity id is hover text only. A sensor and a
binary sensor sharing an object id add their domain ("Tengt (sensor)"), after
what differs when others of the same name are beside them ("Tengt (tengt,
sensor)"); the others keep their short names.
**Reads** in its settings swaps it for another of the device's sensors (a
fixed-entity bar has it too, offering only readings that are numbers), and
keeps showing the entity it reads — by its name when it is the device's own,
even while it is unavailable; by its id only when it was removed or is another
device's — so it can be swapped. The
outline and what an edit says name it by its reading: "CPU load value added to
Row".

Any part with a fixed `entity` — a sensor, or a switch written in YAML — reads
that one device wherever the tile is, so such a design fits that device only,
and the designer says so: "This design reads Borðtölva's own sensors, so it
fits that device only." ("…own entities…" when one is not a sensor) under the
tile and above **Use on**'s choices, where that device comes first (nothing
else is taken away). It opens on that device, and the preview draws it there
alone, with Pin a device shown as unavailable and why; when that device is not
of the design's kinds, the preview says the design does not apply to it. A
design reading two or more devices names them ("…reads sensors of Borðtölva and
Netþjónn…") and is previewed as any other; one whose entity no device on this
card holds is said so in the preview too, and two or more such entities are not
said to be one device's, since they may be of two. On any other device the line under
the tile names the parts that read another device's entities — the card draws
them there too, with that device's reading. The card itself is unchanged; its
? Help describes the sensor parts.

### Several of a device's sensors at once, as rows

A PC with sixteen disk sensors meant sixteen taps and sixteen numbers with no
caption. When **This device's sensors** lists two or more, it starts with
**Add several…**: a dialog with the same sensors, a tick box each, Select all,
Clear and a count ("5 selected"). **Add** puts one Column holding a Row per
ticked sensor — a Label with the sensor's name and its reading — where a single
part would go: the chosen slot, the selected container, after the selected
part, else the end of the tile (on the canvas itself, separate parts: see
below). It is one edit and one undo step, said as "3 sensors
added to the tile", and every row is ordinary parts afterwards: rename the
Label, give the value a unit, move or remove a row. A block that would pass the
200-part limit is refused in the dialog with how many still fit ("Only 12 more
sensors fit in this design."); nothing is added. Adding into a part already nested ten deep says
"That is too many levels of rows and columns inside each other.", for a single
part too. Space ticks, Enter on Add
adds, Escape closes the dialog without reaching the designer. On a phone it is
the screen's width with 40 px rows.

### Several sensors on a canvas are separate parts

**Add several…** onto a canvas itself makes each sensor two parts on one row: a Label
with its name, 8 cells wide at column 1, and its reading, 4 cells wide at
column 9. They are sized by their own cells, so the list scales with the tile:
16 sensors take 16 rows on any width, and on a tile 280 px wide or more every
caption and reading is inside its own box. On a 150 px tile a cell is about 10 px and the text is at its 10 px floor,
so the box trims a caption's pill border and the value's line spacing (up to
3.8 and 1.8 px) without one row drawing over the next. A name longer than its 8
cells ends in an ellipsis. The rows start where 12 free cells across have room
for all of them, so the list stays together; more than the free rows (or the
200-part limit, two parts a sensor) can hold is refused with how many fit, and
no free row at all with "No free place that size…". The first caption is
selected after Add; it is still one edit and one undo step. Into a Row, Column,
Grid or Per channel block, and on every Row / Column design, Add is the Column
of rows as before, and a canvas design saved with such a block is left as it
is.

### One sensor can come with its name

In the tile designer, Parts' **This device's sensors** has an **Add with name**
checkbox on the line of **Add several…** (alone when the device has one sensor).
It starts ticked, and this browser remembers the choice. Unticked, a sensor
adds its reading alone. Ticked, a sensor tapped, dragged or added at a layout slot comes as one Row of a
Label with its name and the reading — the row Add several… makes for each
sensor — wherever a single part goes, a Per channel block and a container on a
canvas included. Onto a canvas itself it is the two parts Add several… places
there: the caption 8 × 1 at column 1 and the reading 4 × 1 at column 9, on the
first free full-width row by a tap, or by a drag on the row under the pointer,
behind a 12 × 1 marker that turns red, and adds nothing, where any of those
cells is taken. One edit, one undo step, said as "CPU load added to Row";
`own_only` and the tied notes follow as for any sensor. The box is remembered in
this browser, like Show layout. Add several… ignores it.

### A design tied to one device draws on that device only

A design reading one device's own sensors, used on a room or a type through
**Use on**, would draw that device's readings on every tile there under the
tile's own name: a printer, a bridge and a remote each showing a PC's disks. A
design has an optional `own_only`. When it is `true` other devices skip the
design, as one whose `applies_to` leaves the type out is skipped — the next
design in the lookup is tried, else the normal tile. A device skips it when an
`entity` the design names is, by the entity registry, on another device, or when
it holds none of them; an entity on a device merged into it counts as its own,
hidden ones count, a deleted one counts neither way, and a borrowed
`extra_sensors` reading does not count. So the owner keeps the design when it
hides or deletes one of its sensors (that part shows its state, or `—`), and a
design whose entities are all gone is skipped everywhere. Absent, nothing
changes. The designer sets an absent key to `true` in the same edit that leaves
every fixed entity with one owner on this card (a sensor added, Add several…, a
Reads change), removes `true` only when no fixed entity is left, and leaves it
alone otherwise (an owner not on this card, entities of two devices). The Tile
settings (nothing selected) show **Only on <device>** for a design with a fixed
entity: ticked is `true`, "Other devices skip this design."; unticked writes
`own_only: false`, "Every tile this design is on shows these readings.", which
the designer never changes afterwards — that is how a design meant to show one
entity everywhere is kept that way, and Preview then picks devices as for any
design. A design saved before this opens as it was, not unsaved; its next edit,
Save or Publish writes the key (a Save that fails leaves it as it was), and Use on
adds "Other devices skip this design." under its tied sentence once the published
copy has it. Publishing a copy whose only difference from the dashboard's is the
key is not a second design. The workbench still draws the draft on whichever
device is chosen. The editor's Conflicts list names a device that picks such a
design while its entities are on another device, and the checkbox that changes
it. A dashboard still running an older cached copy of the card shows the error
tile for a design carrying `own_only` until the page is reloaded, as with any
new key.

### Tile designs are checked more closely

- A key on a node type that does not read it is an error that names it — `row
  has no entity`, `value has no min`, `toggle has no unit` — like a misspelt key.
- An `entity` must be a whole entity id (`sensor.stofa_hiti`).
- A bar's or slider's `min` given alone must be below 100, and a `max` given
  alone above 0, the default other end (a climate slider's come from its
  thermostat).
- `own_only: true` needs a part that reads an entity. The designer drops it in
  the edit that removes the last such part.
- Lists have limits: 50 `states`, 20 words in one `when.is`, and an
  `applies_to` no longer than the list of device types.
- A design whose roles are named only in `states` draws on every device it is
  picked for, as a design of text does; its states apply where the role exists.
- The Conflicts panel names a `special_tiles` that is not a list, an entry
  written as a bare id (with how to write it: `- design: <id>`) or without
  `design`, and a card with views where none shows Special tiles. It does not
  judge ids after a rung's `none`, nor call the card-wide design unused when a
  view lists it before its `none`.
- The editor's Design row stays while its scope sets a `design`, even with no
  designs left, so a dangling one can be seen and undone. Its hint points to ◇
  Design tiles and the dashboard's code editor. A later open of the designer
  that works clears an earlier "could not be opened" line.

### Special tiles: free tiles that belong to no device

A design can be a **free tile** (`free: true`): a tile of its own, not a
device's, mixing readings and switches from anywhere in Home Assistant — a
device the card does not discover, or a helper on no device. `special_tiles`
lists free designs by id, in order, and the card draws them in a **Special
tiles** section after Favourites and before the rooms (Icelandic *Sérflísar*;
`special_tiles_title` sets another heading). Its grid takes the view's or the
card's columns and gap, and a design's `span` works there. A free design may
hold containers, spaces, own text, and values, bars, switches and Labels with a
fixed `entity`; the validator refuses, by name and path, anything that reads a
device (a role, a channel, a text's `source`, a slider, an icon, a Per channel
block, `states`, `applies_to`, `own_only`). A free tile has no tap, long-press
or focus of its own and never dims as offline; its switches go through the
card's usual action, so an inert designer preview calls nothing. Its readings
redraw on a state push even when no discovered device has changed — a sensor
within the usual 2 s window, anything else at once. With views, the section
shows only in a view with `show_special: true`, as `show_favourites` does, and
never in a glance view. The editor's Views tab has the switch, **Show Special
tiles section**, under Show Favourites section on each view card; it is offered
when the card has special tiles, or the view already sets the key, so it can
always be turned off; a view that filters every device out, or a card with no
devices, still draws it. A missing id, or one naming a design that is not free,
draws nothing; an invalid free design draws its error tile there, naming no
device; the same id may be listed twice. A free design named at a device, type,
room, view or card `design` is skipped on every device tile, valid or not, so
neither it nor its errors show there. The editor's Design picker leaves free
designs out, and its Conflicts panel names a missing or non-free id in
`special_tiles` and a rung that picks a free design. The editor's Reset look
keeps `special_tiles` and `special_tiles_title`. A card without
`special_tiles` draws exactly as before.

### A free tile can be started in the tile designer

**New design** first asks what the tile is for: devices, as before, or a **Free
tile** ("A tile of its own, tied to no device. It shows in Special tiles."),
which asks for no kinds and starts from Rows or a Canvas holding its name. The
workbench draws it on the card's own Special tiles section — the one tile, no
device tile, whatever devices are discovered — with "A free tile belongs to no
device." in place of the device picker. Parts offers Row, Column, Grid, Space
(not on a canvas), **Text** and Label, then Add from a device (below); drag and drop, layout slots, the outline's buttons,
Direction, the Tile settings, the colour picker and undo / redo work as on any
design, and every edit keeps it a valid free design. A Text shows its own text
only. Save, Open, Delete and a forced
close work as for any design; the lists mark it **Free tile** where a device
design names its kinds. A hand-written free design that reads a
device opens with that part named: "Power value reads a device, and a free tile
belongs to none. Remove it to fix this." A free design's error tile carries
its `data-d`, as a drawn one does.

### A free tile takes readings and switches from any device

On a free tile, Parts ends with **Add from a device**: a search ("Find a
device") over every device Home Assistant has — including ones the card itself
does not show, by its mode, deny-lists or scope — each with its room after the
name, and **Not on a device** last for helpers and other entities on no device.
Choose one (by mouse, touch, or the arrow keys and Enter; "← All devices" goes
back) and its **Readings** (sensors and binary sensors) and **Switches** (lights,
switches, fans, input booleans, valves) are parts: tap, drag, a layout slot, or a
place on a canvas, as a device's own sensors are. Only entities with a current
state are offered; a device with none says "Nothing on this device can be added
to a tile.", and a search that finds nothing "No device matches.". **Add with
name** adds a reading or switch with its name as a Text beside it (on a canvas,
the name 8 × 1 and the reading 4 × 1, or the switch at its own size, on one row),
and the new **Include device name** box (off by default, remembered in this
browser; available once Add with name is ticked) puts the device's name before
it ("Veðurstöð Hiti"). **Add several…** adds a device's readings as rows at once.
In Settings, a reading's or switch's **Reads** lists the other readings or
switches of the same device. The chosen device and the search stay while you
edit and start again for another design. On a device design, captions stay
Labels, exactly as before.

### A free tile can be placed on the dashboard from the designer

On a free design, Publish, Update published copy and Unpublish work as for any
design, and the edit bar has **Show on dashboard** where a device design has Use
on. Until the tile is published it says "Publish this tile to show it on the
dashboard." with a Publish button; after the first publish ("Published. Tick Show
in Special tiles to put it on the dashboard.") it holds one box, **Show in
Special tiles**: ticked, the design's id is added once at the end of
`special_tiles`; unticked, every entry naming it is removed (an id written twice
by hand included), and an emptied list is removed rather than left empty. On a
card with views, none of which has `show_special: true`, it says that Special
tiles then shows only in a view that turns it on, and names the Views tab's
switch. Unpublishing a free design, from
the bar or from "On this dashboard", takes it out of `special_tiles` in the same
change, and its prompt says whether it is in Special tiles. The lists say where a
free tile is used: "In Special tiles" or "Not shown". A free design never gets a
Use on choice, and a device design never Show on dashboard. **Preview** draws a
free tile as Special tiles shows it ("As it shows in Special tiles.") and on a
150 px tile ("On a 150 px tile."), with Live controls for the first one only; a
free canvas gets the hard-to-press advice under its narrow tile. A hand-written
Text showing the device's name on a free design reads so in Settings, with why,
and choosing Own text fixes it. A workbench that is handed a free design and then
a device design again keeps the device picked before; opening a design from the
lists still starts a new workbench, so a pick does not carry over there.

### House info on a free tile

A value or a Label on a free tile can show a fact about the house instead of an
entity, with `info:` — lights on, switches on, covers and openings open, locks
unlocked, smoke / water / gas alarms, the power the house draws, devices
offline, the Needs attention count, low batteries and the lowest one, updates,
the number of devices, people at home, Home Assistant's version, the clock and
the date (`lights_on`, `switches_on`, `covers_open`, `openings_open`, `locks_unlocked`, `alerts`, `power_now`, `offline`, `attention`, `low_battery`, `lowest_battery`, `updates`, `devices`, `people_home`, `ha_version`, `clock`, `date`). Each is counted as the rest of the
dashboard counts it — the Lights chip's `light_labels` and `light_entities`,
Needs attention's items, muting, `attention_battery` and `include_beta_updates`
— over the card's devices after its card-wide filters. `area:` narrows a device
item to one room (`''` for the devices with no room), `show: list` prints the
names with `max` before "+N" (an empty list says None, in Icelandic Ekkert), and
`alert: true` draws the number amber while it is not zero and teal at zero. The
validator refuses `info` on a device design, on any other part, beside an
`entity`, or unknown, and `area`, `show` and `alert` without it. The tile
redraws within 2 s of any change, and a clock or a date as each minute turns
(the next tick set from the clock every time, so one late tick does not make
the rest late) and at once when the card comes back on the page. A clock follows
the user's Home Assistant time format, `system` included, which reads the
browser's own 12- or 24-hour setting. A card whose free tiles show none of these
draws and updates exactly as before. There
is no energy-today item: today's energy needs a statistics fetch the card makes
only for tiles.

In the tile designer, a free tile's Parts has **House info** between Show and
Add from a device: every item, under **House** and **System**, added by tap,
drag, a layout slot or onto a canvas (4 × 1) like any part, with **Add with
name** adding the item's name beside it. The items that mean something needs
looking at — doors and windows open, locks unlocked, alerts, devices offline,
Needs attention, low batteries, updates — come with Highlight on. Settings on
such a part: **Shows** (the item), **Room** (Whole house, a room, No room),
**As** (Number or List), **Names shown** and **Highlight when not zero**, each
one undo step; the outline and the announcements name it by its item ("Lights
on in Stofa value"). The workbench and Preview draw the real numbers: their
cards keep the dashboard's devices and card-wide filters for house info,
while still showing only the one free tile.

A `unit` goes only on a count shown as a number (the items with names, and
`devices`): not with `show: list`, nor on `power_now` and `lowest_battery`,
which print their own unit, nor on `ha_version`, `clock` and `date`, which are
text and take no `alert` either. The validator names the reason, and the
designer shows Unit only where it applies (and on a part that already has one,
so it can be cleared); switching a part to List or to another item drops a unit
it can no longer have in the same edit.

### Buttons, a warm–cool slider and a stepper on a free tile

A free tile can hold big `button`s (a light, switch, input_boolean, fan,
scene or climate: a tap turns it on or off, a scene on; `dim: true` on a
dimmable light dims it by press, hold and drag, and a quick swipe still scrolls
the page; `look: heat` for heating), a light's warm–cool `slider` (`of:
color_temp`, in steps of 50 K over the light's own range) and a thermostat's
`stepper` (− and + by its own step). They are real buttons: Enter and Space
press them and arrow keys dim, step and slide; a press acts when the finger or
mouse lets go, so a slow press works on a touch screen too, and a swipe still
does nothing. A button that would turn off
something on a device with `confirm_off` asks first. What a press asked for shows at
once and stays for 4 s or until Home Assistant reports it. The tile designer
adds them (below); the README's "Buttons, a warm–cool slider and a stepper on a
free tile" has the YAML. A free tile without them draws as before.

### Buttons, sliders and a thermostat on free tiles

On a free tile, Add from a device lists a device's **Buttons** (lights,
switches, helpers, fans, scenes, thermostats and scripts), **Sliders** (one per
thing a light or fan can set: "Loftljós · Brightness", "Loftljós · Colour",
warm–cool, saturation, white, a fan's speed) and **Thermostats** after its
Readings and Switches; Not on a device lists scenes, scripts and helpers the
same way. Each adds by tap, drag, a layout slot, into a Row or Column, and on a
free canvas (a button 4 × 3 cells, a slider 12 × 3, a stepper 12 × 4). A light
that dims gets a button that dims on hold. Add with name names a slider. On
the dashboard they act as a panel's do: a tap, a hold-and-drag, a slider, the
stepper's − and +, and a device with `confirm_off` asks before a button turns it
off. Settings: a button's Reads, Name, Icon, Dim on hold, Look, Effect, Cycle
speeds and a script's data (shown, edited in YAML); a slider's Reads, Sets and,
for brightness, Min and Max; a stepper's Reads. A change the design cannot take
is set back with the reason; a Reads change takes what the new entity cannot
have off in the same edit (a slider's Min and Max, a button's effect or Dim on
hold), and an effect and Dim on hold turn each other off, said in the status
line. What is typed in a field stays while Home Assistant's states change.
Names are at most 60 characters. A stepper and buttons in a row fit a free
tile as narrow as 150 px, a stepper keeps its width in a Column aligned start,
centre or end, and a button's name in a Row may take two lines.

### A room panel for small wall displays

A second card in the bundle, `custom:hdd-room-panel`: one room on one small
screen, such as a 4" Shelly Wall Display, filling the screen and never
scrolling. It draws a panel design (`design:` with `panel: true`): one screen
laid out once on 12 columns, with blanks each display fills in for its own room
(`fill:` — the room's name, its sensors, its lights, scenes and heating), drawn
by the same engine as tile designs, so a tap toggles, a dimmable light dims by
press, hold and drag, a scene runs, a light's warm–cool slider and a
thermostat's − and + work as on a free tile. A config without a design — `title`,
`temperature`, `humidity`, `lights` (with `scenes` and `color_temp: true`) and
`heating` — is turned into a panel design when the card loads, the parts in the
order the config lists them, smaller rather than cut when they do not fit; the
README's "Room panel" says how it is laid out, and what looks different for a
display that ran an early build of the panel. The panel has its own editor in
Home Assistant's edit dialog, and is designed in the tile designer (both
below). `ROOM_TAG` builds the panel file under another card type, to try it
beside the one a display runs.

### A wide dimming button dims left to right

A dimming button (`dim: true`) on a canvas that is at least twice as wide as it
is high — a lone light across a wall panel, or the four light tiles of a panel
set up with the `lights` config — is held and dragged left
to right (right to left on a right-to-left page), and its brightness fill grows
from the left to match: up and down would leave too little room on such a
button. A
square or tall button still dims up and down, arrow keys work on either shape,
and once the hold has fired a sideways drag neither scrolls the page nor reaches
a swipe handler on it.

### Pages on a room panel, and the controls they are for

A room panel's design can have `pages`: more screens of the same panel. A
button with `more: <page>` gets a More box in its top corner (44 px, or about a
third of a smaller tile's shorter side) that opens the page, while the tile
itself still toggles and dims; a button with `go: <page>` or `go: back` turns
pages. The main page comes back after a minute with no touch, when the config
changes and when the card is shown again. The `lights` / `heating` config
takes `pages:` and a light's `more:` too. New controls for those pages, and
for free tiles: a script button (with `data`, the script is started with those
values as its variables, so one script can serve a 1 hour and a 4 hour button),
a light effect button, a fan cycle button (Off → Low → Mid → High → Off on a fan
of three speeds, at 33, 66 and 100 %; Off ↔ On on a fan with no speeds), and
sliders for a light's colour, its white channel and a fan's
speed.

### Named sliders, a saturation slider, and brightness that stays on

A slider on a panel or a free tile can have a `name`. The slider is named by
it, and a small caption at the top of its box shows the name and the value as
it moves: "Birta 40 %", "Litur 355°", "Hlýtt 3000 K", or a three-speed fan's
Low / Mid / High. The caption moves to the other end of the box while the
thumb is in the first third, so the two never meet, and it says what the thumb
shows (a light that is off reads its lowest value, a level above `max` reads
`max`). A press on the caption moves the slider. A vertical or thick slider
draws no caption, and a name of only spaces is no name. While a brightness
slider is dragged its value is shown at once and sent when let go, and a state
change during or after the drag redraws the panel as it should. The designer's
slider settings have a Name field.

`of: saturation` is a slider for a light with colour, from white to the
light's colour, and the colour slider keeps the light's saturation rather
than sending full saturation (it sends full when the light has
none, or is showing white: in a colour-temperature, white, brightness-only or
on/off mode), so the two can be used together. A saturation pulled to 0 keeps
the hue it had while the light answers. Saturation is offered in the
designer's slider Sets.

A brightness slider on a panel or a free tile starts at 1 %, so pulling it
to the bottom leaves the light on at its dimmest instead of turning it off
(`min: 0` lets it reach 0; so does a `max` of 1 or less). Hold-and-drag dimming on a button also
stops at 1 %; a tap still turns the light off. Device designs' brightness
sliders are unchanged.

### Sliders on panels and free tiles

A brightness slider held still keeps what it shows however long the thumb
rests; by arrow keys it sends at most every 200 ms, the last value always. A light that is off says the off word on a named
brightness slider ("Birta Off"), not "1 %". The colour slider keeps a
saturation just set, 0 included, rather than jumping to 100. The saturation
slider of a light showing white or a colour temperature reads 0, and its first
move starts from the colour strip's start (hue 0) rather than tinting the light
with its white point's orange. A drag let go where the last one ended, a
touch that is cancelled, and a release whose `change` comes late each still
send the value let go at, once.

### Design a panel in the tile designer

New design has a third kind, **Panel**: one screen for the room panel card on a
wall display. Pick the 4" Wall Display (464 × 404), the same under Home
Assistant's header (464 × 348) or a Custom size, then start from *Room* or
*Blank*. Room lays out a title, the temperature, humidity and total power, the
lights and the heating as blanks, with a first use filled from the room you
pick: its name, readings, lights and the power sensors on their devices (never a
wall display's own relay, a WLED main light or a camera's light, and nothing
hidden, disabled, a config or diagnostic entity, or unavailable; a light group
stays while its hidden members go). Heating found by name in any room is offered
rather than filled, by the same rule. A short screen still gets a valid Room
start: the lights get at least one row. A text blank cannot be a list; removing a
blank takes its fill from every use in the same step; a use's keys the designer
does not know, and stored uses it cannot read, are kept as they were. With Live
controls on, an edit keeps the Preview on the page it shows, and on a page the
outline and breadcrumb name it "Page · <title>". Panels are kept in a list of their own, *My panels*, with
Open, Duplicate and Delete, under their own key in your Home Assistant user data
(or this browser), apart from your tile designs.

The workbench draws the panel as the display will, at the screen's own pixels,
scaled down to fit (the scale is shown, and a 100 % switch draws it full size
and scrolls). Parts are placed on the panel's cells, which end at the bottom of
the screen. Parts has Text, Label, Value, Bar, Button, Switch, a Brightness and
a Warm–cool slider and a Stepper, and *Add from a device* turns a light into a
button (one that dims also dims on hold), a thermostat into a stepper and a
scene or script into a button. Each part has its settings (a button's name,
icon, dim on hold, heating look and fan speeds; a value's decimals and unit; a
slider's light or fan, listing only those that can do what it sets), and the panel's own Screen,
Background and Padding, where a smaller screen is refused while a part would
fall off it. Preview shows the panel with Live controls. A panel's pages are
edited there too: a page strip (Main, the pages, + Page) shows one, a page's
Title and Remove page head its settings, a button's Opens makes it open a page
or go Back and More box adds a corner box that opens one, and Preview follows
with its own strip. The panel card has a `page` property for this, which a
display never sets: its pages turn and return on their own.

Blanks and uses are edited in the designer. **Shown as**, above the panel, picks
the use the workbench and Preview draw, makes a new one (empty or from a room),
renames or deletes it. The **Blanks** block after Settings (a Blanks tab on a
phone) fills the shown use — an entity per blank, a text, a list's items in
order with a name and icon each, heating offered unticked — and edits the
blanks: label, kind, List, name, Remove, Add a blank, a change a part would not
survive refused with its reason. A part's Reads picks an entity, a blank, each
item of its list, a sensor list's total or a new blank, and Parts has a
Repeating block over a list. Each change is one undo step; Save keeps the uses
and Duplicate copies them. Use on a display asks which use and gives its YAML.

A panel is put on a display with **Use on a display**, where Publish stands for
a tile design: the panel card's config as YAML, as the design is now (unsaved
changes included, and said), with a Copy button that works on plain-http Home
Assistant too. Paste it as the only card of a view of type Panel. A design with
an error says so there, in the designer's words, above the YAML.

A panel saved without a screen opens on the 4" Wall Display's size and asks for
its screen, rather than failing to draw. Keys a later version writes beside a
panel are kept when this one saves it, an entry there that is not a panel is
left alone, and a panel key that cannot be read no longer makes your tile
designs act as if your account could not be read.

### Edit a panel on its display

The room panel card has its own editor in Home Assistant's edit dialog, in
place of YAML. It shows the panel's name and screen and a field for each blank
— Home Assistant's entity picker, or a text field listing the entities that
fit —, a list's items with names, icons and order, fill keys the design no
longer uses (with one Remove), the language and the height. Every edit is one
change to the card's config; a typed or picked name that is not an entity id,
or an entity of a kind the blank does not take (a reading among the lights), is
refused with the reason and the field set back. A height of "350px" shows as
350; a list past the 40 items a display draws says so. **Design panel** opens the designer on this display's panel
alone: one use, *This display*, **Apply** in place of Save (the design and its
fill written back into the card, fill keys the design does not use kept until
the editor's Remove), **Save a copy to My panels**, and no Publish. Changes not
applied are asked about on Close, and kept in My panels as an unsaved copy if
the editor goes away. Pressing Design panel twice while the designer loads
opens one; the designer follows Home Assistant's updates while it is open. The
stand-alone panel file shows a line in place of Design panel: the designer
comes with the card's own bundle. A panel card with no design opens
the designer on a new panel. A display on the `lights` / `heating`
config (see the room panel, below) keeps working; its editor offers **Convert
to a design**, which draws the same panel.

### The designer keeps what it is given

- A panel record the designer does not recognise (another version's, a hand
  edit) is never written over or deleted by sharing an id with one it lists: a
  save goes under a fresh id. Duplicate copies every key a panel was stored
  with.
- Escape while the leave prompt's Save runs does nothing; the designer closes
  only once that save has stored everything.
- The main editor opens no designer when it left the page while the designer
  was still loading.
- "Add several…" on a panel with pages counts the pages' parts towards the
  200-part cap, so it says how many still fit instead of the validator's words.
- A script button's `data` value set to `undefined` counts as absent, as
  everywhere else in a design.
- Typing in the designer's Blanks panel and in the panel card's own editor is
  kept while Home Assistant pushes new states or a new registry, as in
  Settings; the Blanks panel draws nothing for a push that changes none of what
  it shows.
- A select or box in Settings whose change is refused shows what the part
  still has, Dim on hold included.
- Closing the designer opened from the panel card's editor puts focus back on
  its Design panel button.
- On a phone a panel is scaled for the height really left in the sticky block,
  so the whole panel shows and the block does not scroll; its lines above it
  share wrapping lines, and with the panels hidden under the handle it takes
  the height above the tab strip.
- A state push costs the panel designer about 1.5 ms on 300 devices: lists
  are kept while the entities' ids and names are, and a design is validated
  once, not on every render of a drag.

### Panels and free tiles act as a finger expects

- A tap that turns a panel's page (the More box, Back) does not also press
  the button the new page has under the finger; the same holds for a tap that
  opens the "turn off?" prompt on the dashboard. Only that press's own click
  is held back: a tap on the prompt's Cancel or Turn off acts however soon it
  comes, also on a slow phone.
- A thermostat's − and + act on the finger's release, so a slow press on a
  phone works; a quick tap steps once.
- A speed, colour, warm–cool, saturation or white strip sends a value again
  when it is chosen again after the light or fan was changed elsewhere.
- `confirm_off` guards every free tile control that turns something off:
  a toggle, a fan's cycle button stepping to off, and a brightness slider or a
  speed strip let go at 0 — also for a device the card does not discover.
  Cancel puts the control back.
- A white strip used just after the colour strip keeps the new colour.
- A call Home Assistant refuses shows the real state again at once.
- A dimming button keeps its held look for as long as the finger rests on it.
- On a panel, a toggle only switches what a toggle can, and one filled with
  anything else is not drawn; a text list's items are words (numbers too).
- A brightness slider's `min` and `max` must be from 0 to 100.
- The `lights` / `heating` panel config: a thermostat as `temperature:` shows the room's
  temperature, not its mode, and humidity without a unit shows `%`; the box
  follows its parent's size without a window resize.
- An invalid panel's error tile names no path into the design.
- Removing a page in the designer says how many items in the uses opened it.

### A new part on a canvas fits the space there is

On a canvas (a device's canvas design, a free tile's canvas, a panel) a part
tapped in from Parts used to take its full size wherever that first fitted, so a
bar 12 wide always went onto a new row under everything, even with a gap beside
a button. Now it fits the best free gap: at its own height, the widest that sits
on the highest free row, so a bar under a full-width bar and beside a 4 × 4
button goes beside the button, 8 wide. Its own size still wins whenever it fits
as high. A part is never made smaller than its kind's least size (a bar 3 wide,
a value 2, a button 2 × 2…); only when nothing fits at its height does it get
lower. Dragged from Parts, the drop marker takes the shape that fits under the
pointer, and the part lands in it; the marker is red only when not even the
least size fits there. An add at a size other than the default says where and
how big: "Bar added at column 5, row 2, 8 wide." A part moved on the canvas
keeps its size, and Row / Column designs are unchanged. Resize the part by its
corners afterwards as before.

### Fixed

- **Reset look turned the firmware spread back on.** `show_firmware_summary` is
  kept now, with the rest of what Needs attention reports.
- **A damaged saved setup or palette broke the editor's menus.** Saved setups
  and palettes kept in this browser are read one by one now: an entry that cannot
  be read is left out, and the rest load as before.
- **A device renamed or moved to another room in Home Assistant kept its old
  name or room on the card** until some reading changed, and a device just
  paired did not appear; a quiet fleet could wait minutes. A change to Home
  Assistant's device, entity or area registry now redraws the card at once.
- **A list in a hand-written view filter or card-wide `areas` that was not a
  list of words left the whole card blank.** Each list (`areas`, `profiles`,
  `domains`, `integrations`, `devices`, `exclude_devices`, `hidden_devices`) now
  reads a single value as a list of one and a number or a true / false as its
  text, so `areas: [101]` matches the room "101" and `areas: Stofa` the room
  Stofa; a nested list is left out, and a bare empty word is no list at all.
  The same holds for the discovery lists (`include_integrations`,
  `exclude_integrations`, `include_domains`, `exclude_domains`) and in the
  editor, which opens on such a card. A card-wide `areas:` with
  nothing after it shows every room, as no `areas` does.
- **One tile that failed to draw left the whole card blank.** That tile now
  shows its device's name and "This device could not be drawn." (logged once in
  the browser console), and every other tile draws.
- **The offline config builder said graphs are on by default** and wrote nothing
  when they were left on, so its card had them off. It now starts with graphs off,
  as the card does, and writes `show_graphs: true` when switched on.
  `docs/card-reference.json` and the offline reference say off too.
- **`update.ps1` always reported "build tag: not found".** It reads the tag the
  bundle's console banner prints again.
- **A release could briefly offer the card's file without the designer's.** The
  release workflow attaches the designer's bundle first, then the card's, one at a
  time, and keeps no git credential on disk while dependencies install.

## v1.8.0 — 2026-12-19

### A device type's accent colour can be set in the editor

`profile_styles[type].color` was read by the card but only YAML could set it.
Design → a device type now ends with a **This type — colour** block.

### Fixed

- A sensor that had a state before it had a `device_class` (`unavailable` first,
  its attributes a moment later) stayed out of scope until an unrelated rebuild.
  The device cache now follows the number of classed states as well.
- An embedded card built on the fallback path was never retried when Lovelace's
  card helpers were not loaded yet, or when building it threw.

### Detection fixtures no longer carry Shelly device names

Shelly and BTHome rows kept their display names — rooms and functions from the
instance they were harvested on — on the belief that detection read them. It is
handed the model, never the name: renaming all 32 rows to `<model> N` changed
no detection result. The harvester now names every row that way and the
`--anonymise-names` flag is gone.

### A device's colour, type and energy source can be set in the editor

`device_styles[id].color`, `.profile` and `.energy_entity` were read by the card
and counted in the editor's badges, but only YAML could set them. Design → a
device now has a block for the three: an accent colour, a **Type** dropdown for
when detection got a device wrong, and an **Energy source** dropdown for
pointing a tile's kWh at a Utility Meter helper.

### Build, test and CI tooling

- **The `?v=` on the Lovelace resource now moves with every build.** It was the
  build tag alone, which only changes at a release, so builds in between were
  served from the browser's cache. It is now the tag plus a hash of the bundle.
- The Home Assistant auto-deploy only runs on Windows with the config mapped to
  `Z:`. On Linux, macOS and CI it used to create a stray `Z:` folder in the
  checkout.
- The detection suite and the docs checker fail when they have nothing to
  compare, instead of passing.
- CI runs on Node 22 with read-only permissions, a pinned Marketplace
  validation action (`hacs/action`), the `CLAUDE.md` check, and Dependabot. The release workflow no longer pastes the
  tag name into shell.
- `update.ps1` refuses to discard uncommitted work outside `dist/` unless
  `-Force` is passed, and `bench:render` removes the browser profile it leaves
  the access token in.

### Detection fixtures no longer carry real entity ids

The harvested fixture rows kept each entity's real id, and an id is mostly a
name someone typed. The harvest now replaces every id with a synthetic one that
keeps only the tokens detection reads (`switch_0`, `input`, `button`,
`channel`), the same rule the detection report uses, and a test fails if a real
id comes back. `npm run fixtures:harvest -- --rescrub` applies the current rules
to the committed file without a live instance. Detection results are unchanged.

### Fixed

- **A pinned tile's accent, size and detail sheet followed its own room.** The
  rest of a tile in the Favourites strip already resolved against
  `area_styles.Favourites`; these three now do too, and the unassigned room's
  accent and tile size come from `area_styles["No Area"]`.
- **Styling the unassigned room from the editor did nothing.** Design's "No room"
  scope saved its block under an empty key, while the card reads `No Area`. It
  writes the right key now and picks up a block saved the old way.
- **The detail sheet showed the wrong brightness.** It divided a value that was
  already a percentage by 255, so a light at 65% read "25%", and dragging the
  slider past about 40% of its travel set the light to full. The slider now runs
  1 to 100 and agrees with the tile.
- **Needs attention had no colour.** Its border, tint, count badge and offline
  icon read a custom property that nothing defined, which left the badge
  near-invisible on dark themes. They follow the offline colour again, and the
  TRV preset buttons get their border back for the same reason.
- **`show_offline: false` did not follow the devices.** The filter was applied
  once and cached, so a device that came back online stayed missing and one
  that dropped off kept its tile until the config or the registry changed.
- **Room cards on the unassigned room vanished in other languages.**
  `area_cards` and the room's energy window were looked up under the translated
  heading instead of the `No Area` key, so they only worked in English.
- **Tapping a scene tile also opened the detail sheet,** and its press ripple
  never played. The tile is now a control in its own right, reachable by
  keyboard.
- **Embedded cards went stale.** `header_cards`, `footer_cards` and
  `area_cards` only received new states when the dashboard itself re-rendered,
  which it skips when none of its own devices changed. They now get every
  update. An `energy_entity` override and `light_entities` that belong to no
  discovered device trigger a render too.
- **Entities hidden in Home Assistant were still shown.** Discovery tested a
  field the frontend's entity list does not carry.
- **A Favourites or No Room tile could draw one tile style and resolve its
  parts against another.** The renderer picked the style with its own ladder;
  it now asks the same cascade as everything else. A pinned tile takes
  `area_styles.Favourites`, a device with no room takes `area_styles["No Area"]`
  — for elements, chips and layout as well as the style.
- **Dragging one thermostat or valve dial moved them all,** and tapping + on
  two thermostats in quick succession sent the first one's temperature to the
  second. Each dial keeps its own value now.
- **The glance view left out `light_entities` that belong to no device.** They
  are counted under No Room, so the rooms add up to the full view's number.
- **A settings switch could become a tile's on/off button.** A switch marked as
  configuration or diagnostic (child lock, LED mode) is never the toggle, so a
  sensor with only such a switch has none.
- **A remembered view that no longer exists** fell to the first view instead of
  `default_view`. And opening a view from a glance panel's number is no longer
  remembered, so the panel reloads into the glance.
- **A view's energy window did not reach the room header chip,** and
  `views[i].tile_gap` did nothing at all.
- **Devices could stay missing after a restart** in universal mode, when the
  entity list arrived before the states and the scope decision was made on
  nothing.
- **A reconnecting card could exceed its own request limit** for history and
  energy fetches, and draw results that arrived after it was removed.
- **The detection report rewrote four-part firmware versions as IP addresses**
  (`1.0.10.0` became `10.0.0.1`).
- **A config with a stray top-level `elements` key and an old media layout in
  a preset** lost the layout fix on load.
- **Replaying a press kept guessing the button number** for the whole session
  after one failed registry lookup.
- **A refused service call** logged an unhandled error; it is now a warning.
- **A hold on an input button could swallow the next tap.**
- **Hold-to-dim could start with no button held,** after a mouse press
  released outside the tile.
- **On/off-only lights got a brightness slider.**
- **Colour temperature used the deprecated mired attributes;** it now reads and
  sends kelvin. The slider runs warm to cool, matching its gradient.
- **Number and select rows** sent `NaN` or nothing when the entity's state was
  unknown; their buttons are disabled then.
- **The sensor card's trend said "/hr"** for what is a difference across the
  graph window, and showed an arrow next to "stable".
- **The thermostat button always sent `heat`.** It now picks a mode the entity
  supports, reads any mode but off as on, and is hidden when there is none. A
  battery at 0 % is shown instead of dropped.
- **A manual power graph maximum drew a peak marker** at the left edge.
- **A native control that failed to load** never tried again.
- **Keyboard and screen readers:** tiles can be focused and opened with Enter,
  the detail sheet is a dialog and closes on Escape, its entity rows and the
  tappable input rows act on Enter and Space, and the icon-only buttons (cover
  ▲ ■ ▼, thermostat − +, ‹ ›, ✕) have names.
- **"Deselect all" in the editor's sensor chip sections hid every chip while
  the section said "All shown".** Electrical, Environmental, Device info and
  Alerts read an empty list as "everything"; the card reads it as "nothing".
  They now show what is really selected, and unticking one chip from the
  default removes that chip instead of leaving only it.
- **Editing an embedded card in its form lost earlier fields.** Each change was
  built on the config the form was first given.
- **The YAML tab's text did not always parse back.** A hex colour came out as a
  comment, a title containing `: ` broke the document, and a list inside a list
  was written as a map. Strings are quoted where they need it, and Copy works
  on plain-http Home Assistant.
- **"Reset look" deleted more than the look,** in one click: input actions,
  confirm-off, borrowed sensors and the other per-device settings, embedded
  cards, radio stations, light labels and the Needs attention settings. It
  keeps those now and asks for a second click, like "Reset everything".
- **A view's "n/total" in the editor counted devices the card does not show.**
  It ignored `show_offline`, the `devices` list, `hidden_devices` and a
  device's forced type. The card and the editor share that step now.
- **"Smart tile styles" did nothing on a card made in the editor,** because the
  seeded `tile_style: default` counted as a card-wide style. A card-level
  `default` now reads as unset. A new card also no longer opens on
  "3 changes".
- **A tile style could not be set back to Default below the card.** Picking
  Default on a view, room, type or device cleared the override, so the layer
  went back to whatever it inherited. Default is now a real choice there, with
  Inherit beside it, and the inherited style is the one shown as in force. The
  energy window and the Views tab's overrides work the same way, and the Views
  tab offers the same styles as Design, saved ones included.
- **Jumping to a Design section from a notice** landed on the last scope used
  instead of Global, where the section is. And Design kept editing a view that
  had been deleted or whose id had changed.
- **Cleared settings left empty entries behind** in `device_styles`,
  `profile_styles`, `style` and views, which the editor then counted as set.
- **Colour rows showed Warm Dusk's colours on every theme** for anything not
  overridden, and saving or stashing a palette on a card with no `theme` key
  stored nothing.
- **Expand all on the Design tab** opened two sections of thirteen.
- **Download as file** saved the detection report from before a change of
  discovery mode or scope, when the report panel was open.
- **A Shelly Cloud reply or a snapshot file with the wrong shape** could break
  the editor. Cloud images are taken from `https` only, and a file is checked
  before it replaces the card's config.
- The editor remembers the Design scope per browser instead of per card title,
  warns when every view uses the Glance layout or names a deleted saved style,
  and no longer leaves a stylesheet in the edit dialog after it closes.

### A glance layout for wall panels

A 4-inch wall display read from across a room is not a small monitor, and the
tile grid there is shrunk detail. A view can now set `layout: glance` (Views →
Layout → Glance) and draw the answer instead: one large **Needs attention**
count — amber when something is wrong, a teal tick when nothing is — over a chip
per room with its lights on out of lights present.

The count is the one the Needs attention header shows, with the same battery
floor, beta rule and muted integrations. Sizes follow the card's width, so one
view fills a 480 px panel and a 10-inch one. Tapping the number opens the first
ordinary view; room chips do nothing, because a wall panel gets brushed past.

### A device detected wrong can now be reported without sharing your house

Detection is least tested on hardware we do not own, and the only way to show
us yours was to paste a device registry. **Rooms & devices → Discovery → Copy
detection report** produces a redacted description instead: each device's
integration, manufacturer, model, firmware and entity types, what the card
decided it is, and how many devices each discovery filter hid.

It is built from an allow-list rather than scrubbed, so device names, rooms,
entity ids, friendly names, states, IP and MAC addresses are never read into it.
The report is shown before it is copied, and there is a new "A device is
detected wrong" issue template that asks for it. Each row is in the format of
the detection fixtures, so a report becomes a regression test directly.

### A device's name is no longer said twice on its own tile

Home Assistant names an entity "<device> <entity>", so under its own device the
first half is noise. The card already stripped it in most places, with two
gaps:

- **It matched letters, not words.** A device called "Back" took the front off
  "Backpack light" and left "pack light". The match is now word by word, and
  ignores case and accents — "Bílskúr" and "bilskur" are the same word, with þ,
  ð and æ folded the way Home Assistant folds them into entity ids.
- **Six places did not strip at all**: the relay channel rows on the default
  tile, the virtual-control labels, and the detail sheet's entity, channel, ADC,
  output and control rows. They showed the full doubled name.

An entity named exactly as its device ("Garage light Garage Light") now reads
once. A label is never left empty.

### The fixture scrubber missed MAC addresses inside entity ids

The published detection fixtures replace MACs and long hex ids with fakes. The
pattern was edged with `\b`, and an underscore is a word character — so an id
like `shellydw2_<mac>_ping` was never matched. 36 identifiers in the committed
fixtures came through whole. The pattern now treats anything that is not a
letter or digit as an edge, the fixtures have been re-scrubbed in place, and a
four-part version string (`3.0.0.646`) is no longer mistaken for an IP address.

## v1.7.0 — 2026-10-05

### A narrow tile had nowhere good to put a brightness slider

A dimmable light's tile shows its own small brightness slider. On a narrow
tile — two-plus columns on a phone, or any tile ≤170px — the horizontal
slider was squeezed to a sliver, barely wide enough to land a thumb on.

**The slider now stands upright on a narrow tile**, trading width for the
tile's full height — the same range, a much easier target.

**A new opt-in replaces it with a gesture instead.** `dimmer_hold` (off by
default, "Hold to dim" under Design > Tiles) hides the slider on narrow tiles
and replaces it with press-and-hold: hold a dimmable tile for ~450ms, then
drag up or down over the tile's height to set 1–100%, with a live percentage
overlay. The hold exists so a touch scroll past the tile isn't mistaken for a
dim — a mouse has no such ambiguity, so **a click-and-drag dims immediately**,
no hold needed (past a 10px move, to still allow a plain click/tap).

**The gesture turns a light on, not just down.** Holding and dragging an
*off* light starts the drag from a nominal 1% and turns it on at whatever
level the drag lands on — the same as the slider was always one-way (usable
only while already on), fixed so the replacement isn't a step backward.

## v1.6.1 — 2026-09-11

### "All" in a view filter now means all

The pills are an **include** list: pick `relay` and the view holds relays. Nothing
picked in a group means everything in it. That is what the label always said —
but the lists themselves were incomplete, so ticking **All** was not the same as
picking nothing, and a view that looked wide open still quietly dropped devices.

- **Profiles** offered 12 of the 15 a device can be detected as. `lock`, `media`
  and `generic` had no pill, so every device of those kinds was excluded by a
  filter with everything ticked — 34 devices on one real fleet, most of them
  media players.
- **Entity domains** offered 10 of the 21 discovery produces. No `media_player`,
  `lock`, `fan`, `vacuum`, `update`, `camera`, `event` …

Both lists now derive from the source of truth — `ALL_PROFILES` from the label
table, `ALL_DEVICE_DOMAINS` from the set discovery itself uses — so a pill cannot
go missing again. 17 assertions, including that every pill ticked matches exactly
what no filter matches, which is the promise "All" makes.

The header reads **"Filter — pick what to include. A group with nothing picked
includes all of it."** The old "(empty = all devices)" was true and easy to read
as the opposite once a fully-ticked filter still hid things.

## v1.6.0 — 2026-09-10

### A view filtered by rooms silently dropped every device that has none

Reported: views were created, the card showed no No Room section, and after
adding two specific devices to those views they rendered **completely blank**.

Two faults compounding, and the second made the first look like the fix:

**A view's area picker could not name the unassigned bucket.** It listed the real
areas only, so ticking every room still excluded every device without one — and
the pill that would have included them did not exist. This is the No Room bug
fixed in v1.4.1 for the Rooms tab, sitting one layer over in the view filter,
which that fix did not reach.

**Every view gate is an AND.** So the obvious next move — naming the missing
devices under *Include specific devices* — did not add them back. It intersected:
areas kept the 94 devices that have a room, then the device list narrowed those
to two that had already been removed. Nothing left.

And a view that filters to nothing rendered a blank page. No tiles, no rooms,
nothing saying why — the failure this card keeps repeating.

Now: the picker offers **No Room**, and an empty view explains itself.

> Nothing matches the "Default" view.
> The devices filter removed the last 94 devices.
> 80 devices have no room, and a list of rooms does not include them — tick No
> Room as well.
> A view's filters all have to pass, so naming devices narrows the result rather
> than adding to it.

Each gate now records what it removed, so the message names the one that took the
last device rather than guessing.

### A view is what its pills select, minus what you exclude

The view filter had both a per-device **include** list and an **exclude** list.
The include one read as "add these devices to the view" and behaved as an
intersection with every other gate — which is how a view listing every room plus
two devices that have none ended up matching nothing at all.

It is gone. The pills — profiles, domains, integrations, rooms — decide what the
view holds, and `exclude_devices` takes individual devices back out. One
direction, no way to write a filter that quietly cancels itself.

`migrateConfig` strips `filter.devices` from saved configs rather than leaving
it in place, because the editor can no longer show it: a view narrowed by a
setting nobody can see or clear is the failure this card keeps repeating. Views
that used it widen to what their pills select, which is visible and adjustable
rather than silent. Hand-written YAML still honours the key at runtime until it
is next saved.

### Views can filter by integration, and the filter has one implementation

A view could be cut by profile, domain, area, device or entity pattern — every
axis except the one a mixed fleet is most naturally cut on. "The Shelly view" was
not expressible. `filter.integrations` now is, with a picker listing what the
fleet actually has and how many of each.

**The gates moved to `src/view-filter.ts` first.** There were two copies: the
card filtered devices to render them, the editor filtered them again to print
"42 of 178 match", each with its own version of the same six gates and nothing
keeping them in step. Adding a seventh to one would have silently made the
other's count wrong — and that count is what you trust while building a view,
before you can see the result. One implementation now, with 21 assertions over
it, including the ordering that made the No Room bug above so confusing.

### Needs attention groups by integration, and you can stop counting one

In universal mode the attention list was a flat run of everything. Measured on a
176-device instance: **53 rows**, of which 18 were Music Assistant speakers and
13 were repositories from the Marketplace — burying the three Shellys that were genuinely
offline.

None of those rows was wrong. The speakers really do report `unavailable` on
every entity and the repositories really do have updates. But a speaker that is
not currently reachable is normal for a speaker, and one integration drowning
the rest is the shape of the problem — so the integration is the axis to cut on.

**Grouped.** Once a fleet spans more than one integration the list groups, worst
kind first and then by size, each group showing its own count. A fleet on one
integration renders flat, exactly as before.

**Muted, not hidden.** `attention_muted_integrations` stops an integration being
*counted*: 53 becomes 22. The muted groups stay at the foot of the list with
their counts, because a setting you cannot see is a setting you cannot undo —
which is what the No Room filter taught, by deleting the row that held the
switch.

Editable two ways: a picker under **Needs attention** in the editor, listing the
integrations actually producing rows with their counts so you never have to know
a slug; and a mute toggle on each group header in the edit dialog's live preview.
The preview is the only place the toggle appears, because a card on a dashboard
cannot write its own config — the same rule the delegate notice follows.

Two details worth the words. Integrations whose friendly labels collide fall back
to their slugs, so `spotify` and `spotifyplus` are tellable apart — muting is per
slug, and two groups both reading "Spotify" would make it impossible to know
which one a toggle silenced. And the mute uses its own event rather than a third
payload shape on `hdd-editor-goto`, which is already on the roadmap as a thing to
stop doing.

### The firmware spread is per integration, and "newest" was wrong

Same treatment as the attention list above, and it turned up a real bug rather
than just noise.

`firmwareGroups` sorted every version string in the fleet into one list and
marked the top one newest. That is right for a fleet of Shellys and wrong the
moment a fleet spans vendors, because version strings are not on a common scale.
On a real 178-device instance the **"newest" tag landed on `BTHome BLE v2`** — a
single device, and not a version number — while the highest Shelly release,
2.7.4, was not marked at all. Every Shelly row read as out of date against a
label from another vendor.

Each integration now gets its own spread and its own newest: `SHELLY 2.7.4` and
`HUE 2.85.1`, each correct within its vendor.

**Integrations that agree with themselves are dropped.** A single version is not
a spread. Ten of thirteen integrations on that instance were in that position,
each contributing a row that said nothing — 24 version rows became the 3
integrations actually drifting.

The header chip follows: one drifting integration still reads "8 firmware
versions", more than one reads "2 integrations on mixed versions". And muting an
integration removes it from the firmware block too, since the block lives inside
the same section.

Also fixed while verifying: an integration appearing in both the attention list
and the firmware spread was counted twice by the label-collision check, so Shelly
briefly rendered as its slug next to a perfectly friendly "Hue". Distinct
integrations are counted now, not appearances.

### The firmware spread names every device, and the bars are gone

The spread told you 18 devices are on 1.7.5 and three are on 1.14.0. It never
told you *which* three, which is the question you actually have when deciding
what to go and update.

Every version now lists its devices, each with its room, each opening that
device's detail sheet — the same thing an attention row does. No click: the
names are the content, and hiding them behind an interaction to preserve a bar
chart had it backwards.

The bars went with it. They drew a proportion the device names answer better,
and they were occupying the width the names needed — on a 1500px tablet the bar
was mostly empty space to the right of a two-digit count.

A tooltip would have been the cheap version of this and useless: it gets read on
a wall tablet, where there is no hover.

**Each device shows its generation in front of the version**, because the
generation is what decides whether a version is even applicable — a Gen1 will
never see a 2.x build, so "out of date" means something different per row. On one
real fleet the two track each other exactly: 2.7.4 is entirely G2, 2.0.1 entirely
G3, 1.14.x entirely G1. That is only visible once both are on the same line.

The `G1`/`BLE`/blank rule moved to `genLabel()` in `src/helpers.ts`. It was inline
in `block-tile.ts`, and the firmware spread wanting it too would have made a
second copy of a formatting decision — the thing the roadmap's "one chip
renderer" item is about. `'other'` still renders as nothing: it means "no idea",
and a badge saying so is worse than no badge.

### Graphs show the scale they are drawn against

A sparkline autoscales to its own data, which makes the shape readable and the
height meaningless: the same line can be a 2 °C wobble or a 40 °C swing, and
nothing on screen said which.

The top and bottom of the y-axis now print either side of every plot — on
**both** sides, because on a wide graph the number you want is whichever edge
your eye is already at.

It pays for itself immediately on a PC tile: `gpuload` draws a violently spiky
line that turns out to run between 13.0 and 22.3, and `memoryusage` looks like a
steep climb across 52.6 to 59.3. Neither shape means what it looks like without
the numbers beside it.

Where `sensor_ranges` pins a range the labels show that range rather than the
data's extremes, since the pinned range is what the line is drawn against — which
is the whole point of pinning one.

`graph_style.axis_labels`, default on, with a switch in Graphs & Sensors beside
the other graph toggles.

### The big number says what it is

A sensor tile labelled its headline value with the reading's `device_class` —
"temperature", "humidity" — which works for hardware that has one and leaves a
blank for everything else. A PC led with a bare **35 %** and no clue which of the
readings graphed underneath it was, leaving you to infer it from the values
below.

It falls back to the entity's own name now: **SPCC free space**, **cpuload**.
Devices that report a class are unchanged.

### A flat graph shows one number, not the same one twice

With the scale printed at both ends, a series that never moved rendered its value
top *and* bottom — `190` over `190`. Honest, and it read as a rendering fault. A
flat series has a level rather than a range, so it prints once, centred.

## v1.5.2 — 2026-09-09

### A sensor you named by entity id is shown even without a unit

Naming `sensor.bordtolva_drives_health` (state `OK`) put a chip on the default
tile and produced **nothing at all** on a `sensor-card` — no chip, no headline,
no warning, no way to tell why. Three of the eight readings on a Windows PC are
like that: disk counts, audio sessions, drive health.

The cause was one predicate doing two jobs. `isReading()` demands a unit and a
number because it also guards the *automatic* selection, where a firmware
version like `20260311-095847/1.7.5` would otherwise parse into a "2026.0" chip.
That guard is right for a reading the card picked on your behalf and wrong for
one you typed an entity id for — `pickPrimarySensor` even says so in a comment
("if you asked for it by id, you meant it") while calling the strict test two
lines below.

Named entities now go through `isNamedReadable()`: a sensor or binary_sensor
that is alive. No unit required, no number required — the value is shown as it
reads, so `OK` renders as `OK`. Dead entities are still skipped, and the
automatic path keeps its guard, so nothing starts leading with a firmware
string.

Found by measuring the chip and graph limits rather than by hitting it. While
there: the caps themselves are now written down — `sensor-card` shows four chips
plus the headline value, the default tile has no cap, and graphs have no cap on
any style.

### A graph entity that cannot be plotted is skipped, and the editor says so

`graph_sensors` already takes entity ids, so more graphs on one tile has always
been a matter of naming more of that device's entities — there is no cap on any
tile style. Six on a PC works exactly as three did.

What did not work is naming something unplottable. `sensor.bordtolva_drives_health`
reads `OK`, and it got a graph row: a label, an empty plot area, and no
explanation. Now it is skipped, because a line through `OK` is not a thing.

The skip is deliberate but it must not be silent — that is the failure this card
keeps repeating. The editor's conflict list reports it:

> **2 graph entities have no numeric value** — `graph_sensors`: Borðtölva Drives
> health, Borðtölva Default Device read as text, so no line can be drawn and they
> are skipped. They still work as chips under Sensor chips, where the value is
> shown as it reads.

Note the asymmetry is intended: a chip shows a named entity however it reads,
because "Drives health OK" is useful. A graph cannot.

### The default tile labels named chips too

The same fix, on the other tile style. A `sensor-card` learned to label chips it
was told to show by entity id; the **default** tile did not, so a PC read:

> 37 %  52.5 %  14.81 %  2904 MHz

Four numbers, no idea which is which. The default tile has its own chip renderer
with its own rule — *label only where the unit alone is ambiguous* — and a
hardcoded list of the class keys that qualify. A named entity's key is its
entity id, so it matched nothing and never got a label.

A chip named by entity id is *always* the ambiguous case: no vocabulary covers
an arbitrary entity, and a computer's readings are mostly percentages. It now
reads `cpuload 43 %  memoryusage 53.6 %  gpuload 24.22 %  currentclockspeed
2904 MHz`.

Worth naming the pattern: this is the third time one change has needed applying
in two places, because the two tile styles keep their own chip renderers. The
predicate is shared (`isEntityKey`), but the decision to call it is not.

## v1.5.1 — 2026-09-09

### An inherited entity id was invisible, and adding another deleted it

Found in an audit pass over the release, not by anyone hitting it.

The editor's **Specific entities** field was seeded from the scope's *own* list.
While a device or room is inheriting, that list is `undefined` — so the field
showed nothing even though inherited entity ids were live on the tile. And
because the field commits whatever it is showing, adding one entity wrote a list
containing only that one: every inherited id silently gone.

Verified against a running editor rather than argued. Card-wide
`sensors: [temperature, sensor.bordtolva_cpu_load]`, device scope inheriting: the
field showed **no chips**, and picking `sensor.bordtolva_gpu_load` produced
`[temperature, sensor.bordtolva_gpu_load]`. Now it shows `Borðtölva CPU load` and
produces `[temperature, sensor.bordtolva_cpu_load, sensor.bordtolva_gpu_load]`.

This is the same shape as the "Select all" bug fixed in v1.5.0 — a choice with
nothing on screen to represent it, removed by an unrelated action — one layer
down, which is why the first fix did not cover it. The rule now lives in
`namedEntitiesInForce()` and `withNamedEntities()` in `src/sensor-keys.ts` with
six assertions over it, rather than inline in the editor where the first one hid.

Also hardened: `setDevicesHidden()` deduplicates. `hidden_devices` is persisted,
so a repeated id would have lived in config forever with nothing explaining it.
Not reachable from the UI today; the function was simply loose.

### Render cost measured, not assumed

`npm run bench` covers the card's logic — discovery, attention, the cascades —
and found it cheap: 4 ms of discovery for 224 devices, cached so it does not run
on a state push. That was always the part known to be fast. The part nobody had
measured is the DOM, which cannot be measured in Node at all.

`npm run bench:render` drives headless Chrome against a running Home Assistant,
builds the real card with the real `hass`, and times it at increasing fleet
sizes. On 276 real devices:

| devices | tiles | first render | state push |
|---|---|---|---|
| 25 | 25 | 38 ms | 4.6 ms |
| 100 | 100 | 208 ms | 7.9 ms |
| 200 | 200 | 267 ms | 9.9 ms |
| 276 | 276 | 306 ms | **16.4 ms** |

**The finding: cost tracks fleet size, not how much changed.** Every one of those
pushes altered the same 10% of entities. It costs 4.6 ms at 25 devices and 16.4 ms
at 276 — one whole frame — because Lit re-runs every tile's template and its
cascades even where the output is byte-identical and the DOM is left untouched.

That reframes the 2s coalescing window in `shouldUpdate`. It is not amortising a
small constant; it is what keeps a full-frame render off the critical path on a
large fleet. Nothing is being changed on the strength of this — the card is fine
at these sizes and guessing at performance produces complexity nobody needs — but
if it ever does need fixing, the lever is rendering fewer tiles, not making each
one cheaper.

Two notes for anyone rerunning it. Graphs add roughly a quarter to both numbers.
And device *mix* matters as much as count: a run including routers with 90
entities each cost nearly twice the first render of one with the same number of
Shellys, so runs are only comparable with the same discovery settings.

## v1.5.0 — 2026-09-09

### The card says when discovery hid something

Discovery filters twice, and both defaults are right: a built-in integration
deny-list (`netgear`, `mobile_app`, `hassio`, `tplink_router`, `systemmonitor` …)
and `universal_scope`, which keeps devices with a controllable entity or a sensor
carrying a recognised `device_class`. Without them a smart-home dashboard fills
with routers, phones and diagnostics. Shelly mode is narrower still — everything
that is not a Shelly is out.

What was wrong is that all of it was **silent**. A user whose devices were
dropped saw an incomplete card and concluded it was broken, with nothing on
screen pointing at the setting responsible. That was the first question the
project got after launch, and it caught the author out too: a screenshot taken
while building the previous release rendered one tile instead of three, because
`tplink_router` and `hassio` are on the deny list and nothing said so.

A dismissible line at the top of the card now says what was dropped and why:

> ⌕ 165 devices are not shown: 93 by integration, 72 by scope (browser_mod,
> hassio, mobile_app…). **Discovery** in the editor has the settings.

and in Shelly mode:

> ⌕ 270 more devices are in Home Assistant but not on this card — it is in
> Shelly mode. **Discovery** in the editor has the settings.

It is a count and a link, not a fix — the defaults do not change. In the edit
dialog the link jumps to the setting; on a dashboard, where a card cannot open
its own editor, it stays plain text rather than a link that goes nowhere.

Two things the counting had to get right. Attribution is per **device** and only
when nothing of it survived, so a device with entities from two integrations —
one denied, one kept — is not reported as hidden. And the numbers come from the
browser's `hass.entities`, which omits disabled entities; the websocket registry
includes them, and counting those inflated the figure roughly 2.5×, reporting
devices as "hidden by your settings" that are simply disabled in Home Assistant.

`getAllDevices` fills the counts as it filters, through an optional out-param, so
the notice costs no second pass over the registry.

### Pick sensors by entity in the editor, not just in YAML

v1.4.0 let `sensors` and `graph_sensors` name individual entities, which is the
only way to reach a reading with no `device_class` — CPU, memory, free disk. The
editor still offered a pill per device class and nothing else, so the feature was
YAML-only and effectively invisible.

Both pickers now carry a **Specific entities** field beneath the class pills,
using Home Assistant's own entity picker with a plain text field as the fallback.
Under Design at device scope it offers that device's own entities; card-wide it
offers anything, since a named entity only ever draws on the device that owns it.

The two halves cannot clobber each other: the pills read and write the class keys,
the field reads and writes the entity ids, and the same is true of **All** — which
already kept named entities, and now has a visible control that put them there.

**"Which sensors to graph" was hidden behind advanced mode.** It sat in the
*Per-sensor Colors* section, which is advanced-only, while the Graph Type
section's own hint told you it was "below" — pointing at a control most users
could not see. It has moved to Graph Type, where the hint already said it was.

### Naming a sensor adds to the tile's chips instead of replacing them

v1.4.0 let you name entities in `sensors`, and treated a named list as the whole
answer: name one reading and the tile showed that and nothing else. That was the
wrong default. "Which sensors show on the tile" is a general setting people use
on its own, and naming one reading should not silently switch the rest off.

Named entities now lead — in the order named — and the automatic selection fills
whatever slots are left, up to the four-chip cap. Name four and the list is
exactly yours; name one and you get it first, plus three the tile chose.

**Chips label the whole row once any of them is named.** Named chips carried
their name and automatic ones did not, which was fine while a tile had only one
kind. Mixing them put a labelled `memoryusage 50.6 %` beside a bare `34.0 %` —
the worst of both, since the second is unreadable and the mismatch looks like a
fault. Tiles that name nothing are unchanged.

### Show or hide a whole room's devices at once

Expanding a room lists its devices with a switch each, and hiding a dozen of
them meant a dozen clicks. Rooms already had **All · None** for switching the
rooms themselves; their contents now have the same control, and so does the
Favourites row.

It only appears when a room holds more than one device — a two-button control
over a single row is noise.

`hidden_devices` is a card-wide list, so the one thing this must not do is
disturb another room while rewriting one. That bookkeeping is
`setDevicesHidden()` in `src/room-filter.ts` rather than an inline filter at the
call site, with 7 assertions over it — including that showing everything again
removes the key rather than leaving an empty array behind.

### A fixture library for device detection

Detection is the most fragile part of the card and the part most likely to be
wrong on hardware the author has never seen. Both bugs found in it so far came
from looking at real device data, neither from reading the code: a `/^sh/i` rule
that matched every device named "Shelly…", and the BLU Gateway — a mains WiFi
Gen3 unit whose name says Bluetooth — resolving to `ble`. It was exercised by a
handful of hand-written fixtures, which is precisely the set that does not
contain the bugs.

`npm run test:detection` now runs `getDeviceProfile` and `detectShellyGen` over
**215 real registry rows**, harvested from a live instance across 30-odd
integrations and deduplicated to one exemplar per hardware shape — 148 sensors,
25 media, 12 dimmers, 9 plugs, 9 relays, and Shelly generations spread across
Gen1, 2, 3, BLU and unknown.

`npm run fixtures:harvest` regenerates them. The output is committed to a public
repo, so it carries only what detection reads: MACs, IPs and long hex instance
ids are replaced with stable fakes, configuration URLs, identifiers and serial
numbers are dropped, every attribute except `device_class` is dropped, and device
names survive only for `shelly` / `bthome` — the integrations whose detection
reads them. Everything else is named after its model, because a phone is usually
named after a person.

Expected results are a record of what the code does **today**, not a claim that
today's answer is right; a diff means detection changed, and `--bless` re-records
it. Rows carrying a `why` were checked against real hardware, and the suite calls
a change to one a regression rather than a drift.

Proven rather than asserted: reintroducing the original ordering bug — the name
test above `hw_version` — makes the suite fail on the BLU Gateway and print the
reasoning next to it.

### Docs caught up, and two gates so they stay that way

The docs had fallen behind the last few releases in ways the existing checker
could not see:

- **`src/help.ts` told a lie.** The Help section on naming entities said "this is
  YAML for now — the editor's pickers still offer classes only, and a future
  release will let you pick entities there too". That release was the previous
  commit. It now describes where the field actually is.
- **README's Sensor chips and Graphs sections** documented device_class keys as
  the only thing those options take, which stopped being true in v1.4.0.
- **OVERVIEW.md calls itself the full architecture tour** and was missing five
  modules — `sensor-pick`, `sensor-keys`, `room-filter`, `update-policy` and
  `font-options` — every one of them extracted precisely so it could be found
  and tested.
- **CONTRIBUTING** said nothing about the detection fixtures, including the part
  a contributor most needs to know: the expected file records what the code does
  today rather than what is right, and the harvester's scrubbing is thorough but
  not exhaustive.

Two new `check:docs` gates, both proven to fail before being committed:

- every `src/*.ts` must appear in OVERVIEW.md, so a module cannot be extracted
  and then be undiscoverable;
- README and OVERVIEW must both still mention entity ids, which is the half of
  the `sensors` / `graph_sensors` story a doc sweep would most easily drop —
  the class list reads complete on its own.

## v1.4.1 — 2026-09-08

### Switching one room off no longer hides every device that has no room

Devices with no Home Assistant area are grouped under **No Room**, and as far as
the `areas` filter is concerned that bucket is a room like any other — the card
matches on `(d.area ?? '')`, so its key is the empty string.

The editor drew a row for it but left that key out of the list of rooms it knew
about. Two things followed, and both looked like the card losing devices on its
own:

- Switching **any** room off wrote an explicit `areas` list built from the real
  areas only. The empty string could never be in that list, so every unassigned
  device disappeared from the card at the same moment — nothing on screen
  connected the two.
- The No Room row was built from the *filtered* device list, so once those
  devices were filtered out the row vanished with them. The switch that would
  have brought them back was gone, which made it unrecoverable from the UI: the
  only fix was to hand-edit YAML.

The No Room switch also never worked in its own right. Clicking it while
everything was on added the key to a set that lacked it, so the row stayed on
however many times you pressed it.

The rule now lives in one place, `src/room-filter.ts`: the unassigned bucket is
part of the room universe whenever any device is in it, and that is decided from
every discovered device rather than from the filtered view — the old way was
self-referential, since the filter removed the devices that justified the row
that would have restored them.

The Rooms & devices tree is now built from the unfiltered device list generally,
so a room you switch off still shows its contents instead of reading as empty,
and a favourite in a switched-off room no longer disappears from the Favourites
row.

Verified by rendering the editor against a live instance and reading its rows
back: with `areas: ['Kitchen']` the No Room row was **missing** before and is now
present, switched off, still listing its 80 devices. 14 new assertions.

## v1.4.0 — 2026-09-08

### Name the sensors you want, by entity id

`sensors` and `graph_sensors` have only ever held **device_class** keys —
`temperature`, `power`, `battery`. That covers hardware that reports a class and
misses everything else. A Proxmox host, a NAS, a router or a PC reports CPU load,
memory use and free disk with no `device_class` at all, so no key existed that
could name them: they were unreachable from config rather than merely unselected.

Both lists now take an **entity id** anywhere a class key goes, in the same list,
told apart by the dot that every entity id has and no device class does:

```yaml
tile_style: sensor-card
sensors:
  - sensor.bordtolva_cpu_load
  - sensor.bordtolva_memory_use
  - sensor.tp_link_router_cpu_used
graph_sensors:
  - sensor.bordtolva_cpu_load
  - sensor.bordtolva_memory_use
```

A named entity applies only to the device that owns it, so one card-wide list
configures a whole fleet without drawing a CPU chip on all fifty tiles — the
example above gives the PC its readings and the router its own, from one list.
On `sensor-card` the first entity named is also the headline value, and the
order you name them is the order they appear.

A separate `sensor_entities` key was the alternative and was rejected: it would
need its own rung on the Tile ladder, and two lists that can disagree about one
tile is the shape of bug this codebase keeps deleting.

**"Select all" no longer eats your entity ids.** The editor's chip and graph
pickers show one pill per device class, so ticking *All* rewrote the list as
"every class" and silently dropped anything named by id — a choice with no pill
on screen to show it had gone. *All* now keeps them; *None* still clears
everything, because that is what it says.

The editor's pickers still offer classes only — choosing entities there is the
next step. `npm run test:card` gained 26 assertions covering the split, the
ownership rule, the ordering and the select-all merge.

### Sensor tiles show what the device actually reports

A sensor tile chose its headline reading from five hardcoded device classes —
`temperature`, `humidity`, `carbon_dioxide`, `illuminance`, `battery` — and did
not check the value was usable. The chips *below* it, in the same file, already
asked the right question: is this a live number with a unit? Two rules for one
decision, and they disagreed.

So a machine reporting a dozen live figures led with **"unavailable %"**: its
dead battery sensor was the only entity whose class was on the list, so it won.
And CPU, memory and disk — which carry no `device_class` at all — could never be
chosen, so computers, NAS boxes, routers and VM hosts rendered as **"No sensor"**
however many sensors they had. This is what the Proxmox report on Reddit was
about.

Both selections now come from `src/sensor-pick.ts`, so they cannot drift again.
The five classes are a *preference* rather than a filter: a recognised class
wins if the device has one, otherwise the tile leads with whatever the device
does report, and a dead entity never outranks a live one.

Checked against a live 200-device instance rather than asserted: 14 devices that
rendered "No sensor" now lead with a real reading (CPU load, printer ink, power,
drive life), and the only tiles that lost their headline are four whose value
was `unavailable`. Relays that used to lead with their own chip temperature — a
diagnostic value — now lead with power, with the temperature still graphed
beneath.

That fleet check also caught a regression on the way in. Home Assistant files
battery level under `diagnostic`, and for a door sensor, a remote or a phone the
battery is the *only* thing it reports; excluding diagnostics outright blanked
nine working devices. A diagnostic reading is now a documented last resort for
the headline — and only for a priority class, so nothing leads with its signal
strength — while chips still refuse them.

Thirteen new assertions in `npm run test:card`, including the exact
"unavailable battery beats live CPU" case.

**Still to come:** naming the entities you want per tile, rather than relying on
this order. That is the part that lets you build an arbitrary system tile.

### Three duplications removed, and a render decision made testable

An outside review of the source pointed at these; all three were real.

**One font catalogue.** `CDN_FONT_FAMILIES` in the card and `FONT_OPTIONS` in the
editor were two hand-kept lists of the same thirteen families in different
shapes, with a comment in one asking humans to keep it in step with the other —
a rule you have to remember is a bug with a delay on it. Add a font to the
picker, forget the second list, and the option renders while the font never
loads. Both now derive from `src/font-options.ts`, and `npm run check:docs`
fails if a second declaration reappears.

**Editor storage no longer keyed by the card's title.** Saved looks, palettes and
the advanced-mode flag lived under `…:${config.title}` — a display string doing
duty as a storage key, the same mistake `'No Area'` made as a config key. Two
cards called "My home" shared one library; renaming a card orphaned everything
saved under the old name. They are global to the browser now, with the old
title-keyed entry migrated forward on first read.

**`shouldUpdate` is a pure function again.** Seventy lines resolving one boolean
from config state, UI state, input targets, the device cache, entity domains and
a throttle window — untestable where it sat, because it needed a DOM.
`computeUpdateReason()` in `src/update-policy.ts` makes the decision; the element
keeps only the parts that need a browser (starting the coalescing timer,
stamping the clock). Behaviour is unchanged and 17 new assertions pin it,
including one that every key in `LOCAL_RENDER_KEYS` really does force a render —
a new piece of UI state forgotten from that list is the exact failure this was
extracted to make visible.


### The "empty = the tap target" hint would not go away

Under **Input actions**, the entity pickers for *On hold → Dim* and *Double tap →
Toggle* carried a note reading `Empty = the tap target (light.x)`. It was shown
whenever the channel's *tap* target existed, without ever looking at the field it
sat beneath — so it stayed there after you picked an entity, reading as though
the choice had not registered.

It now appears only while that picker is actually empty, which is the one moment
it is telling the truth. The wording says what it means as well: *Optional —
leave empty to use the tap target (…)*, and both fields are labelled optional,
since the previous phrasing left it unclear whether a light had to be chosen for
dimming at all.


### An input row's action button showed two characters of its label

On the adaptive `default` tile, a channel's action button ellipsised down to
almost nothing — `Stokkur` rendered as "S…", `Borðstofu ljós` as "Borð…".

`.input-row-act` carried `min-width: 0`, which let it *shrink* rather than wrap.
The button's `max-width: 60%` was then 60% of a collapsing container, so the
narrower the tile the shorter the label, down to one or two letters. The comment
above that rule has always said the button "drops to its own right-aligned line
when the tile is narrow" — it could not, because shrinking always won.

`flex-shrink: 0` is what actually produces that wrap, and with the button on its
own line the 60% cap is unnecessary. Verified at 560px (button inline, label in
full) and at 340px (button wrapped to its own line, still in full).


### A one-device card can drop the room heading

`show_rooms` now exists card-wide, not only per view.

The Help's "Use the card for a single device" told you to turn off *Group by
room* in Views — and you could not, because with no view configured the renderer
read `!activeView || activeView.show_rooms !== false`, which is unconditionally
true. Following the topic meant inventing a view whose only purpose was to hold
that one switch: exactly the ceremony `devices` was added to remove. So the
feature that made a single-device card possible still left a room heading over
the single tile.

A view's own `show_rooms` still wins, and both default to on, so a config that
sets neither groups by room exactly as before. The switch sits next to *Show the
header* at Design → Global → Header, where the other card-level chrome toggles
already are, and the Help topic now points there.


### The hardware generation comes from the integration, not from the name

`detectShellyGen` read the *display model name* and, when nothing matched,
returned **Gen 1**. So any Shelly whose name did not fit one of the patterns —
including every model released after this code was written — was confidently
reported as first generation.

Home Assistant's Shelly integration writes the answer straight into the device
registry as `hw_version: gen1` / `gen2` / `gen3`. The card now asks that first,
then the `model_id` prefix (`SH`=1, `SN`/`SA`=2, `S3`=3, `S4`=4 — stable
manufacturer codes), then the name, and finally `'other'`, which honestly means
"unknown" rather than asserting Gen 1. On a 283-row Shelly fleet that moves 97%
of devices onto an authoritative source; only BLU/BTHome, which carry neither
field, still rely on the name.

This is not only the badge. `gen` picks the button numbering for `shelly.click`
press replay — Gen1 ids are 1-based, Gen2+ 0-based — so a new device guessed as
Gen 1 replayed presses on the wrong channel. `'other'` is treated as Gen2+
there, which is what anything made in the last several years is.

`hw_version` is only read for devices already established as Shelly, and only
when it matches `gen<n>`: other integrations put arbitrary text in that field
(`esp32`, `RAX50` on this instance), and it must not be mistaken for a
generation.

The name-based "BLU" test sits *below* both authoritative sources, which matters
more than it sounds: a Shelly **BLU Gateway** (`S3GW-1DBT001`, `hw_version:
gen3`) is a mains-powered Gen3 WiFi device that bridges BLU sensors. Its name
contains "BLU" but it is not a BLU device, and checking the name first reported
it as Bluetooth while discarding a perfectly good `gen3`. Real BLU hardware —
the BLU TRV (`SBTR-001AEU`), BLU H&T (`SBHT-003C`) — carries no `hw_version`, so
it falls through to the `SB` prefix or the name and still reports `'ble'`.

The name test also refuses to fire for anything called a **gateway**, because a
gateway bridges Bluetooth rather than being a Bluetooth device. Shelly ships two
whose names say otherwise and which are both mains-powered WiFi units: the BLU
Gateway Gen3 (`S3GW-1DBT001`) and the Bluetooth Gateway (`SNGW-BT01` — `SN`, so
Gen2 hardware, despite being the first of its product line). This function
reports Shelly's hardware generation, not product iteration.

`HADevice` gained `model_id` and `hw_version` to carry this.

## v1.3.0 — 2026-09-06

### The dashboard speaks your language

The card now renders in whatever language Home Assistant reports, falling back
to English. **English and Icelandic** ship; adding a locale is one file, and
`CONTRIBUTING.md` documents it.

Scope is deliberate: the **dashboard** is translated — tiles, chips, the header,
Needs attention, the detail sheet, ~180 strings. The **GUI editor is not**. That
is ~600 strings, most of them explanatory paragraphs rather than labels, and it
would be a manual to maintain in every language. The person configuring a card
chose English in a way the family reading it did not. Nothing about the design
blocks the editor later: its keys go in the same catalogues under an `editor.`
prefix.

`translate()` is pure — language in, string out — so `npm run test:card` gates
catalogue parity in both directions: a key English has and a locale lacks fails,
and so does a key a locale has that English dropped. Placeholders are checked
too, since a translation that loses `{n}` loses the number with it. That gate is
the point — a locale that rots silently is worse than no locale.

Two things this turned up that are worth naming, because both would have shipped
as bugs in every non-English install:

- **`'No Area'` is a config key, not just a label.** The unassigned-devices
  bucket is what `area_styles` and per-room header chips are stored under, and
  the same variable was being used for the heading and the lookup. Translated,
  the card would have looked up a room block that does not exist and silently
  dropped that room's styling. Split into `styleKey` (always English) and
  `label` (localized).
- **A chip's value was being compared against the literal `'Connected'`** to pick
  its ✓/✗ mark. Once the value was localized that comparison could never match
  again. It now compares against the same catalogue string it renders.

Not translated, on purpose: product, unit and protocol names (Shelly, Wi-Fi,
MQTT, dBm, SSID), Home Assistant state strings the card matches on
(`unavailable`), and light effect names HA reports (`Solid`). Translating any of
those changes behaviour rather than language.

### The header describes what you are looking at

**Fix.** The header's stats were computed from every discovered device while
Needs attention and the room grouping used the active view's. On a filtered
view that meant the header reported the fleet — a Displays tab showing nine wall
displays was headed "58/61 online, 3 offline, 608.1 W". It now reads 9/9.

If you have filtered views, their header numbers will change. They were
describing devices that view does not show.

### Putting the card on a dashboard for one device

Three things were in the way, all fixed:

- **`devices`** — a card-wide whitelist, the include that `hidden_devices` was
  always the exclude of. It existed only on a *view* filter, so showing one
  device meant inventing a view whose only job was to name it. Editor: Rooms &
  devices → *Show only these devices* (Advanced). Applied before
  `hidden_devices`, so a device in both stays hidden — an exclusion should not
  be overridable by an inclusion.
- **`show_header`** — turning off the title and the stats left an empty 32px
  bar with nowhere to go. `false` removes the element.
- And with the header fix above, a one-device card reads "1/1 online" rather
  than announcing the whole house over a single tile.

The checklist widget grew a wording parameter on the way: it began life as three
hide-lists, so "3 hidden" was baked in, and a whitelist reusing it would have
said that about the three devices it was *showing*.

### Embedded cards have a real visual editor

Adding a card meant writing YAML. It now opens Home Assistant's own form for
that card type — the same one its Add-card dialog shows — with a **Form / YAML**
switch, and the value carries across when you flip between them.

This was deliberately not done before, for a documented reason: a card editor's
`config-changed` bubbles all the way up to Home Assistant's edit-card dialog,
which reads it as an edit to *our* card and replaces this editor with its own.
Two things fixed that. The editor now comes from the card class's own
`getConfigElement()` rather than `hui-card-element-editor` — the latter is only
the dialog's wrapper around exactly that, and is not even defined outside it —
and the events it does emit are stopped at the panel boundary. Verified: editing
in the form emits nothing past the panel, and the only `config-changed` that
still reaches Home Assistant is this editor saving its own config, as it should.

It works for cards from the Marketplace too, which carry the same `getConfigElement`. A card
that ships no editor falls back to YAML and says so rather than looking broken.

### The card-type list is checked against your Home Assistant

"Start from a card type" offered 22 hardcoded names, which had already drifted:
it was missing `heading`, `todo-list`, `clock`, `statistic`, `humidifier`,
`alarm-panel` and seven more that Home Assistant 2026.8 ships.

Home Assistant exposes no way to enumerate its cards — they are lazily imported,
and the picker that holds the real list is not loaded outside its own dialog.
But asking for a card type triggers that import, and a type that exists ends up
registered while one that does not never appears. So the editor now asks about
every candidate once, when you open Add card, and offers what actually
registered. On this instance that is 36 built-in types instead of 22, with two
speculative names dropped as not real.

The list is therefore a superset to be checked rather than a claim to be
trusted: a name your Home Assistant does not have is simply never offered, so it
only has to keep up, not be right.

### Room cards can sit among the tiles instead of above them

`area_cards` always rendered as a full-width strip over a room's tiles, which
reads as a banner across the room — even though `types.ts` had been calling it
"the 'mixed in among the tiles' placement" for as long as it existed.

`area_card_placement: grid` (Extra cards → Room → **Where in the room**) puts each
card inside the device grid, taking a tile's place, so a camera or a weather card
reads as one more thing in the room. Cards lead the grid rather than trailing it:
a card put in a room is nearly always what you want to see first, and a trailing
card would move every time a device came or went.

In the grid a card's `grid_options.columns` counts **tiles**, not twelfths, and
`'full'` spans the row — the header strip is twelve columns by Home Assistant's
convention, while a room grid is however many columns that room has, and a
`columns: 6` card in a three-column room would otherwise land on half a tile.

Default is `above`, unchanged, and it is card chrome so a view can differ.

### You can see the card you are editing

Adding an embedded card meant writing YAML blind and finding out what it made
only after pressing Add. The editor now draws it as you type, under the YAML.

It renders through the same `hdd-card` the dashboard uses, so it is not an
approximation — including Home Assistant's own error card when the config is
wrong, which is the most useful thing a preview can show. When Look is set to
Match this card the preview is painted in the card's palette too, from one
shared stylesheet, so it cannot disagree with the dashboard. The backdrop is a
checker plate because many cards are translucent and on a flat panel you cannot
tell a transparent background from one that matches by accident.

Updates are debounced, so a keystroke does not rebuild the card.

### Embedded cards can be painted in the card's own look

An embedded card always looked like a Home Assistant card dropped onto the
dashboard — its own near-black background and square corners against your tiles.
`extra_card_style: match` (Extra cards → **Look** → *Match this card*) gives it
the card's tile background, border, radius, text colours, accent and font, so it
sits in the dashboard instead of on top of it.

Nothing is restyled card by card and no card-mod is involved: the palette is
mapped onto the Home Assistant theme variables that every Lovelace card already
reads, and custom properties inherit through shadow roots — so it reaches custom
cards too. A card that hard-codes its own colours keeps them, as it should.

Default is `ha`, unchanged, and it is card chrome so a view can differ.

### Header and footer cards can differ per view

They were card-wide only: with three views, the same header cards showed on all
three. A view can now carry its own `header_cards` / `footer_cards`. Card chrome,
so the ladder is view → card, and a view's list **replaces** the card-wide one
rather than adding to it — which is what makes `[]` a real value, "no header
cards on this view". Appending could not express that.

Unset falls through to the card-wide list, so nothing written before this moves.
In the editor, Extra cards gains an **Applies to** picker; selecting a view shows
the list that actually renders there, and adding, editing or reordering from it
gives that view a list of its own. "Use the card-wide list" clears the override.
Conflicts names the case where every view overrides, since the card-wide list is
then unreachable and editing it does nothing.

### Extra cards can be reordered

Each row has ▲ ▼. Changing the order used to mean deleting a card and adding it
back in the right place.

### Embedded cards go through Home Assistant's own wrapper

An embedded card (`header_cards` / `footer_cards` / `area_cards`) was built with
`createCardElement`, the low-level factory. A real dashboard view uses
`<hui-card>`, the wrapper *above* it — so three things a Lovelace card can
normally do were quietly dropped on the way in. All three now work:

- **`visibility:` conditions are honoured.** State, user and screen-size
  conditions did nothing on an embedded card: the YAML validated and the card
  then always showed. A card hidden by a condition now leaves the strip
  entirely, taking its gap with it, rather than sitting there as a blank slot.
- **`grid_options` place the card.** The strip is a twelve-column grid, so
  `grid_options: {columns: 6}` gives a half-width card and two of them sit side
  by side. Only what *you* wrote is read, never the card element's own default —
  a tile card reports a default of six columns, and honouring that would have
  silently halved every embedded tile in every existing config. No
  `grid_options` still means full width. `rows` becomes a minimum height, since
  this strip grows to its content instead of clipping to a row grid.
- **Preview mode reaches the card**, so an embedded card in the edit dialog can
  render its edit-mode affordances instead of acting live.

`createCardElement` remains the fallback for a Home Assistant old enough not to
define `hui-card`.

## v1.2.0 — 2026-09-04

### Ask before turning a device off

Some loads are expensive to switch off by accident — a freezer, a server, the
router, the heating. `confirm_off` on a device opens a prompt before the card
switches it off. Turning it **on** is never confirmed, so the guard costs
nothing in the safe direction.

Design → the device → **Safety — this device only** → *Ask before turning off*.

It is device-only, with no type/room/view ladder. That is deliberate: two
identical plugs in one room can disagree about it, and arming a whole type or
room would put the prompt in front of you constantly and train you to tap
through it. The check sits in the single call every on/off button already went
through, so it covers every tile style, the per-channel relay rows and the
detail sheet at once — a control drawn by Home Assistant under Native controls
switches the device directly and is outside the card's reach, which the editor
says when both are on.

### The on/off button can be hidden on every style that draws one

It was hideable on the Power style only. The default adaptive tile and the
Light style drew it unconditionally, so on those it was the one control the
editor could not reach. Both now carry the same `toggle` element, at every rung
of the tile ladder.

### Graphs over a range longer than a day read the wrong day

`graph_hours: 115` drew nothing while the same sensor's detail sheet — which
asks for 24h — drew fine. Two causes, both real:

- **The raw-history fetch never sent `end_time`.** Home Assistant answers
  `history/period/<start>` with *one day starting at start*, so every range
  over 24h read the OLDEST day of the window rather than the newest. A 115h
  graph was showing the slice from 115h ago to 91h ago; a sensor added today
  did not exist then, so it came back empty. Long ranges now send `end_time`,
  and a sensor added an hour ago returns 22 states over 115h instead of none.
- **A young entity has no hourly statistics to draw.** Beyond 48h the card asks
  for hourly rows, and an entity created an hour or two ago has at most one —
  not enough for a line. Its 5-minute rows cover the same span at the same
  cost, so those are tried before falling back to raw history.

Also: a series too short to draw is retried after 30 seconds rather than five
minutes, and the row reads "no history yet", so a sensor added moments ago
fills itself in instead of looking broken. A series that draws keeps the
five-minute cache and a long range keeps its thirty.

### Fixes from the v1.1.0 audit

Seventeen confirmed findings from a review of everything since v1.1.0:

- **A hand-written scalar no longer takes the card down.** `gauge_gradients`
  and `radio_stations` expect lists; a string or an object where one belongs
  threw inside render. Both are now ignored when unusable.
- **Gauge arcs wear their gradient correctly.** The gradient was resolved
  against the *drawn* part of the arc, so every arc ran the full colour range
  and its tip was always the last stop — a cold reading showed a red tip under
  a blue label. It now spans the ring, so the arc's colour at the tip is the
  label's colour.
- **A pinned layout keeps its media controls.** Media players stopped being
  "delegated" in this release; a layout saved before that named only the old
  block and silently lost its controls. `migrateConfig` inserts the new
  `media_controls` block wherever the old one is named, at every rung.
- **Borrowed readings stay the lender's.** Only the online check skipped
  `extra_sensors`; faults, alarms, battery, updates and every room and fleet
  total counted them too — a borrowed BLU battery at 15% put a mains-powered
  Wall Display in Needs attention, and a borrowed power sensor was summed
  twice. One rule now, `isOwn`, used by every reader that judges the device or
  adds up a room.
- **The colour wheel keeps transparency.** Tile and room backgrounds are rgba
  tints; the wheel opened on black and the first touch wrote an opaque colour,
  losing the tint for good. It now reads rgba and short hex, carries the alpha
  through on an Opacity slider, and says so when a value is `transparent` or a
  CSS variable rather than pretending it is black.
- **A relay's gauge no longer reads as overheating.** The temperature ring's
  −10…40 °C range is a room range, but on a relay the only temperature is its
  own board at 45–65 °C, which pegged the arc full red. A reading now knows
  whether it came from a diagnostic entity and takes the 0–100 range if so.
- **Channel-numbered input actions are editable.** An action written in YAML
  under its channel number could be neither changed nor cleared: the editor
  read that key but always wrote the entity-id one, leaving a stale entry
  behind a new shadowing one.
- **No empty band under light, climate and cover tiles.** The new Sensor
  graphs element rendered its padded wrapper even with graphs off, which is
  the default.
- **Device-only settings count as customisation.** A tile photo, animated
  icons, borrowed sensors and input actions were invisible to the "n set
  here" badge, the scope tree, the Changes panel and Reset all.
- **One colour per sensor class.** A class shown as a gauge gradient had no
  sparkline colour control at all, and its line fell back to the palette while
  the arc above it ran the gradient; the line now takes the middle of the
  gradient, and the editor's row is labelled for both. The row's preview also
  used a different resolver from the tile, so power previewed the wrong colour.
- **The Rainbow icon cycles again.** Its glow and its hue rotation were
  different filter functions, which CSS interpolates discretely, so the card's
  copy never cycled while the editor's did.
- **The entity-search scope is per device.** Choosing "This device's entities"
  on one device narrowed the picker on every device opened afterwards, hiding
  the lights an i4 exists to control.
- **A borrowed sensor that reports late shows up.** One whose state arrived
  after the first render stayed missing until an unrelated rebuild.
- **Chips and gauge agree.** The chips took the first temperature sensor while
  the gauge preferred a primary one, so one tile could show two temperatures.
- **`dim` on a double tap is rejected.** It type-checks no more, and a
  hand-written one is named in the Conflicts panel instead of silently doing
  nothing.
- **One definition of "has a control of its own"**, so a device whose only
  control is a vacuum or a siren is no longer treated as input-only.
- **Input rows stop re-detecting the device profile** once per row per render,
  which bypassed the card's profile cache.

### Inputs that do something

- **Replay the press.** `input_actions[...].action: press` fires the same
  `shelly.click` event the wall button does (device_id, button number, click
  type), so automations with a Shelly device trigger run unchanged instead of
  being re-wired inside the card. Hold and double tap replay long and double
  pushes. The button number is read from the entity registry, so renamed inputs
  still map correctly; `channel:` overrides it.
- **Buttons and switches are told apart.** An input channel is a `button`
  (momentary, reports presses) or a `switch` (steady, reports its position); the
  row's status reads "single push · 2m ago" or On/Off instead of a dash.
- **Paired outputs toggle by default.** An input wired to a relay on its own
  device (a 1PM's Input 0 → Switch 0, a dimmer's up/down pair) toggles that
  output with no configuration. Input-only hardware gets no default.
- **Unbound rows open more-info** — the press history for a button, the state
  log for a switch — instead of doing nothing.
- **Hold-to-dim shows its ramp** — the key reads ▲ 62% while it climbs, with a
  pulsing ring, and clears on release.
- **Rows wrap on narrow tiles** so the action button and dropdown chip drop to
  their own line instead of cramming into the corner.
- **Dropdown chips name themselves** — "Preset: Boot master on" rather than the
  bare option; `select_chip.label` still overrides.

### The card's own media control

- **`media_controls` block.** A Wall Display's radio, a receiver, any
  `media_player`: a state pill, what is playing (the station name on the
  display), play/pause, stop, previous/next, a volume slider, a station
  dropdown and a ☰ button into Home Assistant's Browse media dialog. Draws only
  what the entity's `supported_features` declares. On by default for the
  media and wall_display profiles, and available on the Blocks canvas for any
  device that has a media player. Media players no longer count as
  "delegated" — Native controls is now only for locks, fans, vacuums and the
  rest of the long tail.
- **Station dropdown.** Lists what the player itself offers, read through
  Home Assistant's browse-media API one folder deep — a Wall Display's radio
  favourites (star a station on the display and it appears), a receiver's
  presets — and starts one with `play_media`. Plus the card's own streams:
  `radio_stations`, name + stream URL rows under Global → Tiles → Radio
  stations, or per device in `device_styles[id].radio_stations`.

### Borrowed readings

- **`extra_sensors`** — show sensor entities from another device on this tile
  as if it reported them: a BLU H&T's temperature and humidity on a Wall
  Display XL, which only has a light sensor. Merged at discovery, so the chips,
  graphs, gauge rings, sensor card and detail sheet (marked "from <device>")
  all see them, while the lender keeps showing them too. Borrowed entities
  never count toward the device's online state. Editor: Design → the device →
  Extra sensors, with the entity picker.

### Graphs

- **The gauge follows the device.** `power_monitor_variant: gauge` used to
  hard-code four electrical rings (W/V/A/°C), so a Wall Display or BLU H&T got a
  lone temperature arc and no humidity. It now draws one ring per sensor class
  the device reports — power, voltage, current, temperature, humidity,
  illuminance, CO₂, battery — up to four, with sensible default ranges
  (temperature −10…40 °C rather than 0…100) and the graph palette's colours.
  Environmental rings stay lit when the relay is off.
- **Gauge arcs can be gradients.** A ring runs 2–3 colours along its sweep,
  empty end to full end, so temperature climbs blue → yellow → red, humidity
  dry → wet, battery red → green; the value label wears the colour at the
  reading. `graph_style.gauge_gradients[key]`; the Graphs tab's "Gauge ring
  colours" shows each class as a Flat / Gradient choice over a preview bar,
  with the stop pickers laid out under the bar at the range values they sit
  at (−10 °C · 15 °C · 40 °C) and a + mid / − mid switch between two and
  three stops. Illuminance runs dusk-grey → yellow → white. Value
  label now sits centred just under the crown of its own arc — outer arc, its
  value, middle arc, its value — instead of piling onto the two arc ends.
- **The sensor card graphs every selected sensor**, primary first, instead of
  only the primary one — and its own "Sparkline graphs" element is the switch.
  It no longer also waits on Show graphs, which defaults off and left a card
  whose whole point is history without one.
- **The detail sheet always has its history tabs.** It used to go blank when
  tiles had Show graphs off.
- **One rule for where graphs show.** Show graphs governs the sensor rows on
  every tile style: the block tile's graph block, the rows under all five
  power-monitor variants, and a new "Sensor graphs" element on Light control,
  Climate and Cover (a dimmer on Light control gets the same power/temperature
  rows it gets on the default tile). Number and Table no longer draw power
  twice / drop the other sensors — every variant with its own power spark skips
  only power. The power-monitor "Graphs" element now hides the sensor rows as
  well as the spark, so it is no longer a dead toggle on Gauge and Compact.

### Eighteen new animated icons

Drawn for the devices a Shelly house actually has: **Flicker / Scanline /
Wake** screens for the Wall Displays; **Oven**, **Washer**, **Tumble** and
**Dishes** for the appliance relays; **Floor heat** and **Radiator** for the
heating groups; a turning **Valve**; a **Smoke detector** whose LED blinks
green at rest and red fast in alarm; a **Camera** with a REC dot; **LED strip**
(chasing) and **Rainbow** (hue-cycling) for WLED and RGBW; a **Plug** with a
spark; a **Garage** door rolling up and down; a pulsing **Bluetooth** mark for
BLU sensors; a **Router** with blinking activity LEDs; and a **PC** with a
breathing power LED and activity bars. All honour the speed and size
multipliers.

### Leftovers from the Design move

An audit of the editor after Card & Theme, Device styling, Header and Rooms
styling were folded into Design found four orphaned features and a pile of
dead code. The features were rewired, the rest removed:

- **Save this look as a style** at device and type scope — the writer had
  survived (`custom_styles` could be listed and deleted but never created).
- **Install** button on the detail sheet's firmware row — the `update.install`
  call existed, nothing showed it.
- **Position slider** on the cover tile (element `position_slider`, for covers
  that report a position) — `cover.set_cover_position` existed, nothing used it.
- **Transparency at every level.** The room's "Tile opacity" slider had been
  writing a key nothing read; it now overrides the card-wide tile
  transparency for that room. New alongside it: **Room block opacity**
  (`area_styles[name].bgOpacity`), so card, room and tile can each be made
  translucent independently.
- **Every config key has a control again.** A key-by-key check found
  fourteen keys the card rendered but no control wrote since the merge.
  Global Tiles: the card-wide **ON/OFF button shape / variant / size** and the
  **power bar** (on/off + full scale). Room chrome: **tile text colour**,
  **border colour** and **style**, **shadow**, header **gradient direction**,
  **font weight** and **font style**. Views: per-view **device sort** (the
  key existed but the card never read it — it now beats the card-wide sort
  while that view is showing). Graphs:
  **bar corner radius** and the **fallback line colour**. Chips & metrics: the
  detail sheet's **entity list** toggle. Three room keys that were documented
  but never rendered now render: `headerTextColor` (as a fallback for
  `textColor`), `fontStyle` and `boxShadow`.
- Removed: ~70 editor CSS rules (the slide-in device panel, the rooms styling
  accordion, the transparency preview, the drag-list block editor), a dozen
  card CSS rules from older tile layouts, three dead state fields, and a stale
  tab id.

### Editor

- **Every colour control opens the editor's own colour wheel** — a
  hue/saturation disc, a brightness slider, a hex field and the graph palette
  as presets — instead of the browser's colour dialog, which on a phone is a
  full-screen detour with no sense of the card's palette. Theme colours, room
  chrome, tile colours, header colours, the gauge gradient stops and the
  sparkline colours all use it; picks apply live.
- **Animated icons are back at device scope.** The tile's ON/OFF header icon
  and speed (`tile_icon`, `tile_icon_off`, `tile_icon_speed`) and, under
  Advanced, the per-switch icons (`entity_animations`) had the same fate: the
  icon popover survived the panel's retirement, nothing called it. Design → the
  device → Animated icons. New alongside: a **size** multiplier
  (`tile_icon_size`, per-entity `size`) next to the speed one, and both sliders
  are labelled with what they do.
- **Tile photo is back at device scope.** The per-device backdrop
  (`device_styles[id].bg_image`) lost its uploader when the Device styling
  panel was retired — Shelly Cloud import could still write it, the editor
  could not. Design → the device → Tile photo, with the same upload / URL /
  fit picker the room backdrop uses.
- **Input actions get Home Assistant's entity picker** — search by name, room
  or entity id, scoped to the device's own entities or everything, with the
  chosen targets shown as removable chips. Each channel is a card with the action
  in its header and a labelled grid beneath it.
- **Larger helper text** throughout the Design tab and Controls; the live tile
  preview under the style picker is gone (the edit dialog's preview does that
  job).

### Internal: three resolvers and two mappings that existed twice

No behaviour change, but the kind of duplication that produced the bugs in this
release.
`radio_stations` and a view's `sort_by` were resolved inline at their call
sites rather than in `cascade.ts`, where every other ladder lives; both are now
`cascade.radioStations()` and `cascade.sortBy()`. Discovery and
`attachExtraSensors` each built an entity from a registry row with their own
copy of the same eight-field mapping — one `toEntity()` now, so a borrowed
entity cannot quietly lack a field an owned one has. `InputChannel.isButton`
was a second spelling of `kind === 'button'`, set independently at two
construction sites, and is gone. The editor's pill row is one `_pills()`
helper, and the device-sort options are one list instead of two that could
drift apart.

## v1.1.0 — 2026-09-02

The editor-redesign release: 55 commits since v1.0.0.

### The Design tab (scope-first editor)

- **One styling tab.** Design replaces the Card & Theme, Device styling and
  Header tabs: pick a scope — Global, a view, a room, a device type, or one
  device — and the same control list redraws for that layer. Every row names
  where its value comes from, with a reset back to inheriting.
- **Three family ladders** (`cascade.ts`, pure and tested) instead of five
  ragged ones: Tile (device → type → room → view → card), Container
  (room → view → card), Card chrome (view → card).
- **◆ n changes** — a panel listing everything the config sets away from the
  default look, each entry clearable in place; plus a **Saved looks** shelf so
  custom styles and presets have a home again.
- **Room chrome** — a room scope carries its ladder-less extras (backdrop
  photo, tile gap, room-block and header colours, per-room header chips,
  ON/OFF button shapes) in a dedicated block.
- **Honest surfaces** — the Blocks drag canvas only appears when the scope's
  effective style is the adaptive one; otherwise a notice names the style in
  force and points at its Elements.
- **Tap-to-edit** — tapping a device tile in the edit dialog's live preview
  jumps straight to that device's scope in Design. Controls on the tile stay
  live for testing; outside the editor a tap opens the detail sheet as always.

### Tiles & themes

- **Chips in the name row** — a new opt-in element on the power-monitor and
  sensor-card styles moves the secondary readings up beside the device name.
  Elements can now declare a default of hidden (`def: false`).
- **Follow HA** theme — every colour taken live from the active Home Assistant
  theme, light/dark included; plus per-view and per-room themes, and a
  `shelly_blue` preset modeled on the Shelly Control app.
- **Import from Shelly Cloud** — pull your cloud room photos and official
  product images straight into the card (the auth key never touches the config).
- Power-monitor tiles lead with the on/off button; collapse/expand-all for
  rooms; clickable room-header chips with per-device drill-downs.

### Graphs

- Every sparkline now **ends at the live sensor reading**, so the graph label
  always agrees with the tile's chips. The live point is deliberately excluded
  from auto-scaling and the peak/min dots — a kettle switching on no longer
  flattens 24 hours of history.

### Fixes & hardening

- A twelve-finding adversarial review of the new editor code, all confirmed
  findings fixed — including element toggles that couldn't override an
  inherited value, a Design jump that landed on a collapsed section, and
  fleet-wide SVG rewrites on every render.
- Global element toggles now land where the card actually reads them
  (`style_presets[<style>].elements`); stray top-level `elements` keys are
  migrated automatically.
- Header overflow wraps instead of clipping; readable native dropdowns;
  restored `AreaStyle.bgColor`; per-device tile photos win over the room
  photo's glass scrim.

### Docs

- README, OVERVIEW, the generated guide, the reference JSON and the offline
  designers all resynced to the shipped card, and `npm run check:docs` gained
  gates for the drift classes that slipped through.

Note: the pre-release checkpoint tag `v2.1.0-full-controls` (commit `20c83ce`)
was removed — it predated this versioning scheme and would have confused
the Marketplace's version ordering.

## v1.0.0 — 2026-08-23

First public release. Auto-discovering device dashboard for Shelly (and, in
universal mode, any Home Assistant device): per-device tiles with live
controls, sensor chips, sparkline history, an expandable detail sheet, eight
colour themes, animated status icons, views, favourites, needs-attention
summaries, and a full visual editor.
