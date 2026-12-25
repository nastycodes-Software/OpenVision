<?php

declare(strict_types=1);

namespace OpenVision;

final class Plugin
{
    public static function boot(): void
    {
        add_action('init', [self::class, 'translate'], 0);
        add_action('change_locale', [self::class, 'translate']);
        add_action('init', [Store::class, 'register']);
        add_action('rest_api_init', [Api::class, 'register']);
        Front::register();
        Admin::register();
        Updater::register();
        if (Shop::active()) {
            Shop::register();
        }
    }

    /** One German file for de_DE, de_AT, de_CH and their formal variants. */
    public static function translate(): void
    {
        unload_textdomain('openvision', true);
        if (str_starts_with(determine_locale(), 'de')) {
            load_textdomain('openvision', dirname(__DIR__) . '/languages/openvision-de_DE.mo');
        }
    }

    /** What somebody needs to edit scenes. */
    public static function capability(): string
    {
        return (string) apply_filters('openvision_capability', 'edit_pages');
    }
}
