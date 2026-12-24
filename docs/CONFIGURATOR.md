# Configurator

How to turn a scene into a configurator, with or without a shop.

- [Build it](#build-it)
- [Sell with WooCommerce](#sell-with-woocommerce)
- [Without a shop](#without-a-shop)
- [Good to know](#good-to-know)

## Build it

1. Import the model. Click it, and once more to select a single part.
2. Open **Configurator**, add a step, and add its options. Under "What changes in the scene", say what an
   option shows, hides, or paints in another material.
3. "Only with …" offers an option or a whole step only together with certain earlier options.
4. Put the shortcode of the scene on a page.

## Sell with WooCommerce

1. Set the base price and the surcharges of the options.
2. Choose **Create the product**. Its page shows the configurator in place of the usual button.

From then on the base price is the price of that product in WooCommerce. To sell one certain
configuration as a product of its own, choose it in the preview and use **Create as a product**.

The browser only sends which options were chosen. The server checks whether they are possible together and
calculates the price itself, for the cart and again whenever the cart is loaded. If a configuration is no
longer possible, because you have changed the scene, it leaves the cart with a message.

## Without a shop

Give the last button an address. A `mailto:` address gets the configuration as the text of the mail, a
page gets it as `?configuration=…`. There are no prices.

## Good to know

- Keep the plugin active while you sell configured products. Without it, WooCommerce sells the product as
  an ordinary one, at the base price and without options.
- The scene is part of the page. If a cache plugin stores whole pages, empty its cache after you have
  changed a scene.
- Everything in a scene is public, hidden objects and the model files too.
- Large models are slow on phones. Aim for less than 10 MB. Draco and Meshopt compression are supported,
  KTX2 textures are not.
