# Roadmap

What OpenVision 0.1.0 can do, what is missing, and what comes next. It is a preview: tested by hand and
with self-checks, but not yet on many sites.

## State

- [x] Import of GLB, glTF, FBX, OBJ, STL and PLY models, HDR and EXR light, and textures
- [x] Editor for objects, materials, light and rendering, with undo
- [x] Animations on a timeline, and those that come with a model
- [x] Functions for clicks, hovers and animations
- [x] Configurator with steps, options and conditions
- [x] Prices, products, cart and orders with WooCommerce
- [x] Interface in English and German, light and dark
- [x] Clean removal

## Next

- [ ] A block for the block editor, with a preview
- [ ] Self-check inside WordPress on every change in GitHub Actions
- [ ] Tests for the interface

## Known limits

- **three.js stays at 0.187** for now: 0.188 has no ambient occlusion for WebGL any more.
- **KTX2 textures** are not supported.
- **Large models** are slow on phones. Aim for less than 10 MB.
- **Caches:** the scene is part of the page. If a cache plugin stores whole pages, empty its cache after
  you have changed a scene.
- **Networks** are supported in the code for removal, but not tested.
