# Development

How to work on OpenVision itself. For themes and plugins that use it, see [API.md](API.md). How the parts
fit together is described in [ARCHITECTURE.md](ARCHITECTURE.md).

- [Set up](#set-up)
- [Commands](#commands)
- [Where things are](#where-things-are)
- [Recipes](#recipes)
- [Tests](#tests)
- [Release](#release)

## Set up

You need PHP 8.2 or later with `zip`, Node 22.18 or later, and a WordPress site for tests with
[LocalWP](https://localwp.com), with WooCommerce for the part about the shop. There is no Composer.

```bash
# In web/
npm ci
npm run build

# From the root of the repository: make the plugin available to the site, and activate it
ln -s "$PWD/plugin" "/path/to/site/wp-content/plugins/openvision"
bin/local-wp.sh plugin activate openvision
```

Never delete the plugin in the admin of this site: WordPress would follow the link and delete your
source code. Test installation and deletion with the ZIP, on another site.

## Commands

Each script explains itself with `--help`; for `bin/local-wp.sh` it is `-h`.

| Command | Purpose |
|---------|---------|
| `bin/check.sh` | Syntax of PHP, types, and the self-check of prices and animation. With `--site` also the self-check in WordPress |
| `bin/build.sh` | Builds the interface and packs `build/openvision-<version>.zip` |
| `bin/test-package.sh` | Runs [Plugin Check](https://wordpress.org/plugins/plugin-check/) on the ZIP. It has to be free of errors and warnings |
| `bin/i18n.sh` | Updates the German translation of the PHP part |
| `bin/local-wp.sh` | WP-CLI for the LocalWP site. `OPENVISION_WP_PATH` chooses another site |

In `web/`:

| Command | Purpose |
|---------|---------|
| `npm run build` | Checks the types and builds the interface and the scene into `plugin/dist` |
| `npm run typecheck` | Checks the types only |

There is no development server: the interface needs the login and the configuration of WordPress.

## Where things are

| You want to change | Look at |
|--------------------|---------|
| What is stored, and how it is checked | `plugin/app/Store.php` |
| A setting: its default and its limits | `plugin/resources/schema.json`, `web/src/scene/types.ts` |
| The rules of the configurator | `plugin/app/Configurator.php` and `web/src/scene/configurator.ts` |
| Product, cart and order | `plugin/app/Shop.php` |
| What a visitor gets | `plugin/app/Front.php`, `web/src/scene` |
| How the scene is drawn | `web/src/scene/stage.ts` |
| The examples and materials to start from | `web/src/lib/templates.ts`, `web/src/lib/materials.ts` |
| The import of models | `web/src/lib/import.ts` |
| The pages and the editor | `web/src/screens`, `web/src/components` |
| The frame around the pages | `web/src/components/AppShell.tsx` |
| Colours and base styles of the interface | `web/src/index.css` |

## Recipes

### A text

| Where it appears | File |
|------------------|------|
| In the interface | `web/src/lib/i18n.ts` |
| In the scene | `web/src/scene/text.ts` |
| In PHP | `__('…', 'openvision')`, then run `bin/i18n.sh` and translate it in `plugin/languages/openvision-de_DE.po` |

### A setting of a scene

1. Add it to `plugin/resources/schema.json` with a default and limits, and to `web/src/scene/types.ts`.
2. Use it in `web/src/scene`.
3. Add its control to the panel in `web/src/components` it belongs to, with a text in both languages.

Scenes that exist already get the default.

### A package with code of others

`bin/build.sh` collects the licenses of all packages. If a package contains copies of other projects, as
three.js does, add their licenses to `web/LICENSES.txt`.

## Tests

| Test | Checks |
|------|--------|
| `tests/scene.mjs` | Prices, conditions and the timeline, as the browser calculates them |
| `tests/check.php` | Inside WordPress: rights, checks of the input, what a visitor receives. With WooCommerce also product, cart and order. It removes what it creates and empties the cart |

There are no tests of the interface yet. Before a release, click through this on a new site:

1. Install the ZIP, create a scene from each example, and import a model with its textures.
2. Change materials, light and an animation, and put the shortcode on a page.
3. With WooCommerce: create the product of the configurator and publish it.
4. Open both pages signed out, also at the width of a phone. Order a configuration.
5. Delete the plugin. No post with the type `openvision_scene` is left, files and products are.

## Release

1. Set the version in `plugin/openvision.php` (twice), `plugin/readme.txt` and `web/package.json`.
   `bin/build.sh` stops if they differ.
2. Add the changes to the changelog in `plugin/readme.txt`, and update [ROADMAP.md](ROADMAP.md).
3. Commit. Run `bin/check.sh --site`, `bin/build.sh`, `bin/test-package.sh` and the round above.
4. Push, and start the workflow "Release" on GitHub (Actions > Release > Run workflow). It builds the
   ZIP and publishes it as the release `v<version>`, before 1.0 as a pre-release.
   The dialog behind the version at the bottom of the interface shows the number of this build and its
   commit.

Every website with OpenVision then offers the new version, because `app/Updater.php` reads the
newest release: its tag has to be `v<version>`, and its ZIP `openvision-<version>.zip`. A plugin folder that
is a link, as in development, is not replaced.

WordPress.org does not allow updates from elsewhere. Before a submission there, remove that class and
the header `Update URI` in `openvision.php`.

`.wordpress-org` contains the icons, banners and screenshots for the page on WordPress.org. They are not
part of the ZIP. `readme.txt` has the captions of the screenshots.
