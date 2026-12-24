<?php

declare(strict_types=1);

namespace OpenVision;

/** Scenes are posts with their content as JSON, models and textures are attachments. */
final class Store
{
    public const SCENE = 'openvision_scene';

    private const CONTENT = '_openvision_content';
    private const PREVIEW = '_openvision_preview';
    /** On attachments: `model`, `environment` or `texture`. */
    private const ASSET = '_openvision_asset';

    public static function register(): void
    {
        register_post_type(self::SCENE, ['public' => false, 'rewrite' => false, 'query_var' => false, 'label' => __('Scenes', 'openvision'), 'supports' => ['title']]);
    }

    // ── Scenes ──────────────────────────────────────────────────

    /** @return list<array<string, mixed>> without their content */
    public static function scenes(): array
    {
        return array_map([self::class, 'summary'], get_posts(['post_type' => self::SCENE, 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'DESC']));
    }

    private static function summary(\WP_Post $post): array
    {
        return ['id' => $post->ID, 'title' => self::title($post), 'preview' => self::preview($post->ID)];
    }

    /** @return array<string, mixed>|\WP_Error a scene with everything the editor needs */
    public static function scene(int $id): array|\WP_Error
    {
        $post = self::post($id);
        if ($post === null) {
            return self::missing();
        }
        $content = self::content($id);

        return self::summary($post) + ['content' => $content, 'assets' => self::assets(self::used($content)), 'shop' => Shop::data($id, $content)];
    }

    public static function post(int $id): ?\WP_Post
    {
        $post = $id > 0 ? get_post($id) : null;

        return $post?->post_type === self::SCENE && $post->post_status === 'publish' ? $post : null;
    }

