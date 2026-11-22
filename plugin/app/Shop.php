<?php

declare(strict_types=1);

namespace OpenVision;

/**
 * Configurators in WooCommerce. A scene can have one product. Its price in WooCommerce is the base price,
 * and the chosen options are added on the server, never taken from the browser.
 */
final class Shop
{
    /** On a scene: its product. */
    private const PRODUCT = '_openvision_product';
    /** On a product: the scene that configures it. */
    private const SCENE = '_openvision_scene_id';
    /** On an item of an order: the chosen options, to order them again. */
    private const SELECTION = '_openvision_selection';

    public static function active(): bool
    {
        return class_exists('WooCommerce');
    }

    public static function register(): void
    {
        add_action('before_woocommerce_init', static function (): void {
            foreach (['custom_order_tables', 'cart_checkout_blocks'] as $feature) {
                \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility($feature, OPENVISION_FILE, true);
            }
        });

        // The cart.
        add_filter('woocommerce_add_cart_item_data', [self::class, 'add'], 10, 2);
        add_filter('woocommerce_add_cart_item', [self::class, 'price']);
        add_filter('woocommerce_get_cart_item_from_session', [self::class, 'price']);
        add_filter('woocommerce_add_order_again_cart_item', [self::class, 'price']);
        add_filter('woocommerce_pre_remove_cart_item_from_session', [self::class, 'outdated'], 10, 4);
        add_filter('woocommerce_get_item_data', [self::class, 'describe'], 10, 2);
        add_action('woocommerce_checkout_create_order_line_item', [self::class, 'order'], 10, 3);
        add_filter('woocommerce_order_again_cart_item_data', [self::class, 'again'], 10, 2);

        // The configurator takes the place of the button, which would add the product without options.
        add_action('woocommerce_simple_add_to_cart', [self::class, 'form'], 1);
        // For the next product on the same page.
        add_action('woocommerce_simple_add_to_cart', static fn (): bool => add_action('woocommerce_simple_add_to_cart', 'woocommerce_simple_add_to_cart', 30), 31);
        foreach (['woocommerce/add-to-cart-form', 'woocommerce/add-to-cart-with-options'] as $block) {
            add_filter("render_block_{$block}", [self::class, 'formBlock'], 10, 3);
        }
        add_filter('woocommerce_product_supports', static fn (bool $supports, string $feature, \WC_Product $product): bool => $supports && !($feature === 'ajax_add_to_cart' && self::sceneOf($product->get_id())), 10, 3);
        add_filter('woocommerce_product_has_options', static fn (bool $has, \WC_Product $product): bool => $has || self::sceneOf($product->get_id()) > 0, 10, 2);
        add_filter('woocommerce_product_add_to_cart_url', static fn (string $url, \WC_Product $product): string => self::sceneOf($product->get_id()) ? $product->get_permalink() : $url, 10, 2);
        add_filter('woocommerce_product_add_to_cart_text', static fn (string $text, \WC_Product $product): string => self::sceneOf($product->get_id()) ? __('Configure', 'openvision') : $text, 10, 2);
    }

    // ── What the editor and the scene need ──────────────────────

