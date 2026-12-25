<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo/logo-dark.svg">
    <img src="docs/logo/logo.svg" alt="OpenVision" height="48">
  </picture>
</h1>

Interactive 3D scenes for WordPress: products, rooms or anything else. A visual editor for models,
materials, light and animations, and product configurators that sell through WooCommerce.

> **Version 0.1.1 is a preview.** Try it on a copy of your site first.
> [What works and what is missing](docs/ROADMAP.md)

## What it does

**Scenes**

- Import of GLB, glTF, FBX, OBJ with MTL, STL and PLY models, HDR and EXR light, and PNG, JPEG and WebP
  textures. Other formats become GLB in your browser, so visitors load one compact file.
- Physically based materials with textures, clear coat, glass, sheen and glow. Eighteen to start from,
  or take one out of a model and change it.
- Six environments or your own, five kinds of light, soft shadows, ambient occlusion, bloom and fog.
- A timeline for objects, parts of models, lights and the camera, and the animations in your models.
- Functions: a click, a hover, or the start or end of an animation shows, hides, paints, plays, moves
  the camera, shows a text, opens a link, or sends an event to your own JavaScript.
- With the AI of WordPress 7.0 or later: choose a model or a picture, say what you want, and get light,
  colours, camera, motion and hotspots. Refine it in words or by hand. Works with
  [Ollama](https://wordpress.org/plugins/ai-provider-for-ollama/) on your own computer.

**Configurator**

- Steps with options that change the scene. Options and steps can depend on earlier choices.
- With WooCommerce, options have prices, the total follows every step, and one click creates the
  product. The configuration goes into the cart and the order.
- Without WooCommerce there are no prices, and the last button sends the configuration by mail or to a
  page.

**Website**

- One shortcode, `[openvision id="12"]`, for the block editor (block "Shortcode"),
  [NCanvas](https://github.com/nastycodes-Software/NCanvas) and wherever else shortcodes run.
- Scenes load when they come into view, behind a picture that is there at once.
- No account, and visitors load nothing from other servers.
- An interface in English and German, light and dark.

## Install

Requires PHP 8.2 and WordPress 6.6, or later. Download the ZIP of a
[release](https://github.com/nastycodes-Software/OpenVision/releases), or build it yourself, which needs
Node 20 and the PHP extension `zip`:

```bash
bin/build.sh        # creates build/openvision-0.1.1.zip
```

Upload it under Plugins → Add New, activate it, and open **OpenVision**. Or with WP-CLI:

```bash
wp plugin install build/openvision-0.1.1.zip --activate
```

New versions appear in OpenVision itself: open the dialog behind the version at the bottom and choose
**Install**. They are listed under Plugins as well.

The example "Product configurator" shows most of what is possible. How to build one for your own product
is described in [Configurator](docs/CONFIGURATOR.md).

## Use it in code

```php
// Let only administrators edit scenes.
add_filter('openvision_capability', fn (): string => 'manage_options');
```

```js
// Follow what a visitor chooses in a configurator.
document.addEventListener('openvision:change', ({ detail }) => console.log(detail.selection, detail.price));
```

## Documentation

| For | Document | Content |
|-----|----------|---------|
| Shops and editors | [Configurator](docs/CONFIGURATOR.md) | From the model to the product in the shop, and what to know before you sell |
| Themes and plugins | [PHP and JavaScript API](docs/API.md) | Shortcode, filter and events |
| Contributors | [Development](docs/DEVELOPMENT.md) | Set up, commands, where things are, recipes, tests, release |
| Contributors | [Architecture](docs/ARCHITECTURE.md) | Parts, data model and the reasons behind them |
| Everybody | [Roadmap](docs/ROADMAP.md) | State, known limits, next steps |

[CONTRIBUTING.md](CONTRIBUTING.md) describes how to send a change, [SECURITY.md](SECURITY.md) how to
report a vulnerability.

## License

Copyright (C) 2026 nasty.codes Software

[GPLv2 or later](LICENSE). It contains work by others under licenses that fit it:

| Part | License |
|------|---------|
| Fonts of the interface: Bricolage Grotesque, Instrument Sans, JetBrains Mono | SIL Open Font License 1.1 |
| Packages in the compiled scripts, such as three.js, and what they contain | Listed with their licenses in `dist/licenses.txt` of the ZIP |
