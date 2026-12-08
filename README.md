# Shayan’s research notebook

A minimal, responsive personal researcher blog inspired by the Carl Angel-5 pencil sharpener. A simple page brings together a short bio, research links, three full blog posts, project cards, and publications. White paper, restrained typography, an enamel palette, and an original cartoon-style 3D sharpener give the page its character.

## Continue on another machine

The development branch is `draft/research-notebook` in `shayshay42/shayshay42.github.io`. GitHub Pages publishes the `main` branch at https://shayshay42.github.io/. Draft pushes do not deploy.

```sh
git clone --branch draft/research-notebook https://github.com/shayshay42/shayshay42.github.io.git
cd shayshay42.github.io
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://localhost:4173. The Lorenz article is at http://localhost:4173/notes/weighted-weak-lorenz.html. The OIL article is at http://localhost:4173/notes/oil-and-learned-optimization.html. All website assets and the displayed results are included in this repository; the original research workspace is not needed to view or edit the site.

The PANDA exploration is at http://localhost:4173/notes/steering-a-forecasting-model.html. It follows activation steering, a search for an oscillatory bifurcation, and an SMWM-inspired model of activation dynamics. Its three figures distinguish a separate toy system, an actual PANDA noise-to-cycle forecast edit, and measured control results.

Keep the agreed design: white paper, one font at two text sizes, minimal sections, the Carl Angel-5 model, and red/blue/black/green enamel choices. The Lorenz note uses the provenance-matched extended survival figure. Each note pairs its main figures with short explanations. The sample posts and their dialog have been removed.

For an existing checkout on another machine, update its remote once:

```sh
git remote set-url origin https://github.com/shayshay42/shayshay42.github.io.git
git fetch origin
git switch draft/research-notebook
git pull --ff-only
```

Share work with `git push`. To release a validated draft, fast-forward `main` to the reviewed commit and push `main`; Pages publishes that branch. Avoid force pushes. The website repository was renamed from `mathbio_blog`; the molecular Django repositories remain separate.

## Preview

Serve this directory to use the interactive 3D model:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Visit http://localhost:4173. No build or npm install is required. Typography uses Google Fonts, with local fallbacks when offline. Three.js is pinned and included locally. Opening `index.html` directly, disabling JavaScript, or using a browser without WebGL shows a rendered still of the same model.

## Editing

- `index.html`: the canonical scrolling homepage: biography, notes, project cards, publications, talks, patents, selected code, and auxiliary publications.
- `style.css`: layout, typography, responsive rules, enamel palette.
- `portrait-viewer.js`, `portrait.css`: subtle CSS depth and pointer/focus tilt for the homepage portrait, with reduced-motion support.
- `device-tilt.js`: the **Phone tilt** control below the bio enables one orientation stream for the portrait, sharpener, and project cards over HTTPS. The first reading sets the neutral pose. Turning the screen or returning to the tab sets it again. The control respects reduced motion.
- `assets/portrait/`: original photo, transparent silhouette cutout, decorative chalk vectors, and masking instructions. The portrait links to LinkedIn and works without JavaScript or WebGL.
- `publications.html`: compatibility redirect to the homepage record; old paper, talk, and patent fragments are retained. Edit record content in `index.html`.
- `assets/publications.bib`: full-author BibTeX citations for eleven papers/manuscripts and three presentations.
- `assets/cv/`: downloadable English and French CVs, with editable LaTeX sources in `source/`.
- `math.js`: shared LaTeX rendering for all `.blog-post` articles.
- `project-models.js`: 3D project logos, including the Sound2Image trace board and small voice icons.
- `project-viewer.js`: lazy, on-demand logo rendering and pointer/focus tilt.
- `assets/projects/`: rendered logo previews for loading, no-JavaScript, and no-WebGL views.
- `theme.js`: shared enamel theme and matching sweater colors, with the choice persisted across the site.
- `notes/weighted-weak-lorenz.html`: research entry with verified Lorenz63 methods and core SINDy results.
- `notes/steering-a-forecasting-model.html`: short PANDA note on activation steering and control, with four panels in three figures.
- `assets/panda-steering/`: compact saved figure data, source provenance, four PNG/PDF panels, and a figure-regeneration script.
- `notes/oil-and-learned-optimization.html`: short note on learned initialization and optimizer flows, with a conceptual landscape.
- `assets/oil/`: original generated landscape, article-local styling, table CSV, evidence notes, and source/prompt provenance. The image illustrates the idea; it is not a measured loss surface.
- `assets/vendor/katex-0.18.9/`: pinned local math renderer, fonts, and MIT license. All three blogs use LaTeX `\(...\)` and `\[...\]` delimiters, rendered by the shared `math.js`; no CDN or installation is required.
- `assets/lorenz/results.csv`: exact VPT estimates and 95% intervals extracted from the accepted v2 bootstrap summary.
- `assets/lorenz/survival-extension.csv`: exact integral-matching, Panda, and Chronos summary values used in the extended figure discussion.
- `assets/lorenz/conditioner-results.csv`: exact source-gate and reserved-Lorenz values from the weak/Birkhoff conditioner study.
- `assets/lorenz/provenance.json`: source hash, extraction scope, and references.
- `sharpener-model.js`: editable 3D geometry and enamel materials; clamp, drawer, and crank are separate moving groups.
- `sharpener-viewer.js`: studio lighting, pointer/keyboard controls, on-demand rendering, and WebGL fallback.
- `assets/angel-5.glb`: portable red model, including the drawer label and separate crank parts.
- `assets/angel-5-{red,blue,black,green}.png`: rendered fallback images of the model.
- `tools/export-sharpener.html`: open through the local server to export a fresh GLB after editing the geometry.
- `assets/vendor/THREE-README.md`: renderer version, source, build command, and license.
- `assets/angel-5.svg`: earlier editable vector illustration, retained for reference.

The Lorenz, PANDA, and OIL entries are research drafts grounded in saved experimental results and local evidence. The enamel controls switch between red, blue, black, and green and save the choice in the browser. Each research entry has a standalone HTML page. Article text works without JavaScript; equations remain readable LaTeX source until the local renderer runs. Shared math styles keep display equations horizontally scrollable on narrow screens and KaTeX provides accessible MathML.

The Lorenz article uses the extended three-panel survival plot copied unchanged from `artifacts/v2/tsfm_integral_survival/forecast_survival__all_tracks__noisy_levels.png`; a matching PDF is included. Its PNG and PDF SHA256 hashes were verified against the source result manifest. The title-free plot uses one boxed legend, partitioned into four information-track columns and containing all 16 methods.

The November 10, 2026 prose revision preserves the author's saved titles and opening edits, including hidden HTML comments. Each note targets 250–400 words with at most two section headings. Supporting data and figure scripts remain in the repository, but the notes omit auxiliary download lists. The original documents and figures were saved outside the website in a dated `private-note-originals` snapshot, with a checksum manifest and restoration instructions. Future prose edits belong directly in the note HTML files.

Paths in `provenance.json` identify files in the original research workspace; they are provenance references, not website dependencies.

## Analytics

`analytics.js` loads Umami Cloud on `https://shayshay42.github.io` using website ID
`42412014-5b93-4857-9db8-9bb357a3c29b`. The homepage, notes, and hosted playgrounds
share this loader. The legacy publications redirect and development tools do not
load it. Local previews do not request the tracker or send events.

