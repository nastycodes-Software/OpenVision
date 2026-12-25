<?php

/**
 * Plugin Name:       OpenVision
 * Plugin URI:        https://github.com/nastycodes-Software/OpenVision
 * Description:       Interactive 3D scenes for your site: import models, set materials, light and animations in a visual editor, and build product configurators that calculate prices and sell through WooCommerce. Embedded with a shortcode.
 * Version:           0.1.1
 * Requires at least: 6.6
 * Requires PHP:      8.2
 * Author:            nasty.codes Software
 * Author URI:        https://nasty.codes
 * License:           GPLv2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       openvision
 * Domain Path:       /languages
 * Update URI:        https://github.com/nastycodes-Software/OpenVision
 *
 * @package OpenVision
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

const OPENVISION_VERSION = '0.1.1';
const OPENVISION_FILE = __FILE__;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'OpenVision\\') && is_file($file = __DIR__ . '/app/' . substr($class, 11) . '.php')) {
        require $file;
    }
});

add_action('plugins_loaded', [OpenVision\Plugin::class, 'boot']);
