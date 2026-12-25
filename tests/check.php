<?php

/**
 * Self-check inside a WordPress test site with OpenVision active, and with WooCommerce for the part about the shop.
 * It removes what it creates, and empties the cart.
 *
 *   wp eval-file tests/check.php
 */

use OpenVision\Configurator;
use OpenVision\Store;

$failed = 0;
$check = static function (string $what, mixed $expected, mixed $actual) use (&$failed): void {
    if ($expected !== $actual) {
        $failed++;
        echo "FAILED  {$what}\n  expected ", var_export($expected, true), "\n  got      ", var_export($actual, true), "\n";
    }
};
$api = static function (string $method, string $path, ?array $body = null): WP_REST_Response {
    $request = new WP_REST_Request($method, '/openvision/v1' . $path);
    $request->set_header('Content-Type', 'application/json');
    $request->set_body((string) wp_json_encode($body ?? new stdClass()));

    return rest_do_request($request);
};
$plain = static fn (mixed $value): mixed => json_decode((string) wp_json_encode($value), true);
/** What the browser reads from the shortcode. */
$embedded = static function (string $html): ?array {
    $tags = new WP_HTML_Tag_Processor($html);

    return $tags->next_tag(['class_name' => 'openvision']) ? json_decode((string) $tags->get_attribute('data-openvision'), true) : null;
};
$admin = get_users(['role' => 'administrator', 'number' => 1])[0]->ID;
$posts = [];

// The rules of a configurator, the same cases as in tests/scene.mjs.
$rules = json_decode((string) file_get_contents(__DIR__ . '/configurator.json'), true);
foreach ($rules['valid'] as $number => $case) {
    $result = Configurator::evaluate($rules['configurator'], $case['selection']);
    $check("valid {$number}: price", $case['extra'] + 0.0, round($result['extra'] ?? -1, 6));
    $check("valid {$number}: lines", $case['lines'], count($result['lines'] ?? []));
}
foreach ($rules['invalid'] + ['no selection' => null] as $what => $selection) {
    $check("invalid: {$what}", null, Configurator::evaluate($rules['configurator'], $selection));
}
$check('switched off', null, Configurator::evaluate(['enabled' => false] + $rules['configurator'], $rules['valid'][0]['selection']));

// Nobody without the right reads or writes.
wp_set_current_user(0);
foreach (['GET /scenes', 'POST /scenes', 'POST /ai/scene', 'GET /scenes/1', 'PUT /scenes/1', 'DELETE /scenes/1', 'POST /scenes/1/product', 'GET /assets', 'POST /assets', 'POST /assets/1', 'DELETE /assets/1'] as $route) {
    $check("visitor: {$route}", 401, $api(...explode(' ', $route))->get_status());
}
wp_set_current_user($admin);

// The AI is not asked here. What it may answer is checked instead.
$plan = [
    'request' => 'x', 'title' => 'A', 'mood' => 'soft', 'background' => '#ffffff', 'brightness' => 'normal', 'lights' => [['from' => 'left', 'height' => 'high', 'color' => '#ffffff', 'strength' => 'soft']],
    'camera' => ['from' => 'front', 'height' => 'eye', 'distance' => 'close'], 'motion' => 'none', 'pedestal' => ['shape' => 'none', 'color' => '#ffffff', 'finish' => 'matte'],
    'objects' => [], 'paint' => [['part' => 'Seat', 'color' => '#ff0000', 'finish' => 'satin']], 'hotspots' => [],
];
$read = static fn (array $change, array $parts = ['Seat']): bool => !is_wp_error(OpenVision\Ai::read('```json' . wp_json_encode($change + $plan) . '```', OpenVision\Assistant::schema($parts)));
$check('a plan', true, $read([]));
$check('colour that is none', false, $read(['background' => 'red;}']));
$check('part the model does not have', false, $read([], ['Legs']));
$check('something extra', false, $read(['script' => 'x']));
$names = static fn (string $wish): array => array_column(OpenVision\Assistant::asked([['name' => 'Schatten'], ['name' => 'grüne Kugel']], 'Treppe mit Schatten', $wish), 'name');
$check('thing out of the file name', ['grüne Kugel'], $names('Mit Kugel'));
$check('thing that was wished for', ['Schatten', 'grüne Kugel'], $names('Schatten und Kugel'));
$check('neither wish nor subject', 422, $api('POST', '/ai/scene', ['wish' => ' '])->get_status());

