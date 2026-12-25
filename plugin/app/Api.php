<?php

declare(strict_types=1);

namespace OpenVision;

/** What the interface reads and writes, under `openvision/v1`. Visitors get their data from the shortcode. */
final class Api
{
    public static function register(): void
    {
        $route = static fn (string $path, string $method, \Closure $callback, bool $files = false): bool => register_rest_route('openvision/v1', $path, [
            'methods' => $method,
            'callback' => $callback,
            'permission_callback' => static fn (): bool => current_user_can(Plugin::capability()) && (!$files || current_user_can('upload_files')),
            'show_in_index' => false,
        ]);
        $body = static fn (\WP_REST_Request $request): array => (array) $request->get_json_params();

        $route('/scenes', 'GET', static fn (): array => Store::scenes());
        $route('/scenes', 'POST', static fn (\WP_REST_Request $request): array|\WP_Error => Store::save(null, $body($request)));
        $route('/scenes/(?P<id>\d+)', 'GET', static fn (\WP_REST_Request $request): array|\WP_Error => Store::scene((int) $request['id']));
        $route('/scenes/(?P<id>\d+)', 'PUT', static fn (\WP_REST_Request $request): array|\WP_Error => Store::save((int) $request['id'], $body($request)));
        $route('/scenes/(?P<id>\d+)', 'DELETE', static fn (\WP_REST_Request $request): bool|\WP_Error => Store::delete((int) $request['id']));
        $route('/scenes/(?P<id>\d+)/product', 'POST', static fn (\WP_REST_Request $request): array|\WP_Error => Shop::create((int) $request['id'], $body($request)));

        $route('/ai/scene', 'POST', static fn (\WP_REST_Request $request): array|\WP_Error => Assistant::scene($body($request)));

        $route('/assets', 'GET', static fn (): array => Store::assets());
        $route('/assets', 'POST', static fn (): array|\WP_Error => Store::upload(), true);
        $route('/assets/(?P<id>\d+)', 'POST', static fn (\WP_REST_Request $request): array|\WP_Error => Store::adopt((int) $request['id']), true);
        $route('/assets/(?P<id>\d+)', 'DELETE', static fn (\WP_REST_Request $request): bool|\WP_Error => Store::deleteAsset((int) $request['id']), true);
    }
}
