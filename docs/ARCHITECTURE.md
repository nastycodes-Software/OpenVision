# Architecture

How OpenVision is built, and why. For step-by-step instructions see [DEVELOPMENT.md](DEVELOPMENT.md).

- [Parts](#parts)
- [Life of a request](#life-of-a-request)
- [Data model](#data-model)
- [Files](#files)
- [One script for the scene](#one-script-for-the-scene)
- [Configurator and shop](#configurator-and-shop)
- [Interface](#interface)
- [Security](#security)

## Parts

```
 Visitors                    WooCommerce               Interface (React)
 [openvision id="12"]        product, cart, order      web/src → REST openvision/v1
     │                            │                         │
 app/Front  ◄───────────────  app/Shop                 app/Admin, app/Api
     │                            │                         │
     │                       app/Configurator               │
     └──────────────┬─────────────┴─────────────────────────┘
                    ▼
                app/Store
                    │
        posts, attachments and their meta
```

| Class | Concern |
|-------|---------|
| `Plugin` | Hooks, translation, and one of the filters |
| `Store` | Scenes and files: reads, checks and writes them |
| `Configurator` | The rules of a configurator: what can be chosen together, and what it costs |
| `Shop` | Product, cart and order. Only registered while WooCommerce is active |
| `Api` | REST routes for the interface. They only call `Store`, `Shop` and `Assistant` |
| `Assistant` | What the AI is asked for: the plan of a scene |
| `Updater` | New versions from the releases on GitHub, which WordPress installs |
| `Ai` | The AI client of WordPress |
| `Front` | The shortcode |
| `Admin` | Menu, and the page that shows the interface |

There is no Composer: `openvision.php` loads the nine classes by their name.

## Life of a request

**A visitor opens a page with a scene.** `Front` writes the scene into the page as JSON, together with its
preview picture. `resources/front.js` loads `dist/scene.js` when the scene comes close to view, and the
picture stays until the scene is ready. Only the files of the models and textures are requested
afterwards, so a page from a cache works. The price: after a change of the scene, that cache has to be
emptied.

**Somebody edits a scene.** The interface reads it with `GET /scenes/{id}` and sends all of it when it is
saved. The answer is the stored version. An incomplete request is refused, so it cannot empty a scene.

**Somebody uses AI.** The editor puts the chosen file into the scene, measures it, and sends its name, size and
parts with the wish to `/ai/scene`. The model answers with a plan in words such as "front-left" and
"close", checked against a schema. `web/src/lib/compose.ts` calculates the scene from it, so nothing stands in the
object or hides it. The result is one step to undo, and stored like any other change. A further wish only
asks for what changes in the plan.

The REST routes exist for the interface only. They are not listed in the index of WordPress and may
change with every version.

## Data model

There are no tables. Everything is content of WordPress, so exports, backups and copies of a site
contain it.

| What | Stored as |
|------|-----------|
| Scene | Post type `openvision_scene`, content as JSON in the meta `_openvision_content`, picture in `_openvision_preview` |
| File | Attachment in the media library, its kind (`model`, `environment`, `texture`) in the meta `_openvision_asset` |
| Product of a scene | Meta `_openvision_product` on the scene and `_openvision_scene_id` on the product |
| Chosen options of an order | Readable meta of the item, and `_openvision_selection` to order it again |

`plugin/resources/schema.json` describes a scene with defaults and limits. `Store` checks stored scenes
against it when it reads them too: a scene from an older version gets the defaults of new settings, and
there is no migration.

Deleting the plugin deletes the scenes. Files stay in the media library, products and orders in the shop.

## Files

Visitors need one loader only: whatever is imported becomes GLB in the browser of the editor
(`web/src/lib/import.ts`), and its textures go into it. The converters for the other formats are only
loaded for an import. The decoder for Draco is a file of its own in `dist/draco`, loaded for models
compressed with it.

## One script for the scene

`web/src/scene` becomes `dist/scene.js`, one classic script without React. The editor is built from the
same files, so it cannot differ from the website. The script is not a module, because page builders show
previews in frames without an origin, and those refuse modules. What it shows is inside a shadow root, so
the styles of a theme cannot reach it.

## Configurator and shop

The rules exist twice: in `web/src/scene/configurator.ts`, so the scene answers at once, and in
`app/Configurator.php`, because a price from the browser cannot be trusted. `tests/configurator.json` has
the cases that both have to pass.

The browser only sends the chosen options. `Shop` checks them and adds their price to the price of the
product when they go into the cart, and again whenever the cart is loaded.

## Interface

The interface is an iframe in `admin.php?page=openvision`, so styles of the admin and of other plugins
cannot reach it. React comes from WordPress, which is why 6.6 is the oldest version. The router uses the
part of the address after `#`. The design comes from
[NCanvas](https://github.com/nastycodes-Software/NCanvas).

## Security

- Every REST route checks the capability from `openvision_capability`, and `upload_files` for uploads.
  Creating products needs the rights of WooCommerce. WordPress checks the nonce.
- `Store` checks all input: scenes against the schema, pictures and uploaded models by their first bytes.
- `Front` writes the data for the script into an attribute, without characters that could end it. The
  script sets texts as text, not as HTML.
- Everything in a scene is public, hidden objects and the model files too.
