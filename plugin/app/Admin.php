<?php

declare(strict_types=1);

namespace OpenVision;

/** OpenVision in the WordPress administration. The interface is a document of its own in a frame, as in NCanvas. */
final class Admin
{
    public static function register(): void
    {
        add_action('admin_menu', [self::class, 'menu']);
        add_action('admin_enqueue_scripts', [self::class, 'enqueue']);
        add_action('admin_post_openvision_app', [self::class, 'app']);
        add_filter('plugin_action_links_' . plugin_basename(OPENVISION_FILE), static fn (array $links): array => ['<a href="' . esc_url(admin_url('admin.php?page=openvision')) . '">' . esc_html__('Open', 'openvision') . '</a>', ...$links]);
    }

    public static function menu(): void
    {
        $icon = 'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="black"><path fill-rule="evenodd" d="M6 6H32A26 26 0 0 1 58 32V58H32A26 26 0 0 1 6 32ZM32 13L48.45 22.50L48.45 41.50L32 51L15.55 41.50L15.55 22.50ZM32 30.50L19.88 23.50L32 16.50L44.12 23.50ZM33.30 32.75L45.42 25.75L45.42 39.75L33.30 46.75ZM30.70 32.75L30.70 46.75L18.58 39.75L18.58 25.75Z"/></svg>');
        $screen = static function (): void {
            echo self::entry() === null
                ? '<div class="wrap"><p>' . esc_html__('The interface of OpenVision has not been built. Run bin/build.sh.', 'openvision') . '</p></div>'
                : '<iframe id="openvision-frame" title="OpenVision" class="hide-if-no-js" allow="fullscreen; clipboard-write" data-src="' . esc_url(admin_url('admin-post.php?action=openvision_app')) . '"></iframe><noscript><div class="wrap"><p>' . esc_html__('OpenVision needs JavaScript.', 'openvision') . '</p></div></noscript>';
        };
        $capability = Plugin::capability();
        add_menu_page('OpenVision', 'OpenVision', $capability, 'openvision', $screen, $icon, 23);
        add_submenu_page('openvision', __('Scenes', 'openvision'), __('Scenes', 'openvision'), $capability, 'openvision', $screen);
        add_submenu_page('openvision', __('Files', 'openvision'), __('Files', 'openvision'), $capability, 'admin.php?page=openvision#/files');
    }

    public static function enqueue(string $hook): void
    {
        if ($hook !== 'toplevel_page_openvision' || self::entry() === null) {
            return;
        }
        wp_enqueue_media();
        wp_enqueue_style('openvision-admin', plugins_url('resources/admin.css', OPENVISION_FILE), [], (string) filemtime(dirname(__DIR__) . '/resources/admin.css'));
        wp_enqueue_script('openvision-admin', plugins_url('resources/admin.js', OPENVISION_FILE), ['media-views'], (string) filemtime(dirname(__DIR__) . '/resources/admin.js'), true);
        // Notices of other plugins would push the editor down.
        remove_all_actions('admin_notices');
        remove_all_actions('all_admin_notices');
    }

    /** @return ?array{file: string, css?: list<string>} what Vite built, or null before the first build */
    private static function entry(): ?array
    {
        $manifest = json_decode((string) @file_get_contents(dirname(__DIR__) . '/dist/.vite/manifest.json'), true);

        return $manifest['src/main.tsx'] ?? null;
    }

    public static function app(): void
    {
        $entry = self::entry();
        if ($entry === null || !current_user_can(Plugin::capability())) {
            wp_die(esc_html__('You are not allowed to open OpenVision.', 'openvision'), '', ['response' => 403]);
        }
        nocache_headers();
        header('Content-Type: text/html; charset=utf-8');
        header('X-Frame-Options: SAMEORIGIN');
        $base = plugins_url('dist/', OPENVISION_FILE);
        $language = str_starts_with(get_user_locale(), 'de') ? 'de' : 'en';
        echo '<!doctype html><html lang="' . esc_attr($language) . '" data-openvision-theme="light"><head>';
        // Before the first paint, so a dark screen never flashes.
        wp_print_inline_script_tag('document.documentElement.dataset.openvisionTheme=parent.document.documentElement.dataset.openvisionTheme||"light"');
        echo '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OpenVision</title>';
        foreach ($entry['css'] ?? [] as $css) {
            wp_enqueue_style($css, $base . $css, [], OPENVISION_VERSION);
        }
        wp_print_styles($entry['css'] ?? []);
        echo '</head><body><div id="openvision"></div>';
        wp_print_inline_script_tag('window.openvision=' . wp_json_encode([
            'rest' => esc_url_raw(rest_url('openvision/v1')),
            'nonce' => wp_create_nonce('wp_rest'),
            'lang' => $language,
            'base' => $base,
            'shop' => Shop::active(),
            'maxUpload' => wp_max_upload_size(),
            'ai' => Ai::available(),
            'version' => OPENVISION_VERSION,
            ...(current_user_can('manage_options') ? ['system' => ['wordpress' => get_bloginfo('version'), 'php' => PHP_VERSION]] : []),
            'update' => Updater::config(),
        ], JSON_HEX_TAG | JSON_HEX_AMP) . ';');
        // The React of WordPress, which dist/ is built against (web/vite.config.ts).
        wp_print_scripts(['react', 'react-dom', 'react-jsx-runtime']);
        wp_print_script_tag(['type' => 'module', 'src' => $base . $entry['file']]);
        echo '</body></html>';
        exit;
    }
}
