# Design

<!-- impeccable:design-schema 1 -->

## World

Aerial reconnaissance contact sheet. The map is the light table. The place list is a contact sheet of frames. The interface borrows the grammar of a survey flight: frame numbers, grease-pencil marks, ruled metadata, paper ground, exact coordinates.

It refuses the dark neon urbex gallery, the glassy SaaS dashboard and the generic travel map.

## Palette

| Token | Value | Use |
|---|---|---|
| `--paper` | `#e3e4dd` | Page and panel ground |
| `--paper-2` | `#edece7` | Hover and selected rows |
| `--paper-3` | `#d5d7ce` | Map ground behind tiles |
| `--ink` | `#151513` | Text, rules, listed pins |
| `--ink-2` | `#4a4c44` | Secondary text |
| `--rule` | `#b7b9ac` | Hairlines |
| `--red` | `#b23a2a` | Documented pins, selection, stamps |
| `--teal` | `#4f7c78` | Generated pins |

Colour is restrained. Red is a signal, not decoration. The map is desaturated with raster paint so the pins carry the colour.

## Type

- **Public Sans** for interface and reading text. Weights 400, 500, 600, 700.
- **Azeret Mono** for frame numbers, coordinates, labels and source metadata. Weights 400, 500.

Functional text is at least 11px. Body text is 13–14px. The title is 34–46px with tight leading and tracking.

## Composition

- Top strip: brand, live coordinate readout, frame count, Method.
- Left panel (404px): field index. Title, lede, three counts, search, two filter groups, list.
- Map: the remaining width, full height. Muted OpenStreetMap raster. Hollow survey rings for clusters. Solid pins for single places.
- Detail: a black card with a red top rule, inserted above the list when a frame is selected.
- Mobile: map on top at 47dvh, panel below.

## Components

- **Frame row**: frame number in mono, name, confidence dot, source abbreviations.
- **Chips**: rectangular, 1px rule, ink fill when active. Documented active state is red.
- **Detail card**: ink ground, paper text, copy-link and share buttons, source and OpenStreetMap links.
- **Map pins**: documented red, listed ink, generated teal. Selected pin gets a red halo and ring.
- **Legend**: paper box, bottom left.
- **Method dialog**: paper sheet with source list and limits.

## Motion

- Selecting a frame flies the map to it over 900ms.
- Hover changes row ground and cursor only.
- No entrance animation, no parallax, no pulsing. Reduced motion disables transitions and smooth scrolling.

## Accessibility

- 11px floor for functional text.
- Focus-visible red outline on rows and controls.
- Detail region announces changes.
- Colour is not the only signal: confidence is written in each row and detail.
- The list is the accessible equivalent of the map.

## Data honesty

Every frame shows its confidence and sources. Generated records are marked. The Method dialog states the counts, the missing coordinates and the limits. The site gives no access advice.
