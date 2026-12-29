# Forma — project architecture

Forma is a browser-based character editor. Build with `npm ci` and `npm run build`. The build emits `dist/`; serve over HTTP(S), with WebGL 2, workers and local browser storage enabled. The desktop editor and narrow-screen panels share a single scene. Files and generated geometry stay on the user's device unless downloaded.

## Ownership and data flow

- `src/App.tsx` owns workspace selection, edit history, favorites/presets, draft and named project operations, and export dialogs. `src/model.ts` defines the version-1 serializable recipe, catalogs, parameter defaults and parser. `src/components/{Library,Inspector,Controls,Viewport}.tsx` and `src/hooks.ts` provide controls. `src/index.css` defines layout and responsive styles. `index.html` and `public/favicon.svg` set branding.
- `src/engine/Studio.ts` owns one Three.js scene, camera, WebGL renderer, humanoid, skeleton helper, lights and floor. Changing workspaces reframes the same subject. Orbit, pan, zoom and motion playback do not require a new character. Editing geometry schedules a rebuild. The new rig, independently generated clothing and groom are fitted in the same bind space. Superseded resources are retired after replacement. `math.ts` builds indexed surfaces and weighted swept trim. `lod.ts` creates lighter preview indices for motion/navigation without discarding the detailed mesh needed for export.
- `template.ts` and `topology.worker.ts` read `public/data/form.bin` (gzip; little-endian header size, padded JSON header, aligned typed arrays), map UV seams and subdivided topology, and consolidate skin influences. Typed buffers return from the worker. Rendering and most procedural fitting/simulation run on the main thread.
- `human.ts`, `details.ts`, `animation.ts`, `materials.ts`, `patterns.ts`, `wardrobe.ts`, `hair.ts`, `plaits.ts`, `simulation.ts` and `envelope.ts` provide the engines described in the accompanying technical notes. `public/library/` contains render-derived garment and hairstyle thumbnails. `public/presets/` contains illustrative portrait art for the presets, not the live viewport.

## Storage and interchange

The local draft is `forma:v1:draft`. Named saves use IndexedDB via idb-keyval. Favorites and custom looks use localStorage. A `.forma.json` file stores model parameters, garment settings, pose, animation phase, camera and lighting; geometry is regenerated deterministically from the bundled data, not stored as raw vertex buffers. Use a project file for future editing and a GLB/glTF for interchange. Physics velocities and UI panel/undo state are ephemeral. Local browser data is not cloud storage.

`portable.ts` constructs an independent metre-space export scene, puts the skeleton root first, remaps and consolidates weights, prepares mesh normals/tangents and clamps colors. `write.ts` serializes to GLB or embedded glTF, reparses with GLTFLoader into a clean scene and samples included clips, checks attributes, bone count, morphs and bounds before download. PNG outputs the current canvas without the floor. Engine-specific shader hooks, camera tools, the procedural controls and the runtime physics solver are not part of standard glTF.

## Asset provenance

The editor, scene integration, panel generators, procedural hair paths, motion solver and application logic were built for this project. The anatomical topology, weight and joint data, shape deltas and skin imagery are adapted from CC0 MakeHuman data distributed through `ara3d-data` 1.4.0. The app does **not** claim hand-authorship of that underlying human data. No prebuilt clothing, hair engine, motion-capture clips or third-party studio UI is loaded at runtime. See `CHARACTER_ENGINE.md` for provenance and limits.