// New versions from GitHub, whose answers are made up here.
$latest = static function (string $releases, string $header = " * Requires at least: 6.9\n * Requires PHP:      8.4\n", string $file = ''): mixed {
    $answer = static fn ($response, $arguments, string $url): array => ['response' => ['code' => 200], 'body' => str_starts_with($url, 'https://github.com/') ? $releases : $header];
    add_filter('pre_http_request', $answer, 10, 3);
    $update = apply_filters('update_plugins_github.com', false, [], $file ?: plugin_basename(OPENVISION_FILE), []);
    remove_filter('pre_http_request', $answer);

    return $update;
};
$release = '<link href="https://github.com/nastycodes-Software/OpenVision/releases/tag/v9.1.0"/><link href="https://github.com/nastycodes-Software/OpenVision/releases/tag/v9.0.0"/>';
$update = $latest($release);
$check('newest release', ['9.1.0', '6.9', '8.4'], [$update['version'] ?? null, $update['requires'] ?? null, $update['requires_php'] ?? null]);
$check('an update never replaces source code', is_link(WP_PLUGIN_DIR . '/' . dirname(plugin_basename(OPENVISION_FILE))) ? '' : 'https://github.com/nastycodes-Software/OpenVision/releases/download/v9.1.0/openvision-9.1.0.zip', $update['package'] ?? null);
$check('updates of other plugins', false, $latest($release, file: 'other/other.php'));
$check('a release without requirements', false, $latest($release, 'no header'));
foreach (['', '<feed></feed>', '<link href="https://github.com/nastycodes-Software/OpenVision/releases/tag/v1/../../x"/>'] as $answer) {
    $check("unusable answer of GitHub: {$answer}", false, $latest($answer));
}

