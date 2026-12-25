=== OpenVision ===
Contributors: nastycodes
Tags: 3d, product configurator, three.js, woocommerce, animation
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 0.1.1
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Interactive 3D scenes made in a visual editor: import models, set materials, light and animations, and build product configurators.

== Description ==

OpenVision puts interactive 3D on your website: products, rooms or anything else. It needs no account, and nothing is loaded from other servers.

**Version 0.1.1 is a preview.** Try it on a copy of your site first.

= Scenes =

* Import of GLB, glTF, FBX, OBJ, STL and PLY models, HDR and EXR light, and textures.
* Physically based materials, environments, soft shadows, ambient occlusion and bloom.
* A timeline for objects, parts of models, lights and the camera, and the animations in your models.
* Functions: decide what a click, a hover, the start or the end of an animation does.
* One shortcode for the block editor, NCanvas and other page builders: [openvision id="12"]

= AI =

* With the AI of WordPress 7.0 or later: choose a model or a picture, say what you want, and get a finished scene that you can refine.

= Configurator =

* Steps with options that change the scene, and conditions between them.
* With WooCommerce, options have prices, the total follows every step, and the configuration goes into the cart and the order.
* Without WooCommerce there are no prices, and the last button sends the configuration by mail or to a page.

= For developers =

* A filter for the rights, and events for your own JavaScript.

== External services ==

OpenVision sends nothing to its author and does not track anybody. Scenes, models and scripts come from your own site. It uses two other services:

* **Your AI provider.** When you create a scene with AI, your description and the names, sizes and parts of the objects are sent through WordPress to the provider that you have connected there. Files are not sent. Its terms and privacy policy apply.
* **GitHub.** When an administrator opens the dialog with the version, and twice a day together with the updates of other plugins, your server asks github.com for the newest release of OpenVision, and downloads it when you install it. GitHub receives the IP address of your server. [Terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service), [privacy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)

The interface links to the website of the author, to GitHub and to a page for donations. Nothing is loaded from them.

== Source code ==

The scripts and styles in `dist` are compiled. Their sources are in the folder `source` of the plugin and on GitHub: [nastycodes-Software/OpenVision](https://github.com/nastycodes-Software/OpenVision). To build them with Node 20 or later, name the plugin's folder `plugin`, move `source` beside it as `web`, and run `npm ci` and `npm run build` there. React comes from WordPress. The licenses of the packages they contain are in `dist/licenses.txt`.

== Installation ==

1. Upload the ZIP file under Plugins → Add New and activate it.
2. Open OpenVision and create a scene, empty or from an example.
3. Put its shortcode on a page.

== Frequently Asked Questions ==

= I changed a scene, but the page shows the old one. Why? =

The scene is part of the page. Empty the cache of your cache plugin.

= Do I need WooCommerce? =

No. Only prices, the cart and orders need it.

= Can I deactivate the plugin while I sell configured products? =

Better not. Without it, WooCommerce sells the product as an ordinary one, at the base price and without options.

= What happens when I delete the plugin? =

Its scenes are deleted. Imported files stay in the media library, products and orders in the shop.

= Who can edit scenes? =

Editors and administrators. The filter `openvision_capability` changes that.

= Can visitors see hidden objects? =

Not in the scene, but everything in a scene is public, hidden objects and the model files too.

== Screenshots ==

1. The editor: the parts of a table on the left, the scene in the middle, its settings on the right.
2. The steps and options of a configurator, with prices.
3. The timeline of an animation.
4. A configurator on the website, with its options and the price.
5. All scenes, in dark mode.

== Changelog ==

= 0.1.1 =
* New versions can be installed from the dialog behind the version, and under Plugins.
* Stage scenes with the AI of WordPress.
* Fixed: without effects, surfaces were missing on NVIDIA cards.

= 0.1.0 =
* First version.