Umami records page views and referral information. The loader excludes URL queries
and fragments, so scrolling between homepage sections does not create page views.
It respects browser Do Not Track and Global Privacy Control signals.

Custom events use fixed names:

| Action | Event |
| --- | --- |
| English or French CV link | `CV English`, `CV French` |
| Project card | `Open Voice Laser Lab`, `Open Stereogram Runner`, `Open Molecular Game of Life`, `Open Read the Room`, `Open Rizome Biotech`, `Open Finch by Cliqity`, `Open Toil Exchange` |
| First successful playground start per page load | `Start Voice Laser Lab`, `Start Stereogram Runner`, `Start Molecular Game of Life` |

CV events count link clicks, not completed downloads. Start events also work with
keyboard controls and do not count resumes again. No event properties contain
molecule inputs, uploaded filenames, audio, or recordings. Session replay and
error tracking are not enabled. Analytics failures do not block links or controls.

Both app sync scripts apply `tools/site-analytics.mjs` after copying their exports,
so rebuilding a playground retains the shared loader. The standalone app sources
do not contain this website's tracking ID. The site uses Umami's hosted dashboard;
no analytics server or database runs on GitHub Pages.

`tests/analytics-browser.test.mjs` checks tracking behavior with a mocked collector
so test runs do not add visits to the dashboard.