    /**
     * @param array<string, mixed> $content
     * @return ?array<string, mixed> null without a shop, and then nothing shows a price
     */
    public static function data(int $scene, array $content, ?\WC_Product $product = null): ?array
    {
        if (!self::active()) {
            return null;
        }
        $product ??= self::product($scene);
        $priced = $product ?? new \WC_Product_Simple();

        return [
            'base' => $product ? (float) $product->get_price() : $content['configurator']['basePrice'],
            // Turns a price as it is entered into one as it is shown, with or without tax.
            'factor' => (float) wc_get_price_to_display($priced, ['price' => 1_000_000]) / 1_000_000,
            'suffix' => str_contains((string) get_option('woocommerce_price_display_suffix'), '{') ? '' : trim(wp_strip_all_tags($priced->get_price_suffix())),
            'format' => [
                'symbol' => html_entity_decode(get_woocommerce_currency_symbol(), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
                'pattern' => html_entity_decode(get_woocommerce_price_format(), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
                'decimals' => wc_get_price_decimals(),
                'decimal' => wc_get_price_decimal_separator(),
                'thousand' => wc_get_price_thousand_separator(),
            ],
            'cart' => wc_get_cart_url(),
            'product' => $product === null ? null : [
                'id' => $product->get_id(),
                'name' => $product->get_name(),
                'url' => $product->get_permalink(),
                'public' => $product->get_status() === 'publish',
                'available' => $product->is_purchasable() && $product->is_in_stock(),
            ],
        ];
    }

    private static function product(int $scene): ?\WC_Product
    {
        $product = wc_get_product((int) get_post_meta($scene, self::PRODUCT, true));

        return $product && $product->get_status() !== 'trash' && self::sceneOf($product->get_id()) === $scene ? $product : null;
    }

    private static function sceneOf(int $product): int
    {
        return (int) get_post_meta($product, self::SCENE, true);
    }

    /**
     * Creates the product visitors configure, or with a `selection` a product of its own for exactly this configuration.
     *
     * @param array<string, mixed> $data
     */
    public static function create(int $scene, array $data): array|\WP_Error
    {
        if (!self::active()) {
            return new \WP_Error('openvision_shop', __('WooCommerce is not active.', 'openvision'), ['status' => 409]);
        }
        $publish = (bool) ($data['publish'] ?? false);
        if (!current_user_can('edit_products') || ($publish && !current_user_can('publish_products'))) {
            return new \WP_Error('openvision_forbidden', __('You are not allowed to create products.', 'openvision'), ['status' => 403]);
        }
        $post = Store::post($scene);
        $configurator = $post ? Store::content($scene)['configurator'] : null;
        $fixed = isset($data['selection']);
        $result = $fixed && $configurator ? Configurator::evaluate($configurator, $data['selection']) : null;
        if ($configurator === null || !$configurator['enabled'] || $configurator['steps'] === [] || ($fixed && $result === null)) {
            return new \WP_Error('openvision_configuration', __('This configuration is not complete. Save the scene and try again.', 'openvision'), ['status' => 422]);
        }
        $existing = self::product($scene);
        if (!$fixed && $existing) {
            return new \WP_Error('openvision_product', __('This scene has a product already.', 'openvision'), ['status' => 409]);
        }

        $product = new \WC_Product_Simple();
        $product->set_name(sanitize_text_field((string) ($data['name'] ?? '')) ?: Store::title($post));
        $product->set_status($publish ? 'publish' : 'draft');
        $base = $existing ? (float) $existing->get_regular_price() : $configurator['basePrice'];
        $product->set_regular_price(wc_format_decimal(max(0, $base + ($result['extra'] ?? 0)), wc_get_price_decimals()));
        if ($result) {
            $product->set_short_description('<ul>' . implode('', array_map(static fn (array $line): string => '<li>' . esc_html(self::line($line)) . '</li>', $result['lines'])) . '</ul>');
        } else {
            $product->update_meta_data(self::SCENE, (string) $scene);
        }
        $product->set_image_id(self::image($data['image'] ?? null, $product->get_name()));
        $id = $product->save();
        if (!$fixed) {
            update_post_meta($scene, self::PRODUCT, $id);
        }

        return [
            'id' => $id,
            'edit' => admin_url("post.php?post={$id}&action=edit"),
            'shop' => self::data($scene, ['configurator' => $configurator]),
        ];
    }

    /** Puts a picture of the scene into the media library. @return int|string its number, or '' for none */
    private static function image(mixed $data, string $name): int|string
    {
        $picture = current_user_can('upload_files') ? Store::picture($data, 6_000_000) : null;
        if ($picture === null) {
            return '';
        }
        $file = wp_upload_bits((sanitize_title($name) ?: 'openvision') . '.' . $picture[1], null, $picture[0]);
        if (!empty($file['error'])) {
            return '';
        }
        $id = wp_insert_attachment(['post_title' => wp_slash($name), 'post_mime_type' => $file['type']], $file['file']);
        require_once ABSPATH . 'wp-admin/includes/image.php';
        wp_update_attachment_metadata($id, wp_generate_attachment_metadata($id, $file['file']));
        update_post_meta($id, '_wp_attachment_image_alt', wp_slash($name));

        return $id;
    }

    /** @param array{title: string, options: list<string>} $line */
    private static function line(array $line): string
    {
        return ($line['title'] === '' ? '' : $line['title'] . ': ') . implode(', ', $line['options']);
    }

    // ── Cart and orders ─────────────────────────────────────────

    private static function evaluate(int $product, mixed $selection): ?array
    {
        $scene = self::sceneOf($product);

        return Store::post($scene) ? Configurator::evaluate(Store::content($scene)['configurator'], $selection) : null;
    }

    /** WooCommerce shows the message of the exception, in the shop as well as through its Store API. */
    public static function add(array $data, int $product): array
    {
        if (!self::sceneOf($product)) {
            return $data;
        }
        // phpcs:ignore WordPress.Security.NonceVerification, WordPress.Security.ValidatedSanitizedInput -- a cart button works without a nonce, and only known options pass.
        $selection = $data['openvision'] ?? json_decode(is_string($_POST['openvision'] ?? null) ? wp_unslash($_POST['openvision']) : '', true);
        $result = self::evaluate($product, $selection);
        if ($result === null) {
            throw new \Exception(esc_html__('Please configure this product first.', 'openvision'));
        }

        return ['openvision' => $result['selection']] + $data;
    }

    public static function price(array $item): array
    {
        $result = isset($item['openvision']) ? self::evaluate($item['product_id'], $item['openvision']) : null;
        if ($result) {
            // WooCommerce may hand out the same object again, which must keep its own price.
            $item['data'] = clone $item['data'];
            $item['data']->set_price((string) round(max(0, (float) $item['data']->get_price() + $result['extra']), wc_get_price_decimals()));
        }

        return $item;
    }

    /** Removes what can no longer be ordered this way, because the configurator has changed. */
    public static function outdated(bool $remove, string $key, array $item, \WC_Product $product): bool
    {
        if ($remove || !self::sceneOf($item['product_id']) || self::evaluate($item['product_id'], $item['openvision'] ?? null)) {
            return $remove;
        }
        /* translators: %s: name of the product */
        wc_add_notice(sprintf(__('“%s” can no longer be ordered with these options. Please configure it again.', 'openvision'), esc_html($product->get_name())), 'error');

        return true;
    }

    public static function describe(array $data, array $item): array
    {
        foreach (isset($item['openvision']) ? self::evaluate($item['product_id'], $item['openvision'])['lines'] ?? [] : [] as $line) {
            $data[] = ['key' => esc_html($line['title'] ?: __('Option', 'openvision')), 'value' => esc_html(implode(', ', $line['options']))];
        }

        return $data;
    }

    public static function order(\WC_Order_Item_Product $item, string $key, array $values): void
    {
        $result = isset($values['openvision']) ? self::evaluate($values['product_id'], $values['openvision']) : null;
        if ($result === null) {
            return;
        }
        foreach ($result['lines'] as $line) {
            $item->add_meta_data($line['title'] ?: __('Option', 'openvision'), implode(', ', $line['options']));
        }
        $item->add_meta_data(self::SELECTION, (string) wp_json_encode($result['selection']));
    }

    public static function again(array $data, \WC_Order_Item $item): array
    {
        $selection = json_decode((string) $item->get_meta(self::SELECTION), true);

        return is_array($selection) ? ['openvision' => $selection] + $data : $data;
    }

    // ── The page of the product ─────────────────────────────────

    public static function form(): void
    {
        global $product;
        if ($product instanceof \WC_Product && self::sceneOf($product->get_id())) {
            remove_action('woocommerce_simple_add_to_cart', 'woocommerce_simple_add_to_cart', 30);
            echo self::scene($product); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped where it is built.
        }
    }

    public static function formBlock(string $html, array $block, \WP_Block $instance): string
    {
        $product = wc_get_product($instance->context['postId'] ?? get_the_ID());

        return $product && self::sceneOf($product->get_id()) ? self::scene($product) : $html;
    }

    private static function scene(\WC_Product $product): string
    {
        return Front::scene(self::sceneOf($product->get_id()), $product);
    }
}
