import { css } from 'lit';

/**
 * `extra_card_style: 'match'` — paint embedded Lovelace cards in this card's
 * palette instead of Home Assistant's theme.
 *
 * Nothing is restyled by hand and no card-mod is involved: the palette is mapped
 * onto the Home Assistant theme variables every Lovelace card already reads, and
 * custom properties inherit through shadow roots, so it reaches custom cards too.
 * A card that hard-codes its own colours still wins, as it should.
 *
 * Its own stylesheet rather than a block inside `mainCss` because the EDITOR's
 * live preview needs the identical mapping, and the one thing worse than no
 * preview is a preview that disagrees with the card. The editor supplies the
 * `--sc-*` values itself, since its shadow root has none of them.
 */
export const extraCardMatchCss = css`
    .xc-match {
      --ha-card-background:      var(--sc-tile-bg);
      --card-background-color:   var(--sc-tile-bg);
      --ha-card-border-radius:   var(--tile-radius);
      --ha-card-border-color:    var(--sc-tile-border);
      --ha-card-border-width:    var(--sc-tile-border-width);
      --ha-card-box-shadow:      var(--sc-tile-shadow);
      --primary-text-color:      var(--sc-text-primary);
      --secondary-text-color:    var(--sc-text-secondary);
      --disabled-text-color:     var(--sc-text-muted);
      --divider-color:           var(--sc-tile-border);
      --primary-color:           var(--sc-accent);
      --accent-color:            var(--sc-accent);
      --state-icon-color:        var(--sc-accent);
      --state-active-color:      var(--sc-accent);
      --paper-item-icon-color:   var(--sc-text-secondary);
      --ha-card-header-color:    var(--sc-text-primary);
      --mdc-theme-primary:       var(--sc-accent);
      font-family: var(--sc-font-family, inherit);
    }
`;

