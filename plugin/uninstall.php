<?php

/** Deletes the scenes. Uploaded models and pictures stay in the media library, products stay in the shop. */

declare(strict_types=1);

if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}

require_once __DIR__ . '/app/Store.php';

function openvision_uninstall_site(): void
{
    OpenVision\Store::register();
    foreach (get_posts(['post_type' => OpenVision\Store::SCENE, 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids']) as $openvision_post) {
        wp_delete_post($openvision_post, true);
    }
    delete_post_meta_by_key('_openvision_asset');
    delete_post_meta_by_key('_openvision_scene_id');
}

if (is_multisite()) {
    foreach (get_sites(['fields' => 'ids', 'number' => 0]) as $openvision_site) {
        switch_to_blog((int) $openvision_site);
        openvision_uninstall_site();
        restore_current_blog();
    }
} else {
    openvision_uninstall_site();
}