    /** WordPress stores some characters as entities; the interface and the scene show plain text. */
    public static function title(\WP_Post $post): string
    {
        return html_entity_decode($post->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }

    public static function preview(int $id): string
    {
        return (string) get_post_meta($id, self::PREVIEW, true);
    }

    /** @return array<string, mixed> */
    public static function content(int $id): array
    {
        return self::clean(json_decode((string) get_post_meta($id, self::CONTENT, true), true));
    }

    /** @param array<string, mixed> $data `copy` is the number of a scene to start from */
    public static function save(?int $id, array $data): array|\WP_Error
    {
        if ($id !== null && self::post($id) === null) {
            return self::missing();
        }
        $source = (int) ($data['copy'] ?? 0);
        if ($id === null && $source > 0) {
            if (self::post($source) === null) {
                return self::missing();
            }
            $data['content'] = self::content($source);
            $data['preview'] = self::preview($source);
        }
        // An incomplete request must not empty a scene.
        if (!is_array($data['content'] ?? null)) {
            return new \WP_Error('openvision_content', __('The scene arrived incomplete and was not saved.', 'openvision'), ['status' => 422]);
        }
        $saved = wp_insert_post(wp_slash([
            'ID' => $id ?? 0,
            'post_type' => self::SCENE,
            'post_status' => 'publish',
            'post_title' => sanitize_text_field((string) ($data['title'] ?? '')) ?: __('Untitled scene', 'openvision'),
        ]), true);
        if (is_wp_error($saved)) {
            return $saved;
        }
        // JSON as text: it survives exports, and empty objects stay objects.
        update_post_meta($saved, self::CONTENT, wp_slash((string) wp_json_encode(self::clean($data['content']))));
        if (self::picture($data['preview'] ?? null, 400_000) !== null) {
            update_post_meta($saved, self::PREVIEW, $data['preview']);
        }

        return self::scene($saved);
    }

    public static function delete(int $id): bool|\WP_Error
    {
        return self::post($id) ? (bool) wp_delete_post($id, true) : self::missing();
    }

    /** The bytes and the extension of a picture the editor took of its canvas, or null if it is none. @return ?array{string, string} */
    public static function picture(mixed $data, int $limit): ?array
    {
        if (!is_string($data) || strlen($data) > $limit || preg_match('#^data:image/(webp|jpeg|png);base64,([A-Za-z0-9+/]+=*)$#D', $data, $match) !== 1) {
            return null;
        }
        $bytes = (string) base64_decode($match[2], true);

        return (@getimagesizefromstring($bytes)['mime'] ?? '') === 'image/' . $match[1] ? [$bytes, $match[1] === 'jpeg' ? 'jpg' : $match[1]] : null;
    }

    // ── Content ─────────────────────────────────────────────────

    /**
     * Every value of a scene: what is given if it is valid, otherwise the default of `resources/schema.json`.
     * So settings that a later version adds have a value in older scenes too.
     *
     * @return array<string, mixed>
     */
    public static function clean(mixed $content): array
    {
        return self::complete(self::schema(), $content);
    }

    private static function schema(): array
    {
        static $schema;

        return $schema ??= wp_json_file_decode(dirname(__DIR__) . '/resources/schema.json', ['associative' => true]);
    }

    /** @return mixed null for something that cannot be used and has no default */
    private static function complete(array $schema, mixed $value): mixed
    {
        if (isset($schema['$ref'])) {
            $schema = self::schema()['$defs'][$schema['$ref']];
        }
        $default = $schema['default'] ?? null;
        switch ($schema['type']) {
            case 'object':
                $value = (array) (is_array($value) || is_object($value) ? $value : []);
                $result = [];
                if (isset($schema['additionalProperties'])) {
                    foreach ($value as $key => $item) {
                        if (self::matches($schema['keys'], (string) $key)) {
                            $result[$key] = (object) self::complete($schema['additionalProperties'], $item);
                        }
                    }

                    // An object in JSON, also while it is empty.
                    return (object) $result;
                }
                foreach ($schema['properties'] as $key => $property) {
                    if (!isset($value[$key]) && ($property['optional'] ?? false)) {
                        continue;
                    }
                    $result[$key] = self::complete($property, $value[$key] ?? null);
                    if ($result[$key] === null) {
                        return null;
                    }
                }

                return $result;
            case 'array':
                $items = array_map(static fn (mixed $item): mixed => self::complete($schema['items'], $item), is_array($value) ? array_values($value) : []);

                return array_values(array_filter($items, static fn (mixed $item): bool => $item !== null));
            case 'vector':
                if (!is_array($value) || count($value) !== 3) {
                    return $default;
                }
                foreach ($value as $number) {
                    if (!is_int($number) && !is_float($number)) {
                        return $default;
                    }
                }

                return array_map(static fn (int|float $number): int|float => max(-1e6, min(1e6, $number)), array_values($value));
            case 'number':
            case 'integer':
                if (!is_int($value) && !is_float($value)) {
                    return $default;
                }
                $value = max($schema['minimum'], min($schema['maximum'], $value));

                return $schema['type'] === 'integer' ? (int) $value : $value;
            case 'boolean':
                return is_bool($value) ? $value : $default;
        }
        if (!is_string($value)) {
            return $default;
        }
        if (isset($schema['enum'])) {
            return in_array($value, $schema['enum'], true) ? $value : $default;
        }
        if (isset($schema['pattern'])) {
            return self::matches($schema['pattern'], $value) ? $value : $default;
        }

        return match ($schema['format']) {
            'link' => esc_url_raw($value, ['http', 'https', 'mailto', 'tel']),
            'lines' => sanitize_textarea_field($value),
            default => sanitize_text_field($value),
        };
    }

    private static function matches(string $pattern, string $value): bool
    {
        return preg_match('~' . $pattern . '~Du', $value) === 1;
    }

    // ── Assets ──────────────────────────────────────────────────

    /** @return list<int> the attachments a scene needs */
    private static function used(array $content): array
    {
        $ids = [$content['environment']['file'], ...array_column($content['nodes'], 'asset')];
        foreach ($content['materials'] as $material) {
            foreach ($material as $key => $value) {
                if ($key === 'map' || str_ends_with($key, 'Map')) {
                    $ids[] = $value;
                }
            }
        }
        foreach ($content['configurator']['steps'] as $step) {
            array_push($ids, ...array_column($step['options'], 'image'));
        }

        return array_values(array_unique(array_filter($ids)));
    }

    /**
     * @param ?list<int> $ids null for the whole library
     * @return list<array{id: int, kind: string, name: string, url: string, size: int}>
     */
    public static function assets(?array $ids = null): array
    {
        if ($ids === []) {
            return [];
        }
        $query = ['post_type' => 'attachment', 'post_status' => 'inherit', 'numberposts' => -1, 'orderby' => 'ID', 'order' => 'DESC'];

        // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- By key, over the index of WordPress, and only in the interface.
        return array_values(array_filter(array_map([self::class, 'asset'], get_posts($query + ($ids === null ? ['meta_key' => self::ASSET] : ['post__in' => $ids])))));
    }

    private static function asset(\WP_Post $post): ?array
    {
        $url = wp_get_attachment_url($post->ID);
        $kind = (string) get_post_meta($post->ID, self::ASSET, true) ?: (wp_attachment_is_image($post) ? 'texture' : '');

        return !$url || $kind === '' ? null : [
            'id' => $post->ID,
            'kind' => $kind,
            'name' => self::title($post),
            // The address of the page may be HTTPS while the stored one is not, and browsers refuse to mix them.
            'url' => set_url_scheme($url),
            'size' => (int) (wp_get_attachment_metadata($post->ID)['filesize'] ?? 0),
        ];
    }

    /** Makes a picture of the media library available as a texture. */
    public static function adopt(int $id): array|\WP_Error
    {
        if (!wp_attachment_is_image($id)) {
            return self::missing();
        }
        if (get_post_meta($id, self::ASSET, true) === '') {
            update_post_meta($id, self::ASSET, 'texture');
        }

        return self::asset(get_post($id)) ?? self::missing();
    }

    /** Takes the uploaded file `file`: a GLB model, an HDR or EXR environment, or a picture. */
    public static function upload(): array|\WP_Error
    {
        $file = $_FILES['file'] ?? null; // phpcs:ignore WordPress.Security.NonceVerification, WordPress.Security.ValidatedSanitizedInput -- REST checks the nonce, media_handle_upload() the file.
        if (!is_array($file) || !is_string($file['tmp_name'] ?? null)) {
            return new \WP_Error('openvision_file', __('No file arrived. It may be larger than the server allows.', 'openvision'), ['status' => 422]);
        }
        $head = is_uploaded_file($file['tmp_name']) ? (string) file_get_contents($file['tmp_name'], false, null, 0, 12) : '';
        // WordPress does not know these types, so their first bytes decide.
        [$extension, $type, $kind] = match (true) {
            str_starts_with($head, 'glTF') => ['glb', 'model/gltf-binary', 'model'],
            str_starts_with($head, '#?RADIANCE'), str_starts_with($head, '#?RGBE') => ['hdr', 'application/x-hdr', 'environment'],
            str_starts_with($head, "\x76\x2f\x31\x01") => ['exr', 'application/x-exr', 'environment'],
            default => ['', '', 'texture'],
        };
        $check = static fn (array $found, string $path, string $name): array => strtolower(pathinfo($name, PATHINFO_EXTENSION)) === $extension
            ? ['ext' => $extension, 'type' => $type, 'proper_filename' => false]
            : ['ext' => false, 'type' => false, 'proper_filename' => false];
        $pictures = static fn (): array => ['jpg|jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/media.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
        $extension !== '' ? add_filter('wp_check_filetype_and_ext', $check, 99, 3) : add_filter('upload_mimes', $pictures, 99);
        $id = media_handle_upload('file', 0);
        remove_filter('wp_check_filetype_and_ext', $check, 99);
        remove_filter('upload_mimes', $pictures, 99);
        if (is_wp_error($id)) {
            $id->add_data(['status' => 422]);

            return $id;
        }
        update_post_meta($id, self::ASSET, $kind);

        return self::asset(get_post($id)) ?? self::missing();
    }

    /** Pictures only leave the list: other pages may show them. */
    public static function deleteAsset(int $id): bool|\WP_Error
    {
        $kind = (string) get_post_meta($id, self::ASSET, true);
        if ($kind === '' || get_post_type($id) !== 'attachment') {
            return self::missing();
        }
        if ($kind === 'texture') {
            return delete_post_meta($id, self::ASSET);
        }

        return current_user_can('delete_post', $id)
            ? (bool) wp_delete_attachment($id, true)
            : new \WP_Error('openvision_forbidden', __('You are not allowed to delete this file.', 'openvision'), ['status' => 403]);
    }

    private static function missing(): \WP_Error
    {
        return new \WP_Error('openvision_missing', __('This entry no longer exists.', 'openvision'), ['status' => 404]);
    }
}