## Publications and profile

The site presents the full research record on one scrolling homepage. The header
Publications link targets `#publications` without loading another document.
The record follows the projects and is ordered as: main publications, talks and
presentations, patents, selected code, and auxiliary publications last. Talks
appear once, within this record. Native anchors also work without JavaScript;
smooth scrolling respects reduced-motion preferences.

Old `publications.html` links redirect to `index.html` while preserving their
fragment (for example `#iclr-submission`, `#nanobody`, or `#talks`). An empty
fragment or the former `#main` points to `#publications`. Without JavaScript,
the fallback opens the homepage record. This keeps existing CV and shared links
working. There is no second publication-content page to maintain. Blog and
molecular-playground navigation also points to the homepage section.

`tests/publications-browser.test.mjs` checks the record order, retained metadata,
same-document navigation, keyboard/reduced-motion behavior, and old URL redirects.

The homepage `#publications` section lists eleven named works: seven main research articles/manuscripts (including the WeLD research draft) and four entries under “Auxiliary publications,” including the retained nanobody manuscript. `assets/publications.bib` includes full author lists for all eleven works and citations for all three presentations.

On October 14, 2026, the author authorized publishing the titles previously withheld during anonymous review and supplied these updates:

- WAR: submitted October 7, 2026; under review at AISTATS 2027.
- Predators, Prey, and Sloppy Parameters (OIL): withdrawn from ICLR 2027, as confirmed by the author on November 7, 2026; originally submitted September 18, 2026. Shayan Hajhashemi is a co-first author. The title links to the [OpenReview forum](https://openreview.net/forum?id=fqiN6Vyw5F), with a separate [PDF link](https://openreview.net/pdf?id=fqiN6Vyw5F).
- DiffDose: submitted September 13, 2026; under review at *npj Systems Biology and Applications*.
- Latent Space Thermodynamic Model: submitted March 6, 2026; under review at *Nature Computational Science*.
- QSP explainability: accepted for publication in *npj Precision Oncology*, confirmed by the author on November 5, 2026. Originally submitted September 11, 2025; no acceptance date, DOI, or published volume is asserted.
- RORγ: bioRxiv version 1, October 7, 2026; under review at *Cancer Discovery*.
- Systemic immune phenotype: bioRxiv version 1, September 18, 2026.

Submission and review statuses are author-supplied. The AISTATS submissions remain under review; OIL is withdrawn from ICLR 2027. The QSP journal acceptance is separately confirmed by the author. BioRxiv links and DOI records remain distinct from journal/conference review status. The original preprint metadata was checked against bioRxiv/Crossref on September 30 and October 7, 2026; full deposited author lists remain in the BibTeX export. The nanobody manuscript retains its 2020 date, withdrawn-for-IP status, Jenthera link, and author order Philip Roche, Shayan Hajhashemi, Uri David Akavia.

The Patents section uses the author's PCT request excerpt: the hematopoietic stress invention, inventors Shayan Hajhashemi, Jonathan Cools-Lartigue, Benjamin Gordon, and Kim Ma, and applicant Rizome Biotech Inc. “Filed on WIPO” is the author-supplied status. P8341PC00 is the applicant/agent file reference, not a patent publication or application number. The preview timestamp is not a filing date. Decode Legal Inc. is the patent agent; its supplied business contacts remain public, while inventor and applicant addresses are omitted. Add a public record link once a publication number is available.

The English and French CVs use the author-approved research-focused layout, emphasizing world models, representation learning, system identification, and control. The French version was synchronized with the latest hand-edited English source on November 5, 2026 at the author's request. Both include ten works, three presentations, and WeLD as a research project below the cross-modal world-model work. See `assets/cv/README.md` for build instructions. Both public CVs omit the personal phone number and use `[at]` and `[dot]` in the personal email, without a mailto link. CV (EN/FR) links appear in every page's navigation and beneath the publications heading. Keep both CV sources and PDFs, page entries, and BibTeX consistent when metadata changes.

The homepage publication record and both CVs list:

- **Real-MVP**, invited oral presentation at SIAM Life Sciences, Cleveland, Ohio, July 6, 2026, MS11. The [official talk entry](https://meetings.siam.org/sess/dsp_talk.cfm?p=157552) and [session schedule](https://meetings.siam.org/sess/dsp_programsess.cfm?sessioncode=88781) supply event details; invited status is author-confirmed.
- **Weak-Form Distillation for Label-Free PDE Inverse Problems**, Cedrique Shum-Tim and Shayan Hajhashemi, accepted oral presentation at [World Modeling for Physics](https://wmw-aspen.github.io/), Aspen Center for Physics, Aspen, Colorado, February 28–March 5, 2027. Acceptance is author-confirmed. It is marked upcoming until the event takes place.

The November 5, 2026 update also adds **Cross-modal control in the Virtual Brain**, Mahta Ramezanian-Panahi, Shayan Hajhashemi, and Irina Rish, to the homepage, presentations list, English CV, and BibTeX. The [official MAIN 2026 abstracts](https://www.main2026.org/abstracts) list it as poster 4D in the October 30, 2026 poster session, with Mahta Ramezanian-Panahi as the listed presenter. The [program](https://www.main2026.org/program) confirms HEC Montréal. This is a conference poster presentation, not a journal paper or an invited oral presentation.

The November 5 CV follow-up preserves the author's hand-edited English source and adds **WeLD: label-free weak-form distillation for PDE inference** immediately after the cross-modal world-model project. WeLD is a research draft; template conference labels do not establish submission or acceptance. The website now also lists the exact WeLD title and four authors from the attachment, labelled Research draft, with a matching BibTeX entry. The attached manuscript PDF and its source files are not website assets.

The auxiliary publication **Neutrophil Extracellular Trap Deposition Establishes an Immunosuppressive Environment in Non-metastatic Lymph Nodes and Facilitates Heterologous Metastatic Outgrowth** was verified against the [bioRxiv API](https://api.biorxiv.org/details/biorxiv/10.64898/2026.10.23.761387) and [Crossref record](https://api.crossref.org/works/10.64898%2F2026.10.23.761387): version 1, October 28, 2026, nine authors in deposited order. It is listed as a preprint without an inferred journal review status. Scholar was inaccessible during the update; the primary records establish this addition.

The shared navigation links to Notes, Projects, Publications ([scholar](https://scholar.google.com/citations?hl=en&user=uW3aYOcAAAAJ)), [Mila](https://mila.quebec/en/directory/shayan-hajhashemi), both GitHub profiles ([shayshay42](https://github.com/shayshay42) and [carlangle](https://github.com/carlangle)), and [LinkedIn](https://ca.linkedin.com/in/hshay). The homepage names supervisors [Morgan Craig](https://morgancraiglab.com/about) and [Amin Emad](https://www.ece.mcgill.ca/~aemad2/). The PANDA note is titled “Looking for a bifurcation inside an LLM”; its existing article URL is retained.

## Project cards

The homepage Projects section lists [Sound2Image](projects/voice-laser-lab/), [Stereogram Runner](projects/stereogram-runner/), [Molecular Game of Life](projects/molecular-game-of-life/), [Read the Room](https://readtheroom.site/), [Rizome Biotech](https://www.rizomebiotech.ai/), [Finch by Cliqity](https://cliqity.org/), and [Toil Exchange](projects/toil-exchange/), in that order. Toil Exchange offers a downloadable [agent skill](skills/toil-exchange/SKILL.md). Read the Room also links to [Soud Al Kharusi's development story](https://soudkharusi.com/projects/readtheroom-app/). External card descriptions follow those project websites.

The logos use real geometry: Read the Room's chameleon, Rizome's branching medallion, and a molecular glider. Sound2Image has a cream board with a raised Lissajous trace and one direct laser beam. Small mouth, music-note, and megaphone icons sit beside it. Stereogram Runner places an extruded pixel dinosaur and cactus in front of a separate stereogram print. Its pixel masks come from Chromium's offline runner, with the BSD license and source record in `assets/projects/`. The rear image encodes the same dinosaur as a parallel-view stereogram. The external brand references are the sites' [chameleon mark](https://readtheroom.site/images/RTR-logo_Aug2025.png) and [Rizome mark](https://www.rizomebiotech.ai/favicon.png).

The Finch card loads a local mesh with the original wire crossings, beak, and separate eye. It uses a polished gunmetal finish on the notebook’s cream background. [Cliqity’s original glass model](https://cliqity.org/media/finch.glb)

Cards are ordinary links with decorative 3D views. The scenes initialize near the viewport, tilt with the pointer or keyboard focus, and remain still when idle or when reduced motion is requested. Touch gestures retain normal link and page scrolling behavior. Local PNGs preserve the appearance when JavaScript or WebGL is unavailable. The Stereogram Runner card also keeps its fallback visible until its texture loads, or if that load fails. Brand colors stay fixed when the notebook enamel changes. Re-render the previews if the geometry or lighting changes.

## Sound2Image

The Sound2Image card opens `projects/voice-laser-lab/`, a static browser build
of the separate Sound2Image project. Sound drives a six-mode membrane model;
a small mirror reflects the laser onto a projection wall. Demo tones, local
audio files, microphone input, recording, replay, and session ZIP export run in
the visitor's browser. Microphone input requires HTTPS and permission; demo tones
and files work without microphone access. This is an uncalibrated simulation,
not a physical laser controller or calibrated acoustic measurement.

Choose **Strudel** to live-code the sound that drives the laser. The optional **Piano melody (online)** preset loads piano samples when played. The lab footer links to the [corresponding source ZIP](projects/voice-laser-lab/source.zip) and [AGPL-3.0-or-later license](projects/voice-laser-lab/LICENSE.txt) for the application code.

The **Image2Sound** section below the simulator contains the inverse solver. Visitors can draw, select an outline from an image, download a fitted mono WAV or target coordinates, and replay the waveform through the same simulator.

The source project retains its Sites/Vinext build and has a separate
`npm run build:pages` export. The website contains only `dist-pages/` output,
with relative asset paths, model attribution, CC0 text, and third-party notices.
It has no app backend, login, server bundle, or API credentials. Audio worklets,
the export worker, poster, and human mesh load only when the app page opens.
The deployed directory can be served by a plain static HTTP server.

To refresh the app after source changes, run from the website root:

```sh
node tools/sync-voice-laser-lab.mjs ../voice-laser-lab
```

The source project must be available separately with its dependencies installed;
a checkout of this website already includes the runnable export. The sync helper
rebuilds the app, copies runtime assets, and removes stale hashed JS/CSS bundles.
Do not copy `.openai`, `.sites-runtime`, `.wrangler`, environment files, server
output, source maps, or local recordings into the public website.

The card's original `voice-laser-lab` model uses the shared project viewer, with
pointer/focus tilt, reduced-motion handling, and an image fallback. Its pink
membrane, silver mirror, wood rail, teal sound cue, and red projected trace are
rounded solids in the same enamel style as the other cards. To rerender its PNG,
serve the website locally and run:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs BROWSER_CHANNEL=chrome node tools/render-project-logo.mjs voice-laser-lab
```

The helper renders a 720×440 still through the actual card viewer. The same helper
accepts `readtheroom`, `rizome`, `mol-cgl`, `stereogram-runner`, `cliqity`, and `toil-exchange` when their geometry changes.

With a local server running, the browser checks cover the Sound2Image card, keyboard
navigation, reduced motion, PNG fallbacks, nested app assets, and demo playback:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs BROWSER_CHANNEL=chrome node --test tests/project-browser.test.mjs
```

The app source's existing browser acceptance suite also covers recording and
exact export replay, audio-file decoding, microphone handling, and view controls.
Run it against the nested Pages route after changing the export or asset paths.

## Stereogram Runner

The Stereogram Runner card opens `projects/stereogram-runner/`. The source folder is
still named `stereogram-studio`, but its current app is Stereogram Runner: a
dinosaur game inside a moving multicolor autostereogram.
Space or ↑ starts and jumps. On a phone, rotate to landscape and tap once
to start. Tap the playfield again to jump. The full course keeps its original
8:3 proportions. Pause and the viewing guide preserve game state.
The guide reveals a matching 3D snapshot and offers depth/spacing calibration.
Gameplay, rendering, and the personal-best score remain in the visitor's browser.

The separate app retains its Sites/Vinext build and adds `npm run build:pages`
for this static deployment. The export contains only the entry page, app and
worker bundles, CSS, favicon, and third-party notices. Historical prototype
movies, sample outputs, source maps, server code, configuration, and credentials
are excluded. The stereogram worker resolves relative to the emitted app bundle,
so the app works at its nested Pages URL. A static-only link returns to the notebook.

The published game uses the original export from `982f51f`. Its touch controls
live in `projects/stereogram-runner/mobile.js` and `mobile.css`. The separate
`stereogram-studio` checkout contains a later game design. To replace the game
with a new export, use:

```sh
node tools/sync-stereogram-runner.mjs ../stereogram-studio
```

The card separates an extruded Chromium pixel runner from a colorful stereogram
print behind it. The cactus and ground line recall the offline browser game.
Pixel shapes retain their [Chromium source and BSD license](assets/projects/chrome-runner-source.md).
The [flat stereogram](assets/projects/stereogram-texture.png) encodes the same T-Rex
with 150-pixel background separation and 128-pixel foreground separation.
The tilted thumbnail is a decorative view of that image.

Regenerate the texture with `node tools/generate-stereogram-card.mjs`. This needs
Sharp, either installed as `sharp` or supplied through `SHARP_MODULE`. The script
also uses Sharp from the neighboring Sound2Image checkout when available.
It checks exact correspondence pairs and distinct near/far repetition periods,
and writes the depth map and checksum metadata alongside the texture.
Then run `tools/render-project-logo.mjs stereogram-runner` with the usual
Playwright setup to update the 720×440 fallback. The shared viewer preserves
pointer/focus tilt and reduced-motion behavior, with the PNG shown while the
texture loads or if the texture fails.

Run `tests/stereogram-browser.test.mjs` with the same Playwright setup used for
the other project cards. Automated validation covers controls, worker loading, pause/retry, the viewing
guide, fullscreen, and responsive layout. It cannot establish human binocular
fusion or viewing comfort. Mobile layout is supported; jumping requires a keyboard.

## Sharpener controls

Click either black top holder or the chrome face to slide the pencil clamp forward on its rails. Click the clear shavings bin to pull it out, or the rear crank to turn it. Click the holder or bin again to close it. The **Holder**, **Bin**, and **Turn handle** buttons offer the same actions.

Drag the model to rotate it, or focus it and use the arrow keys. Home resets the view; H toggles the holder, B toggles the bin, and Enter or Space turns the crank. A drag never activates the part it started on, and vertical touch movement still scrolls the page. Reduced-motion mode opens parts instantly and advances the crank one step. The scene renders on demand and stays still when idle.

Red, blue, black, and green enamel choices persist across the site. The picker colors the sharpener’s painted parts, the notebook accent, and the portrait’s fleece. Blue restores the original photograph; the other sweater colors preserve its fabric texture, face, and details. Each sharpener color has a matching static preview when WebGL is unavailable. The PNG previews and exported GLB are regenerated from the same model. Direct-part interaction and fallback checks run with the browser-test setup below, using `tests/sharpener-browser.test.mjs`.

The model uses one rounded shell with front and rear drawer openings, an aligned bowed chrome face, short feed tabs, four low rubber pads, and a flat rear crank with a ribbed grip. The clear bin can be seen through from either end; the upper housing remains opaque enamel. The clamp moves forward 0.5 model units; the bin moves 0.7 units, carrying its label and shavings. The motion follows the [CARL loading instructions](https://www.carlmfg.com/faq/pencil-sharpener). The fallback PNGs use the same geometry, view, and lighting; regenerate them when the model changes. The GLB is an export for editing in other 3D tools; the homepage generates geometry directly from `sharpener-model.js`.

## PANDA figure regeneration

The PANDA panels are redrawn from a small, frozen data extract shipped with the site. They do not require PANDA, a GPU, the original activation arrays, or retraining. With NumPy and Matplotlib installed:

```sh
python3 assets/panda-steering/generate_figures.py
```

See `assets/panda-steering/README.md` for exact figure selections and provenance. The two control panels stack vertically on mobile; every panel links to its full-resolution PNG and a PDF download. The toy phase portrait is explicitly labeled as a separate mathematical example. The cyclic PANDA forecast comes from the H8 linear output-head intervention; the feedback experiment did not establish a Hopf or Neimark–Sacker bifurcation.

## Content and visual references

The research bio and interests come from https://github.com/shayshay42 . Project descriptions use the linked public repository descriptions:

- https://github.com/shayshay42/glioma_ddri
- https://github.com/shayshay42/neural_ode_benchmark
- https://github.com/shayshay42/spatial_transcriptomics_playground

Angel-5 appearance reference: https://www.carlmfg.com/angel-5-pencil-sharpener/ . The 3D geometry and earlier SVG are original stylized models, not dimensioned replicas; this personal site is not affiliated with CARL.

## GitHub Pages

This is a static site with relative asset paths and a `.nojekyll` file. Pages uses **Deploy from a branch → main → /(root)** in `shayshay42/shayshay42.github.io`. No application server or build step is required. The live site is https://shayshay42.github.io/ and the playground is https://shayshay42.github.io/projects/molecular-game-of-life/.

## Molecular Game of Life

The playground is a browser implementation of the original molecular Conway app. It parses SMILES, adds explicit hydrogens, and uses binary bond adjacency as the starting pattern in a 100×100 grid. The original centering convention is retained, and every generation applies synchronous B3/S23 rules with wrapping edges. Molecules above 100 atoms including hydrogens are rejected. Atom order is retained; no canonicalization or atom sorting is applied. RDKit versions and live PubChem records can differ from historical runs, so the fixed examples record their exact SMILES for reproducibility.

Name searches go directly to PubChem PUG REST when submitted. Results are cached in memory for the current tab, stale requests are cancelled, and a failed search preserves the current simulation. Explicit SMILES and the five examples need no PubChem connection. RDKit.js `2026.3.6` is pinned locally; its roughly 7.4 MB runtime loads only on the playground. Once those website assets are loaded, parsing and simulation run locally. See `assets/vendor/rdkit-2026.3.6/README.md` for source, license, and checksums. No Python, RDKit installation, API key, or database is needed to serve the site.

The page starts with pemoline paused. Play/Pause, Step, Reset, and the speed slider control the canvas; hiding the tab pauses playback. Reset restores the selected molecule's original adjacency grid. With JavaScript disabled, the explanation remains readable. If chemistry loading fails, the page offers a retry.

Core validation uses Node 22+ and the vendored chemistry runtime:

```sh
node --test tests/molecular-life.test.mjs
```

The browser acceptance suite uses Playwright and a running local server. Install Playwright in a separate tools directory, then point `PLAYWRIGHT_MODULE` to its `index.mjs`; set `BROWSER_CHANNEL=chrome` to use an installed Chrome, or install Playwright Chromium. `BASE_URL` can target a local preview or the published site:

```sh
PLAYWRIGHT_MODULE=/path/to/tools/node_modules/playwright/index.mjs BROWSER_CHANNEL=chrome node --test tests/molecular-browser.test.mjs
```

Use the same setup with `tests/portrait-browser.test.mjs` to check portrait tilt, keyboard navigation, reduced motion, responsive layout, and JavaScript/WebGL fallbacks.