export const mainCss = css`
:host {
      /* Fill the container width. Without this the element is display:inline and
         collapses to its content width — fine inside a grid cell that constrains
         it, but in the card-editor preview pane (no width constraint) it left a
         black gap to the right. */
      display: block;
      --sc-accent:          #c98a63;
      --sc-accent-glow:     rgba(201,138,99,0.30);
      --sc-graph-line:      var(--sc-accent);
      --tile-radius:        12px;
      --tile-gap:           10px;
      --sc-header-bg:       linear-gradient(135deg,#241f1b 0%,#33291f 100%);
      --sc-header-orb2:     #c98a63;
      --sc-header-text:     #f3ece3;
      --sc-online-color:    #93b384;
      --sc-online-bg:       rgba(147,179,132,0.18);
      --sc-online-border:   rgba(147,179,132,0.28);
      --sc-online-glow:     rgba(147,179,132,0.35);
      --sc-power-color:     #dba25c;
      --sc-offline-dot:     #d47f62;
      --sc-tile-bg:         rgba(255,244,232,0.035);
      --sc-tile-bg-image:   none;
      --sc-tile-bg-image-sz:cover;
      --sc-tile-border:     rgba(255,244,232,0.08);
      --sc-tile-hover-bg:   rgba(255,244,232,0.06);
      --sc-tile-hover-shad: rgba(0,0,0,0.35);
      --sc-tile-exp-bg:     rgba(255,244,232,0.05);
      --sc-sensor-bg:       rgba(255,244,232,0.045);
      --sc-text-primary:    #ece5dc;
      --sc-text-secondary:  #b3a596;
      --sc-text-muted:      #7e7265;
      --sc-text-value:      #f5efe7;
      /* Derived from the themed text tiers, not a fixed beige: a constant read
         as light-on-white under the Follow-HA light theme (the V/A strip). */
      --sc-text-detail:     color-mix(in srgb, var(--sc-text-primary) 70%, var(--sc-text-secondary));
      --sc-tog-off-bg:      rgba(255,255,255,0.08);
      --sc-tog-off-border:  rgba(255,255,255,0.10);
      --sc-update-color:    #f59e0b;
      --sc-update-glow:     rgba(245,158,11,0.40);
      --sc-font-family:     var(--ha-font-family-body, var(--mdc-typography-font-family, Roboto, system-ui, sans-serif));
      --sc-text-transform:  uppercase;
      --sc-text-scale:      1;
      /* Type scale — every tile font size derives from these four steps */
      --fs-xs: calc(var(--sc-text-scale, 1) * 0.72em);
      --fs-sm: calc(var(--sc-text-scale, 1) * 0.82em);
      --fs-md: calc(var(--sc-text-scale, 1) * 0.95em);
      --fs-lg: calc(var(--sc-text-scale, 1) * 1.2em);
      --sc-card-bg:         var(--ha-card-background, var(--card-background-color, #1e1a17));
      --sc-card-bg-image:   none;
      --sc-card-bg-image-sz:cover;
      --sc-tile-bg-opacity:      1;
      --sc-header-opacity:       1;
      --sc-header-orb-opacity:   0.5;
      --sc-header-radius:        0px;
      --sc-header-padding:       16px;
      --sc-header-title-size:    1.1em;
      --sc-header-icon:          '⚡';
      --sc-header-border-width:  0px;
      --sc-header-border-color:  transparent;
      --sc-tile-border-width:    1px;
      --sc-tile-shadow:          none;
      --sc-card-radius:          var(--ha-card-border-radius, 12px);
      --sc-area-header-color:    var(--sc-accent);
      --sc-hover-bg:             rgba(255,255,255,0.12);
      --sc-focus-ring:           var(--sc-accent);
    }


    ha-card {
      overflow-x: hidden; overflow-y: visible;
      background: var(--sc-card-bg-image) center / var(--sc-card-bg-image-sz) no-repeat, var(--sc-card-bg);
      container-type: inline-size; container-name: ha-dash;
      font-family: var(--sc-font-family);
      border-radius: var(--sc-card-radius);
    }


    /* Unified keyboard-focus ring for every interactive element inside the card */
    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    [role="button"]:focus-visible {
      outline: 2px solid var(--sc-focus-ring);
      outline-offset: 2px;
    }


    /* flex-wrap matters more than it looks: .dash-stats is flex-shrink:0 with
       nowrap chips, and this row is overflow:hidden for the blurred orbs. With a
       long header_chips list (11 is a real config) the stats row alone exceeds the
       card, and anything after it — the collapse button, the cloud chips — was
       silently clipped off the right edge rather than pushed to a second line. */
    .dash-header {
      position: relative; display: flex; align-items: center; gap:10px;
      flex-wrap: wrap; row-gap: 8px;
      padding: var(--sc-header-padding, 16px) 18px; overflow: hidden;
      border-radius: var(--sc-header-radius, 0px);
      border-bottom: var(--sc-header-border-width, 0px) solid var(--sc-header-border-color, transparent);
    }

    .dash-header-bg {
      position: absolute; inset: 0; background: var(--sc-header-bg);
      opacity: var(--sc-header-opacity, 1); pointer-events: none; z-index: 0;
    }

    .dash-stats { margin-right: auto; }

    .dash-header::before,.dash-header::after {
      content:''; position:absolute; border-radius:50%; filter:blur(40px);
      opacity: var(--sc-header-orb-opacity, 0.5);
      animation: drift 8s ease-in-out infinite alternate;
    }

    .dash-header::before { width:120px;height:120px; background:var(--sc-accent); top:-40px;left:-20px; }

    .dash-header::after  { width:100px;height:100px; background:var(--sc-header-orb2); bottom:-30px;right:20px; animation-delay:-4s; }

    @keyframes drift { from{transform:translate(0,0) scale(1)} to{transform:translate(15px,8px) scale(1.15)} }

    @media (prefers-reduced-motion: reduce) {
      .dash-header::before, .dash-header::after { animation: none; }
    }


    .dash-title {
      font-size: var(--sc-header-title-size, 1.1em); font-weight:800; color:var(--sc-header-text);
      letter-spacing:0.02em; position:relative; z-index:1;
      display:flex; align-items:center; gap:8px;
    }

    .dash-title::before { content: var(--sc-header-icon, '⚡'); }


    /* Wraps for the same reason: 11 nowrap chips are wider than the card in a
       sections-view column, and flex-shrink:0 means they cannot give any of it
       back. Without this the chips past the edge are simply not rendered to the
       user, with nothing to indicate they were dropped. */
    .dash-stats { display:flex; gap:8px; align-items:center; position:relative; z-index:1; flex-shrink:0; flex-wrap:wrap; }

    .stat { font-size:0.78em; padding:3px 10px; border-radius:20px; font-weight:600; backdrop-filter:blur(4px); cursor:pointer; transition:all .15s; white-space:nowrap; }

    .stat:hover { opacity:.8; }

    .stat.active { filter:brightness(1.3); box-shadow:0 0 8px currentColor; }

    .stat.online   { background:var(--sc-online-bg);  color:var(--sc-online-color); border:1px solid var(--sc-online-border); }

    .stat.metric   { background:rgba(255,255,255,.07); color:var(--sc-text-secondary); border:1px solid rgba(255,255,255,.12); }

    .stat.updates-count { background:rgba(245,158,11,.18); color:var(--sc-update-color); border:1px solid rgba(245,158,11,.3); }

    .stat.power    { background:color-mix(in srgb,var(--sc-accent) 20%,transparent); color:var(--sc-power-color); border:1px solid color-mix(in srgb,var(--sc-accent) 30%,transparent); }

    .stat.offline-count { background:rgba(75,85,99,.25); color:var(--sc-text-secondary); border:1px solid rgba(75,85,99,.35); }

    .stat.alerts-count  { background:rgba(239,68,68,.2); color:#fca5a5; border:1px solid rgba(239,68,68,.3); animation:blink 2s step-end infinite; }

    /* Scoped header stat chip color overrides */
    .dash-header .stat.online       { color:var(--sc-hstat-online, var(--sc-online-color)); background:color-mix(in srgb,var(--sc-hstat-online, var(--sc-online-color)) 18%,transparent); border-color:color-mix(in srgb,var(--sc-hstat-online, var(--sc-online-color)) 30%,transparent); }

    .dash-header .stat.power        { color:var(--sc-hstat-power, var(--sc-power-color)); }

    .dash-header .stat.offline-count { color:var(--sc-hstat-offline, #9ca3af); }


    /* ── Cloud status chips ── */
    /* Collapse/expand every room. Sits in the body directly above the first room
       rather than in the card header: it acts on the rooms, so it belongs next to
       them, and the header is the one row on the card that is already contested.
       Right-aligned to the room blocks' own edge — the 10px matches
       .area-section's horizontal margin so the two line up. */
    .rooms-toolbar { display:flex; justify-content:flex-end; margin:2px 10px 0; }
    .collapse-all {
      display:inline-flex; align-items:center; gap:5px;
      font-family:inherit; font-size:0.72em; font-weight:700;
      padding:3px 10px; border-radius:20px; cursor:pointer;
      color:var(--sc-text-secondary, #9ca3af);
      background:var(--sc-tile-bg, rgba(255,255,255,0.04));
      border:1px solid var(--sc-tile-border, rgba(255,255,255,0.08));
      transition:all .15s;
    }
    .collapse-all:hover { color:var(--sc-text-primary, #e5e7eb); border-color:var(--sc-accent); }
    .collapse-all:focus-visible { outline:2px solid var(--sc-accent); outline-offset:2px; }
    .ca-chev { font-size:.85em; line-height:1; display:inline-block; transition:transform .25s; }
    .ca-chev.open { transform:rotate(180deg); }

    .cloud-chips { display:flex; gap:5px; align-items:center; position:relative; z-index:1; flex-shrink:0; }

    .cloud-chip { font-size:0.72em; font-weight:700; padding:3px 10px; border-radius:20px; backdrop-filter:blur(4px); cursor:pointer; transition:all .15s; white-space:nowrap; }

    .cloud-chip:hover { opacity:.8; }

    .cloud-chip.cloud-on    { background:rgba(74,222,128,.18); color:var(--sc-online-color); border:1px solid rgba(74,222,128,.3); }

    .cloud-chip.cloud-off   { background:rgba(239,68,68,.18);  color:#f87171; border:1px solid rgba(239,68,68,.3); }

    .cloud-chip.cloud-unavail { background:rgba(107,114,128,.2); color:var(--sc-text-secondary); border:1px solid rgba(107,114,128,.3); }

    .cloud-chip.active { filter:brightness(1.3); box-shadow:0 0 8px currentColor; }


    /* ── Cloud detail panel ── */
    .cloud-detail { padding:12px 18px 14px; background:rgba(0,0,0,.3); border-bottom:1px solid rgba(255,255,255,.06); animation:slide-in .15s ease; }

    .cloud-detail-hdr { font-size:.7em; font-weight:700; text-transform:uppercase; letter-spacing:.06em; margin-bottom:10px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,.08); }

    .cloud-detail-hdr.cloud-on    { color:var(--sc-online-color); }

    .cloud-detail-hdr.cloud-off   { color:#f87171; }

    .cloud-detail-hdr.cloud-unavail { color:var(--sc-text-secondary); }

    .cloud-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:4px 16px; }

    .cloud-item { font-size:.82em; color:var(--sc-text-secondary); padding:3px 0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

    /* Header chip drill-down: devices ranked high→low by the chip's metric */
    .metric-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:2px 20px; }

    .metric-row { display:flex; align-items:baseline; justify-content:space-between; gap:10px; padding:3px 0; min-width:0; border-bottom:1px solid rgba(255,255,255,.04); }

    .metric-name { font-size:.82em; color:var(--sc-text-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }

    .metric-val { font-size:.82em; font-weight:600; color:var(--sc-text-primary); font-variant-numeric:tabular-nums; flex-shrink:0; }


    /* ── View tabs ──────────────────────────────── */
    .view-tabs {
      display: flex; gap: 4px; padding: 8px 12px 4px; overflow-x: auto;
      border-bottom: 1px solid var(--sc-tile-border);
      scrollbar-width: thin;
    }
    .view-tab {
      flex-shrink: 0; display: flex; align-items: center; gap: 6px;
      padding: 6px 14px; border-radius: 18px;
      background: rgba(255, 255, 255, .04); border: 1px solid transparent;
      color: var(--sc-text-secondary); font-size: .85em; font-weight: 600;
      cursor: pointer; transition: all .15s;
      font-family: inherit;
    }
    .view-tab:hover { background: rgba(255, 255, 255, .08); color: var(--sc-text-primary); }
    .view-tab.active {
      background: color-mix(in srgb, var(--sc-accent) 16%, transparent);
      border-color: color-mix(in srgb, var(--sc-accent) 32%, transparent);
      color: var(--sc-accent);
    }
    .view-tab-icon { --mdc-icon-size: 16px; width: 16px; height: 16px; }

    .dash-body { padding:0 0 8px; }

    /* ── Glance layout ────────────────────────────────────────────────────────
       Sized in container units off the card's own width, so the number fills a
       4-inch wall panel and a 10-inch one alike without a breakpoint. Amber and
       teal are fixed rather than themed: on this layout the colour IS the
       reading, and it has to mean the same thing on every panel in the house. */
    .glance {
      container-type:inline-size; display:flex; flex-direction:column; gap:clamp(6px,2cqw,18px);
      padding:clamp(8px,2.6cqw,24px);
      --glance-warn:var(--hdd-glance-warn,#f5a623); --glance-clear:var(--hdd-glance-clear,#38d9c0);
    }
    .glance-status {
      display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center;
      gap:clamp(2px,.8cqw,8px); padding:clamp(8px,2.6cqw,28px) clamp(8px,3cqw,20px);
      border-radius:clamp(10px,3cqw,22px); user-select:none; outline:none;
      color:var(--glance-c); border:2px solid color-mix(in srgb,var(--glance-c) 45%,transparent);
      background:color-mix(in srgb,var(--glance-c) 9%,transparent);
    }
    .glance-status.warn { --glance-c:var(--glance-warn); }
    .glance-status.clear { --glance-c:var(--glance-clear); }
    .glance-status.tappable { cursor:pointer; }
    .glance-status.tappable:active { background:color-mix(in srgb,var(--glance-c) 18%,transparent); }
    .glance-status:focus-visible { box-shadow:0 0 0 3px color-mix(in srgb,var(--glance-c) 55%,transparent); }
    .glance-num {
      font-family:'DM Mono',ui-monospace,monospace; font-weight:500; line-height:.9;
      font-size:clamp(64px,23cqw,240px); font-variant-numeric:tabular-nums;
    }
    .glance-lbl { font-size:clamp(18px,5.6cqw,40px); font-weight:700; letter-spacing:.01em; }
    .glance-kinds { font-size:clamp(14px,3.8cqw,26px); color:var(--sc-text-secondary); font-weight:600; }
    .glance-rooms { display:grid; grid-template-columns:repeat(auto-fill,minmax(clamp(120px,44cqw,220px),1fr)); gap:clamp(5px,1.5cqw,12px); }
    .glance-room {
      display:flex; align-items:center; justify-content:space-between; gap:8px;
      min-height:clamp(44px,10.5cqw,76px); padding:0 clamp(10px,3.4cqw,22px);
      border-radius:clamp(8px,2.4cqw,16px); border:1px solid var(--sc-tile-border);
      background:var(--sc-tile-bg); color:var(--sc-text-secondary);
    }
    .glance-room.on {
      color:var(--sc-text-primary);
      border-color:color-mix(in srgb,var(--glance-clear) 55%,transparent);
      background:color-mix(in srgb,var(--glance-clear) 12%,transparent);
    }
    .glance-room-name { font-size:clamp(15px,4.6cqw,30px); font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .glance-room-count { font-family:'DM Mono',ui-monospace,monospace; font-size:clamp(18px,5.6cqw,38px); font-weight:500; white-space:nowrap; }
    .glance-room.on .glance-room-count { color:var(--glance-clear); }
    .glance-room-count small { font-size:.62em; opacity:.6; }

    .empty { padding:32px; text-align:center; color:var(--secondary-text-color); }

    .empty .hint { font-size:.85em; margin-top:4px; }


    .area-section {
      position:relative; overflow:hidden; margin:6px 10px 2px;
      border:1px solid var(--sc-tile-border); border-radius:10px;
    }
    /* Room backdrop photo (AreaStyle.bg_image). A ::before layer sits behind the
       header + tile grid; semi-transparent tiles let it show through. */
    .area-section[style*="--area-bg-image"]::before {
      content:''; position:absolute; inset:0; z-index:0; pointer-events:none;
      background:var(--area-bg-image) var(--area-bg-pos, center) / var(--area-bg-image-sz, cover) no-repeat;
    }
    /* Ambient mode: blur + darken so the photo reads as mood behind the tiles.
       inset:-28px pushes the soft blurred edges outside the section, which
       overflow:hidden then clips — otherwise the blur feathers to transparent. */
    .area-section.area-bg-ambient::before {
      inset:-28px; filter:blur(16px) brightness(0.5) saturate(1.15);
    }
    .area-section > * { position:relative; z-index:1; }

    /* Frosted-glass tiles over a room photo. Each tile blurs the photo behind it
       into a legible translucent panel, so the photo stays crisp in the gaps but
       the data never sits on a busy image. This is what makes a room backdrop
       look intentional rather than cluttered. */
    .area-section[style*="--area-bg-image"] .device-grid { gap:calc(var(--tile-gap,10px) + 2px); }
    .area-section[style*="--area-bg-image"] .tile {
      backdrop-filter: blur(20px) saturate(1.35);
      -webkit-backdrop-filter: blur(20px) saturate(1.35);
      border-color: rgba(255,255,255,0.16);
      /* drop shadow to lift the panel + a 1px inner top highlight for a glass edge */
      box-shadow: 0 3px 16px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.14);
    }
    .area-section[style*="--area-bg-image"] .tile::after {
      background: rgba(15,17,23,0.52);
      background-image: none;          /* the room photo lives on the section, not each tile */
      opacity: 1;                      /* the glass scrim owns its own alpha */
    }
    /* …but a per-device tile photo (device_styles[id].bg_image) is more specific
       than the room layer, so it still shows — under its own scrim so text stays
       readable over the section photo. */
    .area-section[style*="--area-bg-image"] .tile[style*="--sc-tile-bg-image"]::after {
      background-image: linear-gradient(rgba(15,17,23,0.68), rgba(15,17,23,0.68)), var(--sc-tile-bg-image);
      background-size: cover, var(--sc-tile-bg-image-sz);
      background-position: center, right center;
      background-repeat: no-repeat;
    }
    /* A soft dark gradient across the bottom of the photo grounds the tiles and
       lifts white text — applied to sharp mode (ambient is already darkened). */
    .area-section[style*="--area-bg-image"]:not(.area-bg-ambient)::before {
      box-shadow: inset 0 -80px 90px -40px rgba(0,0,0,0.55), inset 0 0 0 1000px rgba(0,0,0,0.12);
    }

    .area-header {
      display:flex; align-items:center; justify-content:space-between;
      background:var(--area-header-bg,rgba(255,255,255,0.04));
      padding:8px 14px; cursor:pointer; user-select:none;
      border-radius:10px; transition:filter 0.15s;
    }

    .area-header:hover { filter:brightness(1.08); }

    .area-section:not(.closed) .area-header { border-radius:10px 10px 0 0; border-bottom:1px solid var(--sc-tile-border); }

    .area-name { font-size:var(--area-name-size,0.78em); font-weight:var(--area-name-weight,700); font-style:var(--area-name-style,normal); text-transform:var(--sc-text-transform,uppercase); letter-spacing:0.08em; color:var(--area-header-color,var(--sc-area-header-color,var(--sc-accent))); }

    .area-chips { display:flex; align-items:center; flex-wrap:wrap; gap:4px; flex:1; margin:0 10px; }

    .area-chip { display:flex; align-items:center; gap:3px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.08); border-radius:4px; padding:1px 5px; cursor:pointer; transition:border-color .12s,background .12s; }
    .area-chip:hover { border-color:var(--sc-accent); }
    .area-chip.active { border-color:var(--sc-accent); background:var(--sc-accent-glow,rgba(244,96,30,0.14)); }

    .area-chip .tsc-lbl { font-size:var(--fs-xs); color:var(--secondary-text-color); }

    .area-chip .tsc-val { font-size:.72em; font-weight:600; color:var(--sc-text-primary,var(--primary-text-color)); }

    .area-meta { display:flex; align-items:center; gap:8px; }

    .area-chip-detail { margin:2px 0 10px; padding:8px 12px; background:var(--sc-tile-exp-bg,rgba(255,255,255,0.05)); border:1px solid var(--sc-tile-border,rgba(255,255,255,0.08)); border-radius:8px; }
    .acd-hdr { font-size:.68em; font-weight:700; letter-spacing:.04em; text-transform:uppercase; color:var(--sc-text-muted,var(--secondary-text-color)); margin-bottom:6px; }
    .acd-list { display:flex; flex-direction:column; gap:2px; }
    .acd-row { display:flex; align-items:center; justify-content:space-between; gap:12px; font-size:.82em; padding:2px 0; }
    .acd-name { color:var(--sc-text-secondary,var(--secondary-text-color)); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .acd-val { font-weight:600; color:var(--sc-text-primary,var(--primary-text-color)); font-variant-numeric:tabular-nums; flex-shrink:0; }

    .area-count { font-size:.75em; color:var(--secondary-text-color); }


    .chevron { font-size:.6em; color:var(--secondary-text-color); transition:transform 0.25s; display:inline-block; }

    .chevron.open { transform:rotate(180deg); }


    .device-grid {
      display:grid; grid-template-columns:repeat(var(--cols,3),1fr);
      gap:var(--tile-gap,10px); padding:4px 12px 14px;
    }

    .tile-span-2{grid-column:span 2}.tile-span-3{grid-column:span 3}.tile-span-4{grid-column:span 4}

    @container ha-dash (max-width:600px) { .device-grid { --cols:2; } .tile-span-3,.tile-span-4{grid-column:span 2} }

    @container ha-dash (max-width:380px) { .device-grid { --cols:1; } .device-grid>[class*=tile-span-]{grid-column:auto} }

    @container ha-dash (min-width:700px) { .sparkline-svg.exp { height:56px; } }


    .tile {
      border: var(--sc-tile-border-width, 1px) solid var(--sc-tile-border);
      border-radius:var(--tile-radius); padding:11px 13px;
      transition:transform 0.15s, box-shadow 0.15s;
      display:flex; flex-direction:column; gap:6px; position:relative; overflow:hidden;
      isolation:isolate; box-shadow: var(--sc-tile-shadow, none);
      container-type:inline-size; container-name:tile;
    }

    /* A tile_layout row holding two or more blocks side by side. Blocks share the
       width evenly; min-width:0 lets a graph or chip row shrink rather than
       overflow the tile. A block renders nothing when it doesn't apply to the
       device, so a row whose blocks all opted out has no element children — hide
       it, else the tile's flex gap leaves a phantom band. */
    .tile-row { display:flex; gap:6px; align-items:flex-start; }
    .tile-row > * { flex:1 1 0; min-width:0; }
    .tile-row:not(:has(*)) { display:none; }

    .tile--clickable { cursor:default; }

    .tile-trigger { cursor:pointer; }
    /* Whole tile opens the detail sheet; interactive controls keep their own cursor */
    .tile--clickable { cursor:pointer; }
    .tile--clickable button, .tile--clickable a, .tile--clickable input,
    .tile--clickable .ts-light-wheel, .tile--clickable .trv-dial-svg,
    .tile--clickable .valve-interactive, .tile--clickable hdd-delegated { cursor:auto; }
    .tile--clickable button, .tile--clickable a { cursor:pointer; }

    .tile::after {
      content:''; position:absolute; inset:0; z-index:-1; pointer-events:none;
      background:var(--sc-tile-bg);
      background-image:var(--sc-tile-bg-image); background-size:var(--sc-tile-bg-image-sz); background-position:center; background-repeat:no-repeat;
      opacity:var(--sc-tile-bg-opacity,1); transition:opacity 0.15s, background 0.15s;
    }

    .tile::before {
      content:''; position:absolute; top:0;left:0;right:0; height:2px;
      background:linear-gradient(90deg,var(--sc-accent),transparent); opacity:0; transition:opacity 0.2s; z-index:1;
    }

    .tile:hover { transform:translateY(-2px); box-shadow:0 6px 20px var(--sc-tile-hover-shad); }

    .tile:hover::after { background-color:var(--sc-tile-hover-bg); }

    .tile--clickable:hover::before { opacity:1; }

    .tile.offline { opacity:.45; filter:grayscale(.4); }

    .tile.expanded { border-color:var(--sc-accent); box-shadow:0 0 0 1px var(--sc-accent),0 4px 12px var(--sc-accent-glow); transform:none; }

    .tile.expanded::after { background-color:var(--sc-tile-exp-bg); }

    .tile.expanded::before { opacity:1; }

    .tile.tile-sm { padding:7px 9px; gap:4px; }

    .tile.tile-lg { padding:15px 17px; gap:9px; }


    @keyframes slide-in { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }


    .tile-top { display:flex; align-items:center; justify-content:space-between; gap:6px; min-width:0; }

    .tile-left { display:flex; align-items:center; gap:6px; min-width:0; flex:1; }


    .dot { width:8px; height:8px; border-radius:50%; flex-shrink:0; }

    .dot.online { background:var(--sc-online-color); box-shadow:0 0 0 0 var(--sc-online-glow); animation:pulse-dot 2.5s ease-in-out infinite; }

    .dot.offline { background:var(--sc-offline-dot); }

    @keyframes pulse-dot { 0%{box-shadow:0 0 0 0 var(--sc-online-glow)} 60%{box-shadow:0 0 0 5px transparent} 100%{box-shadow:0 0 0 0 var(--sc-online-glow)} }


    .tile-name { font-size:calc(var(--sc-text-scale,1) * .88em); font-weight:600; color:var(--sc-text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }

    .update-dot { color:var(--sc-update-color); font-size:.65em; flex-shrink:0; animation:blink 2s step-end infinite; }

    @keyframes blink { 50%{opacity:.3} }


    /* ── Tile icons ── */
    .tile-icon { width:calc(18px * var(--ent-size, 1)); height:calc(18px * var(--ent-size, 1)); flex-shrink:0; color:var(--sc-text-muted); transition:color .3s, filter .3s; }


    /* Relay / plug — lightning bolt */

    @keyframes icon-pulse { 0%,100%{filter:drop-shadow(0 0 3px var(--ipglow,var(--sc-accent-glow)))} 50%{filter:drop-shadow(0 0 8px var(--ipglow,var(--sc-accent-glow)))} }


    /* Fan — spinning blades */



    @keyframes fan-spin { to{transform:rotate(360deg)} }


    /* Sun — rotate + glow */




    /* Cover — slat movement */

    @keyframes cover-bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-1.5px)} }


    /* Flame — flicker */



    @keyframes flicker { 0%{transform:scaleX(1) scaleY(1)} 33%{transform:scaleX(.95) scaleY(1.04)} 66%{transform:scaleX(1.04) scaleY(.97)} 100%{transform:scaleX(.97) scaleY(1.03)} }


    /* Valve — drip pulse */


    @keyframes drip { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(1.06) translateY(1px)} }


    /* Energy — wave scroll */


    @keyframes wave-scroll { to{stroke-dashoffset:-40} }


    /* Input — ripple */




    /* ── Entity-level state animation icons ─────────────────────────────── */
    .ent-icon { width:calc(15px * var(--ent-size, 1)); height:calc(15px * var(--ent-size, 1)); flex-shrink:0; transition:color .3s,filter .3s; }

    .ent-icon-flame.off { color:#4b5563; }

    .ent-icon-flame.on  { color:#f97316; filter:drop-shadow(0 0 5px rgba(249,115,22,0.55)); }

    .ent-icon-flame.on .flame-main { animation:flicker calc(1.5s / var(--ent-spd,1)) ease-in-out infinite alternate; transform-origin:10px 18px; }

    .ent-icon-flame.on .flame-inner { animation:flicker calc(1.5s / var(--ent-spd,1)) ease-in-out infinite alternate-reverse; transform-origin:10px 18px; }

    .ent-icon-snowflake { color:#7dd3fc; }

    .ent-icon-snowflake .snow-arms { animation:snow-spin calc(6s / var(--ent-spd,1)) linear infinite; }

    @keyframes snow-spin { to { transform:rotate(360deg); } }

    .ent-icon-fan.off { color:#4b5563; }

    .ent-icon-fan.on  { color:var(--sc-accent); }

    .ent-icon-fan.on .fan-blades { animation:fan-spin calc(1s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-pulse.off { color:#4b5563; }

    .ent-icon-pulse.on  { color:var(--sc-accent); }

    .ent-icon-pulse.on .pulse-ring { animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 10px; }

    .ent-icon-wave { color:var(--sc-accent); }

    .ent-icon-wave .energy-wave { stroke-dasharray:40; animation:wave-scroll calc(2s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-sun.off { color:#4b5563; }

    .ent-icon-sun.on  { color:#fbbf24; filter:drop-shadow(0 0 6px rgba(251,191,36,0.55)); }

    .ent-icon-sun.on .sun-group { animation:snow-spin calc(8s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-lightning.off { color:#4b5563; }

    .ent-icon-lightning.on  { --ipglow:rgba(251,191,36,0.55); color:#fbbf24; animation:icon-pulse calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-heart.off { color:#4b5563; }

    .ent-icon-heart.on  { color:#f43f5e; filter:drop-shadow(0 0 5px rgba(244,63,94,0.55)); }

    .ent-icon-heart.on .heart-shape { animation:heartbeat calc(1s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 10px; }

    @keyframes heartbeat { 0%,100%{transform:scale(1)} 20%{transform:scale(1.22)} 40%{transform:scale(1)} 60%{transform:scale(1.15)} }

    .ent-icon-bulb.off { color:#6b7280; }

    .ent-icon-bulb.off .bulb-body { fill:none; stroke:currentColor; stroke-width:1.2; opacity:0.6; }

    .ent-icon-bulb.off .bulb-base1,.ent-icon-bulb.off .bulb-base2 { opacity:0.3; }

    .ent-icon-bulb.on  { --ipglow:rgba(253,224,71,0.65); color:#fde047; animation:icon-pulse calc(2.5s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-leaf.off { color:#4b5563; }

    .ent-icon-leaf.on  { color:#4ade80; filter:drop-shadow(0 0 5px rgba(74,222,128,0.5)); }

    .ent-icon-leaf.on .leaf-body { animation:leaf-sway calc(3s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 17px; }

    @keyframes leaf-sway { 0%,100%{transform:rotate(0deg)} 33%{transform:rotate(6deg)} 66%{transform:rotate(-6deg)} }

    .ent-icon-moon.off { color:#4b5563; }

    .ent-icon-moon.on  { --ipglow:rgba(196,181,253,0.55); color:#c4b5fd; animation:icon-pulse calc(3s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-water.off { color:#4b5563; }

    .ent-icon-water.on  { color:#38bdf8; filter:drop-shadow(0 0 5px rgba(56,189,248,0.5)); }

    .ent-icon-water.on .drop-body { animation:drip calc(2s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 10px; }

    .ent-icon-lock.off { color:#4b5563; }

    .ent-icon-lock.on  { --ipglow:rgba(167,139,250,0.55); color:#a78bfa; animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; }

    /* ── Flame variants ── */
    .ent-icon-flame2.off,.ent-icon-flame3.off { color:#4b5563; }

    .ent-icon-flame2.on  { color:#f97316; filter:drop-shadow(0 0 6px rgba(249,115,22,0.55)); }

    .ent-icon-flame2.on .flame-main { animation:flicker calc(1.5s / var(--ent-spd,1)) ease-in-out infinite alternate; transform-origin:10px 18px; }

    .ent-icon-flame2.on .flame-b { animation:flicker calc(1.5s / var(--ent-spd,1)) ease-in-out infinite alternate-reverse; transform-origin:10px 18px; animation-delay:calc(-0.4s / var(--ent-spd,1)); }

    .ent-icon-flame3.on  { color:#f97316; filter:drop-shadow(0 0 5px rgba(249,115,22,0.5)); }

    .ent-icon-flame3.on .flame-main { animation:flicker calc(1.2s / var(--ent-spd,1)) ease-in-out infinite alternate; transform-origin:10px 15px; }

    /* ── Snowflake variants ── */
    .ent-icon-snowflake2 { color:#7dd3fc; }

    .ent-icon-snowflake2 .snow-arms { animation:snow-spin calc(8s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-snowflake3 { color:#7dd3fc; }

    .ent-icon-snowflake3 .snow-drift-g { animation:snow-drift calc(4s / var(--ent-spd,1)) ease-in-out infinite; }

    @keyframes snow-drift { 0%{transform:translateY(-3px) rotate(0deg)} 50%{transform:translateY(3px) rotate(180deg)} 100%{transform:translateY(-3px) rotate(360deg)} }

    /* ── Fan variants ── */
    .ent-icon-fan2.off,.ent-icon-fan3.off { color:#4b5563; }

    .ent-icon-fan2.on  { color:var(--sc-accent); }

    .ent-icon-fan2.on .fan-blades { animation:fan-spin calc(0.8s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-fan3.on  { color:var(--sc-accent); }

    .ent-icon-fan3.on .fan-blades { animation:fan-spin calc(1.2s / var(--ent-spd,1)) linear infinite; }

    /* ── Lightning variants ── */
    .ent-icon-lightning2.off,.ent-icon-lightning3.off { color:#4b5563; }

    .ent-icon-lightning2.on { --ipglow:rgba(251,191,36,0.6); color:#fbbf24; filter:drop-shadow(0 0 5px rgba(251,191,36,0.5)); }

    .ent-icon-lightning2.on .bolt-a { animation:bolt-flash calc(1.2s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-lightning2.on .bolt-b { animation:bolt-flash calc(1.2s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.6s / var(--ent-spd,1)); }

    @keyframes bolt-flash { 0%,100%{opacity:1} 50%{opacity:0.2} }

    .ent-icon-lightning3.off .arc-path { opacity:0.2; }

    .ent-icon-lightning3.on  { color:#fbbf24; filter:drop-shadow(0 0 6px rgba(251,191,36,0.6)); }

    .ent-icon-lightning3.on .arc-path { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; }

    @keyframes arc-flash { 0%,100%{opacity:0.15} 50%{opacity:1} }

    /* ── Bulb variants ── */
    .ent-icon-bulb2.off { color:#6b7280; }

    .ent-icon-bulb2.off .bulb-body { fill:none; stroke:currentColor; stroke-width:1.2; opacity:0.6; }

    .ent-icon-bulb2.off .bulb-filament { display:none; }

    .ent-icon-bulb2.off .bulb-base1,.ent-icon-bulb2.off .bulb-base2 { opacity:0.3; }

    .ent-icon-bulb2.on { --ipglow:rgba(251,191,36,0.7); color:#fbbf24; animation:icon-pulse calc(2.5s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-bulb3.off { color:#6b7280; }

    .ent-icon-bulb3.off .bulb-chip { fill:none; stroke:currentColor; stroke-width:1; opacity:0.5; }

    .ent-icon-bulb3.on { --ipglow:rgba(224,242,254,0.7); color:#e0f2fe; animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; }

    /* ── Water variants ── */
    .ent-icon-water2 { color:#38bdf8; }

    .ent-icon-water2 .wave-a { animation:wave-scroll calc(2s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-water2 .wave-b { animation:wave-scroll calc(2s / var(--ent-spd,1)) linear infinite; animation-delay:calc(-0.5s / var(--ent-spd,1)); }

    .ent-icon-water3.off { color:#4b5563; }

    .ent-icon-water3.on  { --ipglow:rgba(56,189,248,0.5); color:#38bdf8; }

    .ent-icon-water3.on .ripple1 { animation:ripple-out calc(2s / var(--ent-spd,1)) ease-out infinite; }

    .ent-icon-water3.on .ripple2 { animation:ripple-out calc(2s / var(--ent-spd,1)) ease-out infinite; animation-delay:calc(-1s / var(--ent-spd,1)); }

    @keyframes ripple-out { 0%{r:2;opacity:0.8} 100%{r:9;opacity:0} }

    /* ── Sun variants ── */
    .ent-icon-sun2.off,.ent-icon-sun3.off { color:#4b5563; }

    .ent-icon-sun2.on { --ipglow:rgba(251,191,36,0.5); color:#fbbf24; animation:icon-pulse calc(3s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-sun3.on { color:#fbbf24; filter:drop-shadow(0 0 6px rgba(251,191,36,0.55)); }

    .ent-icon-sun3.on .sun-group { animation:snow-spin calc(4s / var(--ent-spd,1)) linear infinite; }

    /* ── Moon variants ── */
    .ent-icon-moon2.off,.ent-icon-moon3.off { color:#4b5563; }

    .ent-icon-moon2.on { --ipglow:rgba(241,245,249,0.6); color:#f1f5f9; animation:icon-pulse calc(3s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-moon3.on { color:#c4b5fd; filter:drop-shadow(0 0 6px rgba(196,181,253,0.55)); }

    .ent-icon-moon3.on .star1 { animation:twinkle calc(2s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-moon3.on .star2 { animation:twinkle calc(2s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.7s / var(--ent-spd,1)); }

    .ent-icon-moon3.on .star3 { animation:twinkle calc(2s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-1.4s / var(--ent-spd,1)); }

    @keyframes twinkle { 0%,100%{opacity:1} 50%{opacity:0.15} }

    @keyframes wind-blow { 0%{transform:translateX(0);opacity:0.3} 50%{opacity:1} 100%{transform:translateX(4px);opacity:0.3} }

    @keyframes bell-ring { 0%,100%{transform:rotate(0deg)} 20%{transform:rotate(-10deg)} 40%{transform:rotate(10deg)} 60%{transform:rotate(-7deg)} 80%{transform:rotate(7deg)} }

    @keyframes therm-pulse { 0%,100%{transform:scaleY(1)} 50%{transform:scaleY(0.65)} }

    @keyframes star-pulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.15);opacity:0.7} }

    @keyframes star-shoot { 0%{transform:translate(0,0);opacity:1} 100%{transform:translate(6px,-6px);opacity:0.15} }

    @keyframes ekg-scan { to{stroke-dashoffset:-50} }

    @keyframes bar-bounce { 0%,100%{transform:scaleY(0.3)} 50%{transform:scaleY(1)} }


    /* ── Wind ──────────────────────────────────────────────────── */
    .ent-icon-wind.off,.ent-icon-wind2.off,.ent-icon-wind3.off { color:#4b5563; }

    .ent-icon-wind.on  { color:#a5f3fc; filter:drop-shadow(0 0 5px rgba(165,243,252,0.45)); }

    .ent-icon-wind.on .wind-line-a { animation:wave-scroll calc(1.4s / var(--ent-spd,1)) linear infinite; stroke-dasharray:24; }

    .ent-icon-wind.on .wind-line-b { animation:wave-scroll calc(1.6s / var(--ent-spd,1)) linear infinite; stroke-dasharray:20; animation-delay:calc(-0.25s / var(--ent-spd,1)); }

    .ent-icon-wind.on .wind-line-c { animation:wave-scroll calc(1.9s / var(--ent-spd,1)) linear infinite; stroke-dasharray:16; animation-delay:calc(-0.5s / var(--ent-spd,1)); }

    .ent-icon-wind2.on { color:#a5f3fc; filter:drop-shadow(0 0 4px rgba(165,243,252,0.4)); }

    .ent-icon-wind2.on .gust-a { animation:wind-blow calc(1s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-wind2.on .gust-b { animation:wind-blow calc(1s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.33s / var(--ent-spd,1)); }

    .ent-icon-wind2.on .gust-c { animation:wind-blow calc(1s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.66s / var(--ent-spd,1)); }

    .ent-icon-wind3.on { color:#a5f3fc; --ipglow:rgba(165,243,252,0.5); animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; }


    /* ── Bell ──────────────────────────────────────────────────── */
    .ent-icon-bell.off,.ent-icon-bell2.off,.ent-icon-bell3.off { color:#4b5563; }

    .ent-icon-bell.on  { color:#fde68a; --ipglow:rgba(253,230,138,0.55); filter:drop-shadow(0 0 5px rgba(253,230,138,0.4)); animation:bell-ring calc(1.2s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 2.5px; }

    .ent-icon-bell2.on { color:#fde68a; --ipglow:rgba(253,230,138,0.55); filter:drop-shadow(0 0 4px rgba(253,230,138,0.35)); }

    .ent-icon-bell2.on .ring-a { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-bell2.on .ring-b { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.25s / var(--ent-spd,1)); }

    .ent-icon-bell2.on .ring-c { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.5s / var(--ent-spd,1)); }

    .ent-icon-bell3.on { color:#fca5a5; --ipglow:rgba(252,165,165,0.55); animation:icon-pulse calc(1.2s / var(--ent-spd,1)) ease-in-out infinite; }


    /* ── Thermometer ────────────────────────────────────────────── */
    .ent-icon-thermometer.off,.ent-icon-thermometer2.off,.ent-icon-thermometer3.off { color:#4b5563; }

    .ent-icon-thermometer.on  { color:#fb923c; filter:drop-shadow(0 0 5px rgba(251,146,60,0.5)); }

    .ent-icon-thermometer.on .therm-mercury { animation:therm-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 13px; }

    .ent-icon-thermometer2.on { color:#f87171; filter:drop-shadow(0 0 5px rgba(248,113,113,0.5)); }

    .ent-icon-thermometer2.on .therm-arrow { animation:cover-bounce calc(1.2s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-thermometer3.on { color:#fb923c; filter:drop-shadow(0 0 4px rgba(251,146,60,0.45)); }

    .ent-icon-thermometer3.on .therm-up   { animation:cover-bounce calc(1.4s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-thermometer3.on .therm-down { animation:cover-bounce calc(1.4s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.7s / var(--ent-spd,1)); }


    /* ── Battery ────────────────────────────────────────────────── */
    .ent-icon-battery.off,.ent-icon-battery2.off { color:#4b5563; }

    .ent-icon-battery.on  { color:#4ade80; --ipglow:rgba(74,222,128,0.5); animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-battery2.on { color:#fbbf24; filter:drop-shadow(0 0 5px rgba(251,191,36,0.5)); }

    .ent-icon-battery2.on .charge-bolt { animation:bolt-flash calc(0.9s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-battery3      { color:#f87171; }

    .ent-icon-battery3.off  { color:#6b7280; }

    .ent-icon-battery3.on   { color:#f87171; filter:drop-shadow(0 0 4px rgba(248,113,113,0.5)); animation:blink calc(1.2s / var(--ent-spd,1)) step-end infinite; }


    /* ── Star ───────────────────────────────────────────────────── */
    .ent-icon-star.off,.ent-icon-star2.off,.ent-icon-star3.off { color:#4b5563; }

    .ent-icon-star.on  { color:#fde047; --ipglow:rgba(253,224,71,0.55); filter:drop-shadow(0 0 6px rgba(253,224,71,0.45)); animation:star-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 10px; }

    .ent-icon-star2.on { color:#fde047; filter:drop-shadow(0 0 5px rgba(253,224,71,0.4)); }

    .ent-icon-star2.on .star-body { animation:fan-spin calc(3s / var(--ent-spd,1)) linear infinite; transform-origin:10px 10px; }

    .ent-icon-star3.on { color:#fde047; filter:drop-shadow(0 0 4px rgba(253,224,71,0.4)); animation:star-shoot calc(1.5s / var(--ent-spd,1)) ease-in-out infinite alternate; }


    /* ── Media block: the card's own media player control ── */
    .tile-media { display:flex; flex-direction:column; gap:6px; padding:4px 0 2px; }
    .tile-media-now { display:flex; align-items:center; gap:8px; min-width:0; }
    .tile-media-state { font-size:.65em; font-weight:700; letter-spacing:.06em; text-transform:uppercase; padding:2px 7px; border-radius:10px; background:rgba(255,255,255,.07); color:var(--sc-text-muted); flex-shrink:0; }
    .tile-media-state.on { background:color-mix(in srgb,var(--sc-accent) 20%,transparent); color:var(--sc-accent); }
    .tile-media-title { flex:1; min-width:0; font-size:.82em; color:var(--sc-text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .tile-media-sel { max-width:45%; flex-shrink:0; }
    .tile-media-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
    .tile-media-btn { width:30px; height:28px; border:1px solid var(--sc-tog-off-border); border-radius:8px; background:var(--sc-tog-off-bg); color:var(--sc-text-primary); font-size:.9em; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; flex-shrink:0; transition:border-color .15s,color .15s,background .15s; }
    .tile-media-btn:hover { border-color:var(--sc-accent); color:var(--sc-accent); }
    .tile-media-btn.on { background:var(--sc-accent); border-color:var(--sc-accent); color:#fff; }
    .tile-media-vol { flex:1; min-width:60px; accent-color:var(--sc-accent); cursor:pointer; }
    .tile-media-pct { font-size:.72em; color:var(--sc-text-muted); font-variant-numeric:tabular-nums; min-width:32px; text-align:right; }

    /* ── Screens, appliances, heating, safety, strips, doors (2026-09) ── */
    @keyframes screen-flicker { 0%,100%{opacity:.35} 7%{opacity:.5} 11%{opacity:.22} 30%{opacity:.42} 46%{opacity:.18} 60%{opacity:.46} 78%{opacity:.3} }
    @keyframes scanline       { 0%{transform:translateY(0)} 100%{transform:translateY(6.8px)} }
    @keyframes screen-wake    { 0%{transform:scale(.06,.08);opacity:0} 35%{transform:scale(1,.1);opacity:1} 65%{transform:scale(1,1);opacity:.7} 100%{transform:scale(1,1);opacity:.4} }
    @keyframes heat-rise      { 0%{transform:translateY(2px);opacity:0} 40%{opacity:.9} 100%{transform:translateY(-3px);opacity:0} }
    @keyframes drum-tumble    { 0%{transform:rotate(0)} 45%{transform:rotate(320deg)} 60%{transform:rotate(290deg)} 100%{transform:rotate(360deg)} }
    @keyframes led-chase      { 0%,100%{opacity:.25} 20%{opacity:1} }
    /* Same function list at both ends, or the filter interpolates discretely
       and the hue never rotates — see anim-icons.ts. */
    @keyframes hue-cycle      { from{filter:drop-shadow(0 0 4px currentColor) hue-rotate(0deg)} to{filter:drop-shadow(0 0 4px currentColor) hue-rotate(360deg)} }
    @keyframes garage-door    { 0%,15%{transform:scaleY(1)} 45%,55%{transform:scaleY(.12)} 85%,100%{transform:scaleY(1)} }
    @keyframes spark-pop      { 0%,70%,100%{opacity:0;transform:scale(.6)} 75%,85%{opacity:1;transform:scale(1)} }

    .ent-icon-display.off,.ent-icon-display2.off,.ent-icon-display3.off { color:#4b5563; }
    .ent-icon-display.on,.ent-icon-display2.on,.ent-icon-display3.on { color:#7dd3fc; filter:drop-shadow(0 0 4px rgba(125,211,252,0.45)); }
    .ent-icon-display.on  .scr-panel { animation:screen-flicker calc(2.4s / var(--ent-spd,1)) steps(1,end) infinite; }
    .ent-icon-display2.on .scr-line  { animation:scanline calc(2s / var(--ent-spd,1)) linear infinite; }
    .ent-icon-display3.on .scr-wake  { animation:screen-wake calc(3s / var(--ent-spd,1)) ease-out infinite; }

    .ent-icon-oven.off,.ent-icon-floorheat.off,.ent-icon-radiator.off { color:#4b5563; }
    .ent-icon-oven.on,.ent-icon-floorheat.on { color:#fb923c; filter:drop-shadow(0 0 4px rgba(251,146,60,0.45)); }
    .ent-icon-radiator.on { color:#f87171; filter:drop-shadow(0 0 4px rgba(248,113,113,0.45)); }
    .ent-icon-oven.on .heat-a,.ent-icon-floorheat.on .heat-a,.ent-icon-radiator.on .heat-a { animation:heat-rise calc(1.6s / var(--ent-spd,1)) ease-out infinite; }
    .ent-icon-oven.on .heat-b,.ent-icon-floorheat.on .heat-b,.ent-icon-radiator.on .heat-b { animation:heat-rise calc(1.6s / var(--ent-spd,1)) ease-out infinite; animation-delay:calc(-0.55s / var(--ent-spd,1)); }
    .ent-icon-oven.on .heat-c,.ent-icon-floorheat.on .heat-c,.ent-icon-radiator.on .heat-c { animation:heat-rise calc(1.6s / var(--ent-spd,1)) ease-out infinite; animation-delay:calc(-1.1s / var(--ent-spd,1)); }
    .ent-icon-oven.off .heat-a,.ent-icon-oven.off .heat-b,.ent-icon-oven.off .heat-c,
    .ent-icon-floorheat.off .heat-a,.ent-icon-floorheat.off .heat-b,.ent-icon-floorheat.off .heat-c,
    .ent-icon-radiator.off .heat-a,.ent-icon-radiator.off .heat-b,.ent-icon-radiator.off .heat-c { opacity:0; }

    .ent-icon-washer.off,.ent-icon-washer2.off,.ent-icon-dishwasher.off { color:#4b5563; }
    .ent-icon-washer.on,.ent-icon-washer2.on { color:#7dd3fc; filter:drop-shadow(0 0 4px rgba(125,211,252,0.4)); }
    .ent-icon-dishwasher.on { color:#38bdf8; filter:drop-shadow(0 0 4px rgba(56,189,248,0.4)); }
    .ent-icon-washer.on  .drum { animation:fan-spin calc(1.6s / var(--ent-spd,1)) linear infinite; }
    .ent-icon-washer2.on .drum { animation:drum-tumble calc(2.4s / var(--ent-spd,1)) ease-in-out infinite; }
    .ent-icon-washer.on .drum-water,.ent-icon-washer2.on .drum-water { animation:wave-scroll calc(1.8s / var(--ent-spd,1)) linear infinite; }
    .ent-icon-washer.off .drum-water,.ent-icon-washer2.off .drum-water { opacity:0; }
    .ent-icon-dishwasher.on .spray-arm { animation:fan-spin calc(1.2s / var(--ent-spd,1)) linear infinite; }
    .ent-icon-dishwasher.on .spray-a { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; }
    .ent-icon-dishwasher.on .spray-b { animation:arc-flash calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.4s / var(--ent-spd,1)); }
    .ent-icon-dishwasher.off .spray-a,.ent-icon-dishwasher.off .spray-b { opacity:0; }

    .ent-icon-valve.off { color:#4b5563; }
    .ent-icon-valve.on { color:#38bdf8; filter:drop-shadow(0 0 4px rgba(56,189,248,0.4)); }
    .ent-icon-valve.on .wheel { animation:fan-spin calc(3s / var(--ent-spd,1)) linear infinite; }

    .ent-icon-smoke.off { color:#6b7280; }
    .ent-icon-smoke.on  { color:#f87171; --ipglow:rgba(248,113,113,0.6); }
    .ent-icon-smoke.on  .det-led  { animation:blink calc(0.5s / var(--ent-spd,1)) step-end infinite; }
    .ent-icon-smoke.on  .det-ring { animation:icon-pulse calc(1s / var(--ent-spd,1)) ease-in-out infinite; }
    .ent-icon-smoke.off .det-led  { fill:#4ade80; animation:blink calc(3s / var(--ent-spd,1)) step-end infinite; }

    .ent-icon-camera.off { color:#4b5563; }
    .ent-icon-camera.on  { color:#e2e8f0; }
    .ent-icon-camera.on .rec-dot { animation:blink calc(1.2s / var(--ent-spd,1)) step-end infinite; }
    .ent-icon-camera.off .rec-dot { fill:currentColor; opacity:.4; }

    .ent-icon-strip.off,.ent-icon-strip2.off { color:#4b5563; }
    .ent-icon-strip.on  { color:#c084fc; filter:drop-shadow(0 0 4px rgba(192,132,252,0.45)); }
    .ent-icon-strip2.on { color:#f472b6; animation:hue-cycle calc(4s / var(--ent-spd,1)) linear infinite; }
    .ent-icon-strip.on .led-1 { animation:led-chase calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; }
    .ent-icon-strip.on .led-2 { animation:led-chase calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-1.2s / var(--ent-spd,1)); }
    .ent-icon-strip.on .led-3 { animation:led-chase calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.9s / var(--ent-spd,1)); }
    .ent-icon-strip.on .led-4 { animation:led-chase calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.6s / var(--ent-spd,1)); }
    .ent-icon-strip.on .led-5 { animation:led-chase calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.3s / var(--ent-spd,1)); }
    .ent-icon-strip2.on .led-1 { fill:#f87171; } .ent-icon-strip2.on .led-2 { fill:#fbbf24; } .ent-icon-strip2.on .led-3 { fill:#4ade80; }
    .ent-icon-strip2.on .led-4 { fill:#38bdf8; } .ent-icon-strip2.on .led-5 { fill:#a78bfa; }
    .ent-icon-strip.off .led,.ent-icon-strip2.off .led { opacity:.35; }

    .ent-icon-plug.off { color:#4b5563; }
    .ent-icon-plug.on  { color:#fde68a; filter:drop-shadow(0 0 4px rgba(253,230,138,0.4)); }
    .ent-icon-plug.on  .spark { animation:spark-pop calc(2s / var(--ent-spd,1)) ease-out infinite; transform-origin:14.6px 4.3px; }
    .ent-icon-plug.off .spark { opacity:0; }

    .ent-icon-garage.off { color:#4b5563; }
    .ent-icon-garage.on  { color:#cbd5e1; }
    .ent-icon-garage.on .door { animation:garage-door calc(4s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-ble.off { color:#4b5563; }
    .ent-icon-ble.on  { color:#60a5fa; filter:drop-shadow(0 0 4px rgba(96,165,250,0.45)); }
    .ent-icon-ble.on .ble-ring { animation:ripple-out calc(1.6s / var(--ent-spd,1)) ease-out infinite; }

    .ent-icon-router.off { color:#4b5563; }
    .ent-icon-router.on  { color:#34d399; filter:drop-shadow(0 0 4px rgba(52,211,153,0.4)); }
    .ent-icon-router.on .led-1 { animation:led-chase calc(1.1s / var(--ent-spd,1)) steps(1,end) infinite; }
    .ent-icon-router.on .led-2 { animation:led-chase calc(0.7s / var(--ent-spd,1)) steps(1,end) infinite; animation-delay:calc(-0.3s / var(--ent-spd,1)); }
    .ent-icon-router.on .led-3 { animation:led-chase calc(1.3s / var(--ent-spd,1)) steps(1,end) infinite; animation-delay:calc(-0.8s / var(--ent-spd,1)); }
    .ent-icon-router.off .led { opacity:.3; }

    .ent-icon-pc.off { color:#4b5563; }
    .ent-icon-pc.on  { color:#93c5fd; filter:drop-shadow(0 0 4px rgba(147,197,253,0.4)); }
    .ent-icon-pc.on .pwr   { animation:blink calc(2s / var(--ent-spd,1)) ease-in-out infinite; }
    .ent-icon-pc.on .act-1 { animation:bar-bounce calc(0.7s / var(--ent-spd,1)) ease-in-out infinite alternate; }
    .ent-icon-pc.on .act-2 { animation:bar-bounce calc(0.7s / var(--ent-spd,1)) ease-in-out infinite alternate-reverse; }
    .ent-icon-pc.on .act-3 { animation:bar-bounce calc(0.7s / var(--ent-spd,1)) ease-in-out infinite alternate; animation-delay:calc(-0.35s / var(--ent-spd,1)); }
    .ent-icon-pc.off .act  { opacity:.3; }
    .ent-icon-pc.off .pwr  { opacity:.4; }

    /* ── Pulse variants ─────────────────────────────────────────── */
    .ent-icon-pulse2.off,.ent-icon-pulse3.off { color:#4b5563; }

    .ent-icon-pulse2.on { color:var(--sc-accent); }

    .ent-icon-pulse2.on .pulse-ring  { animation:ripple-out calc(1.2s / var(--ent-spd,1)) ease-out infinite; }

    .ent-icon-pulse2.on .pulse-ring2 { animation:ripple-out calc(1.2s / var(--ent-spd,1)) ease-out infinite; animation-delay:calc(-0.5s / var(--ent-spd,1)); }

    .ent-icon-pulse3.on { color:#f43f5e; filter:drop-shadow(0 0 4px rgba(244,63,94,0.45)); }

    .ent-icon-pulse3.on .ekg-line { animation:ekg-scan calc(1.5s / var(--ent-spd,1)) linear infinite; stroke-dasharray:50; stroke-dashoffset:0; }


    /* ── Wave variants ──────────────────────────────────────────── */
    .ent-icon-wave2.off,.ent-icon-wave3.off,.ent-icon-wave4.off { color:#4b5563; }

    .ent-icon-wave2.on { color:#5eead4; filter:drop-shadow(0 0 4px rgba(94,234,212,0.4)); }

    .ent-icon-wave2.on .bar-odd  { animation:bar-bounce calc(0.6s / var(--ent-spd,1)) ease-in-out infinite alternate; transform-origin:50% 100%; }

    .ent-icon-wave2.on .bar-even { animation:bar-bounce calc(0.6s / var(--ent-spd,1)) ease-in-out infinite alternate-reverse; transform-origin:50% 100%; }

    .ent-icon-wave3.on { color:#7dd3fc; filter:drop-shadow(0 0 4px rgba(125,211,252,0.4)); }

    .ent-icon-wave3.on .arc-a { animation:twinkle calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-wave3.on .arc-b { animation:twinkle calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.5s / var(--ent-spd,1)); }

    .ent-icon-wave3.on .arc-c { animation:twinkle calc(1.5s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-1s / var(--ent-spd,1)); }

    .ent-icon-wave4.on { color:#93c5fd; filter:drop-shadow(0 0 4px rgba(147,197,253,0.4)); }

    .ent-icon-wave4.on .wifi-a { animation:twinkle calc(1.4s / var(--ent-spd,1)) ease-in-out infinite; }

    .ent-icon-wave4.on .wifi-b { animation:twinkle calc(1.4s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.45s / var(--ent-spd,1)); }

    .ent-icon-wave4.on .wifi-c { animation:twinkle calc(1.4s / var(--ent-spd,1)) ease-in-out infinite; animation-delay:calc(-0.9s / var(--ent-spd,1)); }


    /* ── Heart variant ──────────────────────────────────────────── */
    .ent-icon-heart2.off { color:#4b5563; }

    .ent-icon-heart2.on  { color:#f43f5e; filter:drop-shadow(0 0 5px rgba(244,63,94,0.5)); }

    .ent-icon-heart2.on .heart-shape { animation:heartbeat calc(0.8s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 10px; }


    /* ── Leaf variant ───────────────────────────────────────────── */
    .ent-icon-leaf2.off { color:#4b5563; }

    .ent-icon-leaf2.on  { color:#4ade80; filter:drop-shadow(0 0 5px rgba(74,222,128,0.45)); animation:leaf-sway calc(2.5s / var(--ent-spd,1)) ease-in-out infinite; transform-origin:10px 18px; }


    /* ── Lock variant ───────────────────────────────────────────── */
    .ent-icon-lock2.off { color:#4b5563; }

    .ent-icon-lock2.on  { color:#7ecfff; --ipglow:rgba(126,207,255,0.55); animation:icon-pulse calc(2s / var(--ent-spd,1)) ease-in-out infinite; }


    /* Legacy boxed chips — still used by area headers and the detail sheet */

    .tile-sensor-chip { display:flex; flex-direction:column; align-items:center; background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.08); border-radius:6px; padding:2px 7px; min-width:38px; max-width:100%; overflow:hidden; }

    .tsc-lbl { font-size:var(--fs-xs); color:var(--sc-text-muted); letter-spacing:.02em; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    .tsc-val { font-size:var(--fs-sm); color:var(--sc-text-primary); font-weight:500; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    .tile-sensor-chip.warn .tsc-val { color:var(--sc-accent); }

    /* ── Three-tier tile stats ──────────────────────────────────── */
    /* Primary: large unboxed values with inline units */
    .tile-stats { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 14px; margin:4px 0 0; min-width:0; }

    .stat-item { font-size:var(--fs-md); font-weight:600; color:var(--sc-text-primary); font-variant-numeric:tabular-nums; white-space:nowrap; display:inline-flex; align-items:baseline; gap:4px; }

    .stat-item.warn { color:var(--sc-accent); }

    .stat-lbl { font-size:var(--fs-xs); font-weight:500; color:var(--sc-text-muted); }

    /* Electrical: one compound strip per channel */
    .tile-elec-wrap { display:flex; flex-direction:column; gap:2px; margin:4px 0 0; min-width:0; }

    .tile-elec { display:flex; align-items:baseline; gap:6px; font-size:var(--fs-sm); color:var(--sc-text-detail); font-variant-numeric:tabular-nums; background:var(--sc-tile-sensor-bg, rgba(255,255,255,.04)); border-radius:6px; padding:3px 8px; width:fit-content; max-width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }

    /* Diagnostics: single muted footer line */
    .tile-diag { display:flex; align-items:baseline; gap:6px; margin-top:4px; padding-top:4px; border-top:1px solid rgba(255,255,255,.06); font-size:var(--fs-xs); color:var(--sc-text-muted); white-space:nowrap; overflow:hidden; min-width:0; }

    .tile-diag > span { overflow:hidden; text-overflow:ellipsis; }

    .tile-diag .warn { color:var(--sc-accent); }

    .sep { opacity:.4; flex-shrink:0; }


    .tile-bot { display:flex; align-items:center; justify-content:space-between; gap:4px; min-width:0; }

    .tile-power { font-size:var(--fs-md); font-weight:700; color:var(--sc-power-color); font-variant-numeric:tabular-nums; }

    .tile-badges { display:flex; gap:4px; align-items:center; margin-left:auto; }

    .type-badge,.gen-badge,.int-badge-tile { font-size:10px; font-weight:600; letter-spacing:.03em; padding:2px 5px; border-radius:4px; line-height:1.4; white-space:nowrap; }

    /* Badge text is the hue mixed 55/45 with the theme's primary text, so the
       same rule reads as a pastel on a dark tile and as a deep tint on a light
       one — fixed pastels vanished on the Follow-HA light theme. */
    .type-badge, .gen-badge { --bd: #9ca3af; background:color-mix(in srgb, var(--bd) 22%, transparent); color:color-mix(in srgb, var(--bd) 55%, var(--sc-text-primary)); }

    .type-relay       { --bd:#6366f1; }

    .type-dimmer      { --bd:#eab308; }

    .type-rgb         { --bd:#ec4899; }

    .type-plug        { --bd:#22c55e; }

    .type-cover       { --bd:#0ea5e9; }

    .type-energy      { --bd:#f59e0b; }

    .type-sensor      { --bd:#14b8a6; }

    .type-input       { --bd:#a855f7; }

    .type-climate     { --bd:#ef4444; }

    .gen-1   { --bd:#6b7280; }

    .gen-2   { --bd:#3b82f6; }

    .gen-3   { --bd:#22c55e; }

    .gen-4   { --bd:#a855f7; }

    .gen-ble { --bd:#06b6d4; }

    .int-badge-tile { background:color-mix(in srgb, var(--sc-text-muted) 12%, transparent); color:var(--sc-text-muted); }

    .tile-ui-link { font-size:11px; font-weight:700; color:var(--sc-accent); text-decoration:none; padding:1px 4px; border-radius:4px; opacity:.75; transition:opacity .15s; }

    .tile-ui-link:hover { opacity:1; }


    .alert-badge { font-size:10px; font-weight:700; padding:2px 5px; border-radius:4px; white-space:nowrap; animation:blink 1.5s step-end infinite; }

    .alert-overtemp  { background:rgba(251,146,60,.25); color:#fdba74; }

    .alert-overpower { background:rgba(239,68,68,.25);  color:#fca5a5; }


    .tog { padding:var(--tog-pad,4px 11px); border:none; border-radius:var(--tog-radius,20px); aspect-ratio:var(--tog-aspect,auto); cursor:pointer; font-size:var(--tog-fsize,.72em); font-weight:700; letter-spacing:.05em; flex-shrink:0; transition:transform .1s,opacity .15s,box-shadow .15s; position:relative; overflow:hidden; display:inline-flex; align-items:center; justify-content:center; }

    .tog::after { content:''; position:absolute; inset:0; background:white; opacity:0; transition:opacity .15s; }

    .tog:active::after { opacity:.15; }

    .tog.sm { padding:2px 9px; font-size:.68em; }

    .tog.on { background:var(--tog-on-bg,linear-gradient(135deg,var(--sc-accent),color-mix(in srgb,var(--sc-accent) 70%,#f97316))); color:var(--tog-on-color,white); box-shadow:var(--tog-on-shadow,0 2px 8px var(--sc-accent-glow)); border:var(--tog-on-border,none); }

    .tog.off { background:var(--sc-tog-off-bg); color:var(--sc-text-secondary); border:1px solid var(--sc-tog-off-border); }

    .tog.update { background:linear-gradient(135deg,var(--sc-update-color),color-mix(in srgb,var(--sc-update-color) 60%,#f97316)); color:white; box-shadow:0 2px 6px var(--sc-update-glow); }

    .tog:hover { opacity:.85; transform:scale(1.04); }

    .tog:active { transform:scale(.96); }


    .tile-dim-row { display:flex; align-items:center; gap:8px; }

    .dim-slider { flex:1; min-width:0; cursor:pointer; accent-color:var(--sc-accent); appearance:none; -webkit-appearance:none; height:4px; background:transparent; }

    .dim-slider:disabled { opacity:.3; }

    /* The track is mixed from the muted text colour, not the tile border: a theme
       that follows HA maps the border to --divider-color at 12% alpha, which made
       the track invisible on both light and dark surfaces. */
    .dim-slider::-webkit-slider-runnable-track { height:4px; border-radius:2px; background:color-mix(in srgb, var(--sc-text-muted) 35%, transparent); }

    .dim-slider::-moz-range-track { height:4px; border-radius:2px; background:color-mix(in srgb, var(--sc-text-muted) 35%, transparent); border:none; }

    .dim-slider::-webkit-slider-thumb {
      -webkit-appearance:none; appearance:none; width:14px; height:14px; border-radius:50%;
      background:var(--sc-accent); border:2px solid var(--sc-text-value); margin-top:-5px; cursor:pointer;
      box-shadow:0 0 0 1px var(--sc-tile-border); transition:transform 0.12s;
    }

    .dim-slider::-moz-range-thumb {
      width:14px; height:14px; border-radius:50%;
      background:var(--sc-accent); border:2px solid var(--sc-text-value); cursor:pointer;
      box-shadow:0 0 0 1px var(--sc-tile-border); transition:transform 0.12s;
    }

    .dim-slider:hover::-webkit-slider-thumb { transform:scale(1.15); }

    .dim-slider:hover::-moz-range-thumb { transform:scale(1.15); }

    /* Narrow tile (2+ columns on a small screen): stand the brightness slider upright.
       Keyed to the tile's own width, not the viewport's, so it also holds in a narrow
       dashboard column. Needs the tile to be a size container. */
    @container tile (max-width:170px) {
      .tile-dim-row, .ts-light-dim { flex-direction:column-reverse; align-items:center; gap:4px; }
      .ts-light-row { flex-direction:column; align-items:center; }
      .ts-light-lbl { width:auto; }
      .tile-dim-row .dim-slider, .ts-light-dim .dim-slider {
        flex:none; writing-mode:vertical-lr; direction:rtl; width:24px; height:110px; touch-action:none;
      }
      .tile-dim-row .dim-slider::-webkit-slider-runnable-track,
      .ts-light-dim .dim-slider::-webkit-slider-runnable-track { width:4px; height:100%; }
      .tile-dim-row .dim-slider::-moz-range-track,
      .ts-light-dim .dim-slider::-moz-range-track { width:4px; height:100%; }
      .tile-dim-row .dim-slider::-webkit-slider-thumb,
      .ts-light-dim .dim-slider::-webkit-slider-thumb { margin-top:0; margin-left:-5px; }
      .dim-pct, .ts-light-pct { min-width:0; width:auto; text-align:center; }
      /* dimmer_hold: the gesture replaces the slider, so never both. */
      :host([dim-hold]) .tile-dim-row .dim-slider,
      :host([dim-hold]) .ts-light-dim .dim-slider { display:none; }
    }

    /* Hold-to-dim: the tile fills from the bottom to the level being set. Painted
       into the tile by the card while the drag lasts, never part of a render. */
    .tile.dim-holding { user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; touch-action:none; }
    .dim-hold-overlay { position:absolute; inset:0; z-index:5; pointer-events:none; border-radius:inherit;
      display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,.25); }
    .dim-hold-fill { position:absolute; left:0; right:0; bottom:0; height:0;
      background:var(--sc-accent,#ffb300); opacity:.45; }
    .dim-hold-pct { position:relative; font-size:1.6em; font-weight:700; color:#fff;
      text-shadow:0 1px 4px rgba(0,0,0,.6); }

    .dim-pct { font-size:var(--fs-sm); font-weight:600; color:var(--sc-text-secondary); min-width:30px; text-align:right; }

    .color-swatch { width:30px; height:20px; border-radius:5px; border:none; cursor:pointer; padding:1px; background:transparent; flex-shrink:0; }

    .color-swatch:disabled { opacity:.3; }


    .cov-btns { display:flex; gap:2px; }

    .cov-btn { background:var(--sc-tog-off-bg); border:1px solid var(--sc-tog-off-border); border-radius:6px; color:var(--sc-text-primary); cursor:pointer; font-size:10px; padding:5px 10px; transition:background .15s; min-height:24px; }

    .cov-btn:hover { background:var(--sc-hover-bg); }

    .cov-btn.stop { color:var(--sc-text-muted); }

    .cov-pos-row { display:flex; align-items:center; gap:6px; }

    .cov-bar { flex:1; height:4px; background:rgba(255,255,255,.10); border-radius:3px; overflow:hidden; }

    .cov-fill { height:100%; background:var(--sc-accent); border-radius:3px; transition:width .4s; }

    .cov-pct { font-size:10px; color:var(--sc-text-secondary); min-width:34px; text-align:right; }






    .trv-flame { font-size:.75em; flex-shrink:0; }


    .trv-step { width:28px;height:28px; border:1px solid var(--sc-tog-off-border); border-radius:6px; background:var(--sc-tog-off-bg); color:var(--sc-text-secondary); font-size:1em; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; }

    .trv-step:hover { background:var(--sc-accent); color:white; }







    .tile-trv-dial { display:flex; flex-direction:column; align-items:center; justify-content:center; flex:1; width:100%; padding:4px 0; }

    .trv-dial-svg { width:100%; max-width:200px; height:auto; overflow:visible; }

    .dial-target-text { font-size:30px; font-weight:700; fill:var(--sc-text-primary,#fff); }

    .dial-sub-text { font-size:11px; fill:var(--sc-text-secondary,rgba(255,255,255,0.5)); }

    .dial-current-text { font-size:13px; fill:var(--sc-text-secondary,rgba(255,255,255,0.65)); }

    .dial-range-text { font-size:11px; fill:var(--sc-text-secondary,rgba(255,255,255,0.5)); }

    .trv-dial-btns { display:flex; align-items:center; justify-content:center; gap:12px; margin-top:2px; width:100%; }

    .trv-stat-row { display:flex; gap:10px; justify-content:center; margin-top:4px; }

    .trv-stat { display:flex; flex-direction:column; align-items:center; }

    .trv-stat-lbl { font-size:10px; color:var(--sc-text-secondary,rgba(255,255,255,0.55)); }

    .trv-stat-val { font-size:13px; font-weight:600; color:var(--sc-text-primary,#fff); }

    .trv-presets { display:flex; flex-wrap:wrap; gap:4px; justify-content:center; margin-top:6px; }

    .trv-preset-btn { font-size:11px; padding:3px 8px; border-radius:12px; border:1px solid var(--sc-tile-border); background:transparent; color:var(--sc-text-primary); cursor:pointer; white-space:nowrap; }

    .trv-preset-btn.active { background:var(--sc-accent,#e67e22); border-color:var(--sc-accent,#e67e22); color:#fff; }


    .valve-interactive { cursor:pointer; touch-action:none; }

    .valve-dial-btns { display:flex; align-items:center; gap:8px; margin-top:10px; }

    .valve-btn { padding:4px 14px; border-radius:8px; border:1px solid var(--sc-tog-off-border); background:var(--sc-tog-off-bg); color:var(--sc-text-primary); font-size:12px; font-weight:600; cursor:pointer; transition:background .15s; }

    .valve-btn:hover { background:var(--sc-hover-bg); }

    .valve-btn.open:hover { background:#0ea5e9; border-color:#0ea5e9; color:#fff; }

    .valve-btn.close:hover { background:#6b7280; border-color:#6b7280; color:#fff; }

    .valve-btn.stop { color:var(--sc-text-muted); font-size:10px; }



    .tile-inputs { display:flex; flex-direction:column; gap:5px; }

    /* The row wraps: name · status · age on the first line, and the action
       button + dropdown chip as ONE unit that drops to its own right-aligned
       line when the tile is narrow — on a phone they were squeezed into the
       corner with the chip clipped off the tile. */
    .input-row { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; padding:5px 8px; border-radius:8px; border:1px solid rgba(255,255,255,.06); background:rgba(255,255,255,.04); transition:all .15s; }
    /* flex-shrink:0, not min-width:0. With min-width:0 this box shrank instead
       of wrapping, so the button's max-width was a percentage of a collapsing
       container and a label ellipsised down to one or two characters — "S…"
       for Stokkur. Refusing to shrink is what makes it wrap to its own line,
       which is what the comment above always claimed happened. */
    .input-row-act { display:flex; align-items:center; gap:6px; margin-left:auto; max-width:100%; flex-shrink:0; }
    .input-row-act:empty { display:none; }

    .input-row.active { background:color-mix(in srgb,var(--sc-accent) 15%,transparent); border-color:color-mix(in srgb,var(--sc-accent) 35%,transparent); }

    .input-row-dot { width:8px; height:8px; border-radius:50%; background:var(--sc-text-muted); flex-shrink:0; transition:background .15s; }

    .input-row.active .input-row-dot { background:var(--sc-accent); }

    .input-btn-dot { width:8px; height:8px; border-radius:2px; background:rgba(129,140,248,0.5); flex-shrink:0; }

    .input-row.btn-mode { border-color:rgba(129,140,248,0.18); }
    .input-row.tappable { cursor:pointer; }
    .input-row.tappable:hover { background:color-mix(in srgb, var(--sc-text-muted) 12%, transparent); }
    /* A switch-kind input reads as a state, not an event: a small pill that
       lights with the accent while the input is closed. */
    .input-row.sw-mode .input-row-event { padding:1px 7px; border-radius:999px; font-size:10px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; background:color-mix(in srgb, var(--sc-text-muted) 18%, transparent); }
    .input-row.sw-mode .input-row-event.is-on { background:color-mix(in srgb, var(--sc-accent) 25%, transparent); color:var(--sc-accent); }

    .input-row-name { font-size:13px; font-weight:600; color:var(--sc-text-primary); min-width:0; max-width:55%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

    .input-row-event { flex:1 1 auto; min-width:0; font-size:12px; color:var(--sc-text-secondary); text-transform:capitalize; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

    .input-row-time { font-size:11px; color:var(--sc-text-muted); white-space:nowrap; }
    /* Delegate notice: the setting name is a link only inside the editor preview. */
    .dn-link { font:inherit; font-weight:700; color:var(--sc-accent); background:none;
      border:none; padding:0; cursor:pointer; text-decoration:underline;
      text-underline-offset:2px; }
    .dn-link:hover { filter:brightness(1.15); }
    /* The integrations responsible, named but subordinate to the count. */
    .dn-dim { opacity:.7; }
    /* Action button on an input row — i3/i4 inputs have no output of their own,
       so this runs the action assigned to the channel. */
    .input-act { max-width:100%; min-width:0; padding:3px 9px; border-radius:999px; cursor:pointer;
      font:inherit; font-size:11px; font-weight:600; white-space:nowrap; overflow:hidden;
      text-overflow:ellipsis; flex-shrink:0;
      color:var(--sc-accent); background:color-mix(in srgb,var(--sc-accent) 14%,transparent);
      border:1px solid color-mix(in srgb,var(--sc-accent) 38%,transparent);
      transition:background .15s, transform .1s; }
    .input-act:hover { background:color-mix(in srgb,var(--sc-accent) 26%,transparent); }
    .input-act:active { transform:scale(.94); }
    /* Holdable rows must not scroll or select the label while being held. */
    .input-act.holdable { touch-action:none; user-select:none; -webkit-user-select:none;
      border-style:dashed; }
    /* A ramping hold: solid accent ring that breathes, and the label becomes
       ▲ / ▼ + the brightness percentage (see renderInputAction). */
    .input-act.dimming, .ts-key.dimming { border-style:solid; border-color:var(--sc-accent, var(--ts-accent));
      color:var(--sc-accent, var(--ts-accent)); font-variant-numeric:tabular-nums;
      animation:hdd-dim-pulse .7s ease-in-out infinite alternate; }
    @keyframes hdd-dim-pulse {
      from { box-shadow:0 0 0 0 color-mix(in srgb, var(--sc-accent, var(--ts-accent)) 55%, transparent); }
      to   { box-shadow:0 0 0 5px transparent; }
    }
    /* Dropdown chip on an input row — a select entity's options (WLED presets…). */
    .input-sel { max-width:60%; min-width:0; padding:3px 4px 3px 8px; border-radius:999px; cursor:pointer;
      font:inherit; font-size:11px; font-weight:600; flex-shrink:0;
      color:var(--sc-text-secondary); background:rgba(255,255,255,.06);
      border:1px solid rgba(255,255,255,.14); appearance:none;
      -webkit-appearance:none; text-overflow:ellipsis; color-scheme:dark; }
    .input-sel:hover { background:rgba(255,255,255,.12); color:var(--sc-text-primary); }
    .input-sel option { background-color:#241f1b; color:#f2ece3; }





    /* ── Virtual controls ── */
    .tile-virtuals { display:flex; flex-direction:column; gap:4px; }

    /* Delegated (native HA) controls for long-tail domains — Phase 3 fallback */
    .tile-delegated { display:flex; flex-direction:column; gap:6px; margin-top:2px; }

    /* Embedded user cards (header_cards / footer_cards / area_cards).
       A twelve-column strip so a card's own grid_options.columns can place it,
       the way a sections view does. A card that sets none spans all twelve, so
       a config written before this stays full-width. */
    .extra-cards { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:12px; padding:12px; }
    .extra-cards > * { grid-column:span 12; min-width:0; }
    /* A strip whose cards have all hidden themselves is not :empty — the
       children are still there, merely display:none — so it kept its 12px of
       padding as a blank band. The hidden attribute is what hdd-card mirrors
       off the wrapper when a visibility condition fails; :has covers the empty
       case too, since "no unhidden child" is true of no children at all. */
    .extra-cards:not(:has(> *:not([hidden]))) { display:none; }

    /* area_card_placement: 'grid' — a room's cards inside the device grid,
       each taking a tile's place. min-width:0 so a wide card cannot push the
       grid past its column count.
       No display declaration here on purpose: a rule in the outer tree beats
       the shadow tree's :host rules, so display:block here overrode hdd-card's own
       :host([hidden]) { display:none } and a hidden room card went on holding
       its tile slot. hdd-card's :host already makes it a block. */
    .device-grid > .grid-card { min-width:0; }


    /* One-time notice: native controls available but off by default */
    /* Needs attention — fleet summary above the rooms. */
    .attention { margin:0 0 10px; border:1px solid color-mix(in srgb,var(--sc-offline-dot) 30%,transparent);
      border-radius:12px; background:color-mix(in srgb,var(--sc-offline-dot) 7%,transparent); overflow:hidden; }
    .att-hdr { display:flex; align-items:center; gap:8px; padding:9px 12px; cursor:pointer; user-select:none; }
    .att-hdr:hover { background:color-mix(in srgb,var(--sc-offline-dot) 10%,transparent); }
    .att-caret { color:var(--sc-text-muted); font-size:11px; }
    .att-title { font-size:13px; font-weight:700; color:var(--sc-text-primary); }
    .att-count { min-width:20px; height:20px; padding:0 6px; border-radius:10px; display:inline-flex;
      align-items:center; justify-content:center; font-size:11px; font-weight:800;
      background:var(--sc-offline-dot); color:#1e1a17; }
    .att-fw-chip { margin-left:auto; font-size:11px; color:var(--sc-text-secondary); }
    /* Grouping by integration. Only rendered once a fleet spans more than one,
       so a Shelly-only card looks exactly as it always did. */
    .att-grp { margin-bottom:6px; }
    .att-grp-hdr { display:flex; align-items:center; gap:8px; padding:4px 8px; font-size:11px;
      font-weight:600; letter-spacing:.03em; color:var(--sc-text-secondary); text-transform:uppercase; }
    .att-grp-name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .att-grp-n { font-variant-numeric:tabular-nums; opacity:.8; }
    .att-mute { background:none; border:none; cursor:pointer; padding:0 2px; font-size:12px;
      opacity:.55; line-height:1; }
    .att-mute:hover { opacity:1; }
    /* Muted integrations stay visible with their counts: a setting you cannot
       see is a setting you cannot undo. */
    .att-muted { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:6px 8px;
      margin-top:4px; border-top:1px dashed var(--sc-tile-border); }
    .att-muted-lbl { font-size:10px; text-transform:uppercase; letter-spacing:.04em;
      color:var(--sc-text-muted); }
    .att-muted-chip { display:inline-flex; align-items:center; gap:5px; font-size:11px;
      padding:2px 7px; border-radius:10px; background:var(--sc-sensor-bg);
      border:1px solid var(--sc-tile-border); color:var(--sc-text-muted); }
    .att-body { display:flex; flex-direction:column; gap:3px; padding:0 8px 8px; }
    .att-row { display:flex; align-items:center; gap:8px; width:100%; padding:6px 8px; border-radius:8px;
      cursor:pointer; font:inherit; text-align:left; border:1px solid transparent;
      background:rgba(255,255,255,.03); color:var(--sc-text-primary); }
    .att-row:hover { background:rgba(255,255,255,.07); border-color:rgba(255,255,255,.10); }
    .att-icon { width:14px; text-align:center; font-size:11px; }
    .att-offline .att-icon { color:var(--sc-offline-dot); }
    .att-alert .att-icon, .att-battery .att-icon { color:var(--sc-power-color); }
    .att-update .att-icon { color:var(--sc-accent); }
    .att-name { font-size:12.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .att-why { flex:1; font-size:11px; color:var(--sc-text-secondary); text-transform:capitalize;
      overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .att-area { font-size:10.5px; color:var(--sc-text-muted); white-space:nowrap; }
    .att-fw { margin-top:6px; padding-top:7px; border-top:1px solid rgba(255,255,255,.07); }
    /* Which integration the version rows beneath belong to. Only drawn when
       more than one is drifting — otherwise the section title says it. */
    .att-fw-int { font-size:10px; font-weight:600; letter-spacing:.04em; text-transform:uppercase;
      color:var(--sc-text-muted); margin:6px 0 2px; }
    .att-fw-title { font-size:10.5px; font-weight:700; letter-spacing:.1em; text-transform:uppercase;
      color:var(--sc-text-muted); margin:0 8px 5px; }
    /* No bar. The proportion it drew is answered better by the devices
       themselves, which now use that width. */
    .att-fw-row { display:flex; align-items:baseline; gap:8px; padding:4px 8px 1px; font-size:11.5px; }
    /* Which devices are on this version — the count says how many, never which,
       and on a wall tablet a tooltip says nothing at all. */
    .att-fw-devs { display:flex; flex-wrap:wrap; gap:4px; padding:0 8px 6px; }
    .att-fw-dev { display:inline-flex; align-items:baseline; gap:5px; font:inherit; font-size:11px;
      padding:2px 8px; border-radius:10px; cursor:pointer;
      background:var(--sc-sensor-bg); border:1px solid var(--sc-tile-border);
      color:var(--sc-text-secondary); }
    .att-fw-dev:hover { color:var(--sc-text-primary); border-color:var(--sc-accent); }
    /* Generation sits in front of the version because it is what decides
       whether that version is even applicable — a Gen1 will never see a 2.x. */
    .att-fw-dev-gen { font-size:9px; font-weight:700; letter-spacing:.03em;
      padding:0 4px; border-radius:4px; background:var(--sc-tile-border);
      color:var(--sc-text-secondary); }
    .att-fw-dev-ver { font-size:9.5px; opacity:.75; font-variant-numeric:tabular-nums; }
    .att-fw-dev-area { font-size:9.5px; opacity:.5; }
    .att-fw-ver { min-width:58px; color:var(--sc-text-secondary); font-variant-numeric:tabular-nums; }
    .att-fw-row.current .att-fw-ver { color:var(--sc-online-color); font-weight:700; }
    .att-fw-bar { flex:1; height:6px; border-radius:3px; background:rgba(255,255,255,.06); overflow:hidden; }
    .att-fw-bar i { display:block; height:100%; background:var(--sc-text-muted); }
    .att-fw-row.current .att-fw-bar i { background:var(--sc-online-color); }
    .att-fw-n { min-width:22px; text-align:right; color:var(--sc-text-primary); font-variant-numeric:tabular-nums; }
    .att-fw-tag { font-size:9.5px; color:var(--sc-online-color); text-transform:uppercase; letter-spacing:.06em; }

    /* Lights-on count: lit while any light is on, plain when all are off. */
    .stat.lights-on { color:var(--sc-power-color); }

    .delegate-notice {
      display:flex; align-items:center; gap:10px; margin:0 12px 10px;
      padding:8px 12px; border-radius:10px;
      background:var(--sc-tile-bg); border:1px solid var(--sc-tile-border);
      font-size:.8em; color:var(--sc-text-secondary);
    }
    .delegate-notice .dn-icon { color:var(--sc-accent); flex-shrink:0; }
    .delegate-notice .dn-text { flex:1; min-width:0; }
    .delegate-notice .dn-text b { color:var(--sc-text-primary); font-weight:600; }
    .delegate-notice .dn-dismiss {
      flex-shrink:0; border:none; background:transparent; cursor:pointer;
      color:var(--sc-text-muted); font-size:1.3em; line-height:1; padding:0 4px;
    }
    .delegate-notice .dn-dismiss:hover { color:var(--sc-text-primary); }

    .virt-row { display:flex; align-items:center; gap:8px; padding:4px 8px; border-radius:7px; border:1px solid rgba(255,255,255,.06); background:rgba(255,255,255,.03); }

    .virt-lbl { font-size:11px; color:var(--sc-text-muted); flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    .virt-val { font-size:12px; color:var(--sc-text-primary); font-weight:500; max-width:90px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-transform:capitalize; }

    .virt-select, .virt-num { display:flex; align-items:center; gap:3px; }

    .virt-arr { background:none; border:none; color:var(--sc-text-secondary); cursor:pointer; font-size:15px; padding:0 3px; line-height:1; border-radius:4px; transition:color .12s; }

    .virt-arr:hover { color:var(--sc-accent); }

    .virt-btn { background:color-mix(in srgb,var(--sc-accent) 12%,transparent); border:1px solid color-mix(in srgb,var(--sc-accent) 30%,transparent); color:var(--sc-accent); font-size:11px; font-weight:600; padding:3px 10px; border-radius:6px; cursor:pointer; transition:all .15s; width:100%; text-align:left; }

    .virt-btn:hover { background:color-mix(in srgb,var(--sc-accent) 22%,transparent); }


    .power-bar { position:absolute; bottom:0;left:0;right:0; height:3px; background:rgba(255,255,255,.06); border-radius:0 0 var(--tile-radius) var(--tile-radius); overflow:hidden; }

    .power-bar-fill { height:100%; background:linear-gradient(90deg,var(--sc-accent),#f97316); border-radius:inherit; transition:width .4s; }


    /* ── Expanded panel ── */
    .expanded { margin-top:10px; border-top:1px solid color-mix(in srgb,var(--sc-accent) 25%,transparent); padding-top:12px; display:flex; flex-wrap:wrap; gap:16px; align-items:flex-start; animation:slide-in .2s ease; }








    /* ── Sparklines ── */
    .sparklines-block { display:flex; flex-direction:column; gap:4px; padding:4px 8px 2px; }

    .sparklines-block.exp { padding:6px 8px 4px; gap:8px; }

    .spark-group { display:flex; flex-direction:column; gap:0; }

    .spark-row { display:flex; align-items:center; gap:6px; min-height:32px; }

    .spark-lbl { font-size:var(--fs-xs); font-weight:600; letter-spacing:.02em; color:var(--sc-text-muted); width:68px; flex-shrink:0; text-align:right; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    .spark-svg-wrap { flex:1; position:relative; min-width:0; }

    .sparkline-svg { width:100%; height:32px; display:block; overflow:visible; cursor:crosshair; }

    .sparkline-svg.exp { height:48px; }

    .spark-tick { stroke:rgba(255,255,255,.2); stroke-width:.5; stroke-dasharray:3 3; pointer-events:none; }

    .spark-crosshair { stroke:rgba(255,255,255,.35); stroke-width:.6; stroke-dasharray:2 2; pointer-events:none; }

    .spark-hover-dot { fill:var(--sc-graph-line); stroke:var(--sc-card-bg,#1e1e2e); stroke-width:1.5; pointer-events:none; }

    .spark-tooltip {
      position:absolute; bottom:calc(100% + 4px); transform:translateX(-50%);
      background:rgba(14,14,28,.92); border:1px solid rgba(255,255,255,.12); border-radius:6px;
      padding:4px 8px; pointer-events:none; white-space:nowrap; z-index:20;
      display:flex; flex-direction:column; align-items:center; gap:1px;
    }

    .spark-tooltip-val  { font-size:.78em; font-weight:700; color:var(--sc-graph-line); }

    .spark-tooltip-time { font-size:.65em; color:var(--sc-text-muted); }
    /* The y-axis, both ends, both sides. A sparkline autoscales to its own
       data, so the same shape can be a 2 degree wobble or a 40 degree swing —
       the numbers are what make the height mean anything. Both sides because on
       a wide graph the one you want is whichever edge your eye is already at. */
    .spark-axis { display:flex; flex-direction:column; justify-content:space-between;
      align-self:stretch; font-size:8.5px; line-height:1; color:var(--sc-text-muted);
      font-variant-numeric:tabular-nums; opacity:.75; padding:1px 0; }
    .spark-axis-l { text-align:right; margin-right:3px; }
    .spark-axis-r { text-align:left;  margin-left:3px; }
    /* One value, centred: a flat series has a level, not a range. */
    .spark-axis.flat { justify-content:center; }


    .spark-val { font-size:.75em; font-weight:600; color:var(--sc-text-secondary); white-space:nowrap; min-width:44px; text-align:right; }

    .spark-time-row { display:flex; align-items:center; gap:6px; padding-bottom:1px; }

    .spark-time-spacer { width:68px; flex-shrink:0; }

    .spark-time-labels { flex:1; display:flex; justify-content:space-between; font-size:.62em; color:var(--sc-text-muted); opacity:.65; user-select:none; }

    .spark-time-end { min-width:44px; }

    .spark-no-data { flex:1; font-size:.7em; color:var(--sc-text-muted); opacity:.6; display:flex; align-items:center; padding-left:4px; }

    .spark-retry { background:none; border:none; color:var(--sc-text-muted); font-size:1em; cursor:pointer; padding:0 4px; opacity:.6; }

    .spark-retry:hover { opacity:1; color:var(--sc-accent); }

    @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }

    .sparkline-loading { flex:1; height:32px; border-radius:4px;
      background:linear-gradient(90deg,rgba(255,255,255,.03) 0%,rgba(255,255,255,.08) 50%,rgba(255,255,255,.03) 100%);
      background-size:200% 100%; animation:shimmer 1.6s ease-in-out infinite; }

    .sparkline-loading.exp { height:48px; }


    /* ── RGBW white + effects ── */
    .tile-white-row { margin-top:2px; }

    .dim-white-lbl { font-size:.6em; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:var(--sc-text-muted); width:14px; flex-shrink:0; text-align:center; }

    .white-slider { accent-color:#e5e7eb; }

    .tile-effects { display:flex; gap:4px; padding:4px 8px 2px; }

    /* WLED reports ~190 effects; a chip per effect buried the tile, so this is a
       grouped dropdown (sound-reactive first) rather than a wall of buttons. */
    .effect-sel { flex:1; min-width:0; padding:5px 8px; border-radius:10px; cursor:pointer;
      font:inherit; font-size:11px; font-weight:600; appearance:none; -webkit-appearance:none;
      color:var(--sc-text-secondary); background:rgba(255,255,255,.05);
      border:1px solid rgba(255,255,255,.12); transition:background .15s,color .15s;
      /* The native option popup renders in browser chrome, where the card's
         translucent option backgrounds don't apply — it fell back to white with
         light card text (unreadable). color-scheme:dark makes the browser paint
         the popup with dark chrome, and the explicit option colors below give a
         readable fallback on browsers that do honor them. */
      color-scheme:dark; }
    .effect-sel:hover { background:var(--sc-hover-bg); color:var(--sc-text-primary); }
    .effect-sel option, .effect-sel optgroup { background-color:#241f1b; color:#f2ece3; }




    .spark-row-clickable { cursor:pointer; border-radius:6px; transition:background .15s; }

    .spark-row-clickable:hover { background:rgba(255,255,255,.05); }


    /* ── Relay channels ── */
    .relay-channels { display:flex; flex-direction:column; gap:4px; padding:2px 8px 4px; }

    .relay-ch-row { display:flex; align-items:center; gap:8px; padding:3px 0; }

    .relay-ch-dot { width:7px; height:7px; border-radius:50%; background:var(--sc-offline-dot); flex-shrink:0; transition:background .15s; }

    .relay-ch-dot.on { background:var(--sc-online-color); }

    .relay-ch-name { flex:1; font-size:12px; color:var(--sc-text-secondary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }

    /* ── Favourites section ───────────────────────────────── */
    .fav-section {
      position:relative; overflow:hidden; margin:6px 10px 2px;
      border:1px solid var(--sc-tile-border); border-radius:10px;
    }

    .fav-header {
      display:flex; align-items:center; gap:8px;
      background:rgba(255,255,255,0.04);
      padding:8px 14px; border-radius:10px 10px 0 0;
      border-bottom:1px solid var(--sc-tile-border);
    }

    .fav-star {
      font-size:13px; color:var(--sc-accent); flex-shrink:0;
      filter:drop-shadow(0 0 4px color-mix(in srgb,var(--sc-accent) 60%,transparent));
    }

    .fav-label {
      font-size:var(--area-name-size,0.78em); font-weight:var(--area-name-weight,700);
      text-transform:var(--sc-text-transform,uppercase); letter-spacing:0.08em;
      color:var(--sc-accent); flex:1;
    }

    .fav-chips { display:flex; align-items:center; gap:6px; }

    .fav-chip {
      font-size:0.72em; font-weight:600; padding:2px 8px; border-radius:12px;
    }

    .fav-chip-count {
      background:rgba(255,255,255,0.06); color:var(--sc-text-muted);
      border:1px solid rgba(255,255,255,0.08);
    }

    .fav-chip-power {
      background:color-mix(in srgb,var(--sc-accent) 18%,transparent);
      color:var(--sc-power-color);
      border:1px solid color-mix(in srgb,var(--sc-accent) 28%,transparent);
    }

    .fav-grid { padding:4px 12px 14px; }

    /* ── Special tiles (free tiles): Favourites' frame, the title alone ── */
    .special-section {
      position:relative; overflow:hidden; margin:6px 10px 2px;
      border:1px solid var(--sc-tile-border); border-radius:10px;
    }

    .special-header {
      display:flex; align-items:center; gap:8px;
      background:rgba(255,255,255,0.04);
      padding:8px 14px; border-radius:10px 10px 0 0;
      border-bottom:1px solid var(--sc-tile-border);
    }

    .special-label {
      font-size:var(--area-name-size,0.78em); font-weight:var(--area-name-weight,700);
      text-transform:var(--sc-text-transform,uppercase); letter-spacing:0.08em;
      color:var(--sc-accent); flex:1;
    }

    .special-grid { padding:4px 12px 14px; }

    /* A free tile has no tap of its own: it does not lift as if it had. */
    .tile.tile--free:hover { transform:none; box-shadow:none; }


    /* Tile wrapper — stacks the room label above the tile */
    .fav-tile-wrap { display:flex; flex-direction:column; gap:3px; }


    /* Room label — rendered above the device name in each favourite tile */
    .tile-room-badge {
      align-self:flex-start;
      font-size:8px; font-weight:700; letter-spacing:0.06em;
      text-transform:var(--sc-text-transform,uppercase);
      padding:2px 6px; border-radius:4px;
      background:color-mix(in srgb,var(--sc-accent) 20%,rgba(0,0,0,0.5));
      color:var(--sc-accent);
      border:1px solid color-mix(in srgb,var(--sc-accent) 30%,transparent);
      pointer-events:none;
      white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%;
    }


    /* ── Ambient effects gate ──────────────────────────────────────
       Applied when config.effects is off (the default). Disables purely
       decorative motion/glow; functional cues (alert blink, fan spin,
       explicit per-device icon animations) stay live. */
    .no-fx .dot.online { animation:none; box-shadow:none; }


    .no-fx .stat, .no-fx .cloud-chip { backdrop-filter:none; }

    .no-fx .tile:hover { transform:none; box-shadow:none; }
`;