try {
    // Text comes back as it was typed, and markup never survives.
    $nasty = 'Müller & Söhne "A" \\ [gallery] <b>x</b>';
    $clean = 'Müller & Söhne "A" \\ [gallery] x';
    $action = ['type' => 'show', 'targets' => ['a1/Tür_links', '../x', 'a1'], 'url' => 'javascript:alert(1)', 'text' => "One\nTwo"];
    $content = [
        'environment' => ['preset' => 'sunset', 'color' => 'red;}', 'intensity' => 99],
        'nodes' => [
            ['id' => 'a1', 'type' => 'model', 'name' => $nasty, 'position' => [1, 2.5, 'x'], 'scale' => [2, 2, 2], 'parts' => ['Tür_links' => ['visible' => false], '<b>' => ['visible' => false]]],
            ['id' => 'b2', 'type' => 'box'],
            ['id' => 'NOT OK', 'type' => 'box'],
        ],
        'interactions' => [['id' => 'i1', 'trigger' => 'click', 'target' => 'a1', 'actions' => [$action]]],
        'configurator' => ['steps' => array_map(static fn (array $step): array => $step + ['view' => ''], $rules['configurator']['steps'])] + $rules['configurator'],
        'unknown' => ['x' => 1],
    ];
    $saved = $api('POST', '/scenes', ['title' => $nasty, 'content' => $content])->get_data();
    $posts[] = $id = $saved['id'];
    $scene = $plain($saved['content']);
    $check('title', $clean, $saved['title']);
    $check('name of an object', $clean, $scene['nodes'][0]['name']);
    $check('valid choice', 'sunset', $scene['environment']['preset']);
    $check('invalid colour becomes the default', '#e9e7e1', $scene['environment']['color']);
    $check('a number stays within its limits', 5, $scene['environment']['intensity']);
    $check('invalid position becomes the default', [0, 0, 0], $scene['nodes'][0]['position']);
    $check('valid scale', [2, 2, 2], $scene['nodes'][0]['scale']);
    $check('objects without a valid id are dropped', ['a1', 'b2'], array_column($scene['nodes'], 'id'));
    $check('only changed values of valid parts', ['Tür_links' => ['visible' => false]], $scene['nodes'][0]['parts']);
    $check('no parts are an object in JSON', true, str_contains((string) wp_json_encode($saved['content']['nodes'][1]), '"parts":{}'));
    $saidAction = $scene['interactions'][0]['actions'][0];
    $check('valid targets', ['a1/Tür_links', 'a1'], $saidAction['targets']);
    $check('a dangerous link is dropped, lines stay', ['', "One\nTwo"], [$saidAction['url'], $saidAction['text']]);
    $check('unknown settings are dropped', false, isset($scene['unknown']));
    $again = $api('PUT', "/scenes/{$id}", ['title' => $saved['title'], 'content' => $scene])->get_data();
    $check('saving again changes nothing', wp_json_encode($saved), wp_json_encode($again));
    $check('an incomplete request empties nothing', [422, 2], [$api('PUT', "/scenes/{$id}", ['title' => 'x'])->get_status(), count(Store::content($id)['nodes'])]);
    $posts[] = $copy = $api('POST', '/scenes', ['title' => 'Copy', 'copy' => $id])->get_data()['id'];
    $check('a copy has the same content', wp_json_encode(Store::content($id)), wp_json_encode(Store::content($copy)));

    // Pictures of the scene.
    $check('no picture', null, Store::picture('data:image/svg+xml;base64,PHN2Zz4=', 1000));
    $check('something else in the name of a picture', null, Store::picture('data:image/png;base64,PHN2Zz4=', 1000));
    $dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    $check('a picture', 'png', Store::picture($dot, 1000)[1] ?? null);

    // The shortcode.
    $data = $embedded(do_shortcode("[openvision id=\"{$id}\"]"));
    $check('content in the shortcode', $scene, $data['content']);
    $post = wp_insert_post(['post_title' => 'Other']);
    $posts[] = $post;
    $check('another post is no scene', null, $embedded(do_shortcode("[openvision id=\"{$post}\"]")));
    $check('another post cannot be saved', 404, $api('PUT', "/scenes/{$post}", ['content' => []])->get_status());
    $check('another post cannot be deleted', 404, $api('DELETE', "/scenes/{$post}")->get_status());
    $check('other files cannot be deleted', 404, $api('DELETE', "/assets/{$post}")->get_status());
    wp_set_current_user(0);
    $check('visitors see nothing in place of a missing scene', '', do_shortcode('[openvision id="999999"]'));
    wp_set_current_user($admin);

    if (!class_exists('WooCommerce')) {
        $check('no shop, no prices', null, $data['shop']);
        $check('no shop, no product', 409, $api('POST', "/scenes/{$id}/product", ['publish' => true])->get_status());
        echo "WooCommerce is not active, so the shop was not checked.\n";
    } else {
        $check('price before there is a product', 100, $data['shop']['base']);
        $check('an impossible configuration is no product', 422, $api('POST', "/scenes/{$id}/product", ['selection' => ['size' => ['tiny']]])->get_status());
        $created = $api('POST', "/scenes/{$id}/product", ['publish' => true, 'image' => $dot])->get_data();
        $posts[] = $productId = $created['id'];
        $product = wc_get_product($productId);
        $posts[] = $product->get_image_id();
        $check('product', [$clean, 100.0, 'publish'], [html_entity_decode($product->get_name()), (float) $product->get_regular_price(), $product->get_status()]);
        $check('it has the picture', true, wp_attachment_is_image($product->get_image_id()));
        $check('one product for a scene', 409, $api('POST', "/scenes/{$id}/product")->get_status());
        $check('a copy of the scene has no product', null, OpenVision\Shop::data($copy, Store::content($copy))['product']);
        $choice = $rules['valid'][1];
        $fixed = $api('POST', "/scenes/{$id}/product", ['selection' => $choice['selection']])->get_data();
        $posts[] = $fixed['id'];
        $fixedProduct = wc_get_product($fixed['id']);
        $check('a product for one configuration', ['280.49', 'draft', true], [$fixedProduct->get_regular_price(), $fixedProduct->get_status(), str_contains($fixedProduct->get_short_description(), 'Legs: Brass')]);

        // The cart.
        wc_load_cart();
        $cart = WC()->cart;
        $cart->empty_cart();
        $add = static function (mixed $selection) use ($cart, $productId): bool {
            $_POST['openvision'] = wp_slash((string) wp_json_encode($selection));
            try {
                return (bool) $cart->add_to_cart($productId);
            } finally {
                unset($_POST['openvision']);
            }
        };
        $check('nothing without a configuration', false, (bool) $cart->add_to_cart($productId));
        $check('nothing with an impossible one', false, $add($rules['invalid']['an option without its condition']));
        wc_clear_notices();
        $check('into the cart', true, $add($choice['selection']));
        $check('the same once more', true, $add($choice['selection']));
        $check('another configuration', true, $add($rules['valid'][0]['selection']));
        $prices = static function () use ($cart): array {
            $cart->calculate_totals();

            return array_values(array_map(static fn (array $item): array => [$item['quantity'], (float) $item['data']->get_price()], $cart->get_cart()));
        };
        $check('prices in the cart', [[2, 280.49], [1, 120.0]], $prices());
        $cart->set_session();
        $cart->get_cart_from_session();
        $check('prices after the cart was loaded again', [[2, 280.49], [1, 120.0]], $prices());
        $first = array_values($cart->get_cart())[0];
        $check('options in the cart', ['Size', 'Large'], array_values(apply_filters('woocommerce_get_item_data', [], $first)[0]));
        $product->set_regular_price('200');
        $product->save();
        $cart->get_cart_from_session();
        $check('the base price is that of the product', [[2, 380.49], [1, 220.0]], $prices());
        $check('also in the scene', 200, $embedded(do_shortcode("[openvision id=\"{$id}\"]"))['shop']['base']);

        // The order.
        $order = wc_create_order();
        $posts[] = $order->get_id();
        WC()->checkout()->create_order_line_items($order, $cart);
        $order->save();
        $item = array_values($order->get_items())[0];
        $check('options in the order', ['Large', 'Brass', 'Drawer'], [$item->get_meta('Size'), $item->get_meta('Legs'), explode(', ', $item->get_meta('Extras'))[1] ?? '']);
        $check('the customer does not see internal data', false, in_array('_openvision_selection', array_column(array_map(static fn (object $meta): array => (array) $meta, $item->get_formatted_meta_data()), 'key'), true));
        $check('to order again', $choice['selection'], $plain(apply_filters('woocommerce_order_again_cart_item_data', [], $item, $order)['openvision']));

        // The page of the product.
        $GLOBALS['product'] = wc_get_product($productId);
        ob_start();
        do_action('woocommerce_simple_add_to_cart');
        $page = (string) ob_get_clean();
        $check('the configurator takes the place of the button', [$productId, false], [$embedded($page)['shop']['product']['id'] ?? null, str_contains($page, 'single_add_to_cart_button')]);
        $GLOBALS['product'] = $fixedProduct;
        $fixedProduct->set_status('publish');
        ob_start();
        do_action('woocommerce_simple_add_to_cart');
        $check('other products keep theirs', true, str_contains((string) ob_get_clean(), 'single_add_to_cart_button'));

        // Whoever changes the configurator does not sell what no longer exists.
        $scene['configurator']['steps'][1]['options'] = [$scene['configurator']['steps'][1]['options'][0]];
        $api('PUT', "/scenes/{$id}", ['title' => 'Check', 'content' => $scene]);
        $cart->get_cart_from_session();
        $check('an option that is gone leaves the cart', [[1, 220.0]], $prices());
        $api('DELETE', "/scenes/{$id}");
        $check('without its scene the product cannot be ordered', false, $add($rules['valid'][0]['selection']));
        $cart->empty_cart();
        wc_clear_notices();
    }
    $check('delete', 200, $api('DELETE', "/scenes/{$copy}")->get_status());
} finally {
    foreach (array_filter($posts) as $post) {
        class_exists('WooCommerce') && ($order = wc_get_order($post)) ? $order->delete(true) : (get_post_type($post) === 'attachment' ? wp_delete_attachment($post, true) : wp_delete_post($post, true));
    }
}

echo $failed === 0 ? "All checks passed.\n" : "{$failed} checks failed.\n";
exit($failed === 0 ? 0 : 1);
