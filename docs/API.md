# PHP and JavaScript API

What themes and plugins can use. It is a preview like the plugin itself: names may still change.

- [Shortcode](#shortcode)
- [Filter](#filter)
- [Events](#events)

## Shortcode

```
[openvision id="12"]
```

`id` is the number of the scene. The overview and the editor show the shortcode ready to copy. In PHP:

```php
echo do_shortcode('[openvision id="12"]');
```

If there is no scene with this number, visitors see nothing, and editors see a message.

## Filter

### `openvision_capability`

The capability somebody needs to edit scenes. Default: `edit_pages`, which editors and administrators
have. Uploading files also needs `upload_files`, creating products `edit_products` and
`publish_products`.

```php
add_filter('openvision_capability', fn (): string => 'manage_options');
```

## Events

A scene sends events that bubble up to the page:

```js
document.addEventListener('openvision:event', ({ detail }) => console.log(detail.name));
document.addEventListener('openvision:change', ({ detail }) => console.log(detail.selection, detail.price));
```

| Event | When | `detail` |
|-------|------|----------|
| `openvision:event` | The action "Send an event" runs | `name`: the name from the editor |
| `openvision:change` | The choice in a configurator changes | `selection`: the options by step, `{"step": ["option"]}`. `price`: base price and surcharges as entered in the shop, or `null` without WooCommerce |
