<?php

declare(strict_types=1);

namespace OpenVision;

/** The shortcode `[openvision id="12"]`. */
final class Front
{
    public static function register(): void
    {
        add_shortcode('openvision', static fn (array|string $attributes): string => self::scene(absint(shortcode_atts(['id' => 0], (array) $attributes, 'openvision')['id'])));
    }

    /** @param ?\WC_Product $product the one whose page shows the scene, otherwise the scene's own */
    public static function scene(int $id, ?\WC_Product $product = null): string
    {
        $post = Store::post($id);
        if ($post === null) {
            return current_user_can(Plugin::capability()) ? '<p>' . esc_html(sprintf(
                /* translators: %d: number of the scene in the shortcode */
                __('OpenVision: there is no scene with the number %d. Only editors see this message.', 'openvision'),
                $id,
            )) . '</p>' : '';
        }
        // A classic script: previews of page builders run in frames without an origin, which refuse modules.
        wp_enqueue_script('openvision', plugins_url('resources/front.js', OPENVISION_FILE), [], (string) filemtime(dirname(__DIR__) . '/resources/front.js'), ['in_footer' => true, 'strategy' => 'defer']);

        $scene = Store::scene($id);
        if ($product) {
            $scene['shop'] = Shop::data($id, $scene['content'], $product);
        }
        $preview = $scene['preview'];
        unset($scene['preview']);
        $script = dirname(__DIR__) . '/dist/scene.js';
        $data = $scene + ['lang' => substr(determine_locale(), 0, 2), 'base' => plugins_url('dist/', OPENVISION_FILE)];

        return sprintf(
            '<div class="openvision" style="min-height:%dpx;display:grid;place-items:center;overflow:hidden" data-src="%s" data-error="%s" data-openvision="%s">%s<noscript>%s</noscript></div>',
            $scene['content']['layout']['height'],
            esc_url(plugins_url('dist/scene.js', OPENVISION_FILE) . '?ver=' . (is_file($script) ? filemtime($script) : OPENVISION_VERSION)),
            esc_attr__('The 3D scene could not be loaded.', 'openvision'),
            // Without &, < and quotes, so no filter between here and the browser changes the data.
            esc_attr((string) wp_json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)),
            // Shown until the scene is ready. `esc_url()` refuses data addresses; Store::picture() has checked this one.
            $preview === '' ? '' : '<img src="' . esc_attr($preview) . '" alt="' . esc_attr($scene['title']) . '" style="max-width:100%;max-height:100%">',
            esc_html__('This 3D scene needs JavaScript.', 'openvision'),
        );
    }
}
