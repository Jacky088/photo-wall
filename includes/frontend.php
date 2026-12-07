<?php
/**
 * Frontend rendering - shortcode, image rendering, enqueue
 * 
 * @package WP_Photo_Wall
 */

if (!defined('ABSPATH')) exit;

/**
 * Enqueue Frontend Scripts and Styles
 */
function wp_photo_wall_public_enqueue()
{
    wp_enqueue_style(
        'wp-photo-wall-css',
        WP_PHOTO_WALL_URL . 'public/gallery-style.css',
        array(),
        filemtime(WP_PHOTO_WALL_PATH . 'public/gallery-style.css')
    );

    wp_enqueue_script(
        'wp-photo-wall-js',
        WP_PHOTO_WALL_URL . 'public/gallery-script.js',
        array('jquery'),
        filemtime(WP_PHOTO_WALL_PATH . 'public/gallery-script.js'),
        true
    );

    // Pass configuration and labels to frontend
    wp_localize_script('wp-photo-wall-js', 'wp_photo_wall_config', array(
        'ajax_url' => admin_url('admin-ajax.php'),
        'rest_url' => esc_url_raw(rest_url('wp-photo-wall/v1/items')),
        'enable_lightbox' => get_option('wp_photo_wall_enable_lightbox', '1'),
        'nonce' => wp_create_nonce('wp_photo_wall_frontend_nonce'),
        'labels' => array(
            'image_load_error' => wp_photo_wall_text('image_load_error'),
        )
    ));

    // Top banner carousel assets - only when enabled and slides exist.
    if (wp_photo_wall_slides_enabled() && !empty(wp_photo_wall_get_slides())) {
        wp_enqueue_style(
            'wp-photo-wall-slider-css',
            WP_PHOTO_WALL_URL . 'public/slider-style.css',
            array(),
            filemtime(WP_PHOTO_WALL_PATH . 'public/slider-style.css')
        );

        wp_enqueue_script(
            'wp-photo-wall-slider-js',
            WP_PHOTO_WALL_URL . 'public/slider-script.js',
            array('jquery'),
            filemtime(WP_PHOTO_WALL_PATH . 'public/slider-script.js'),
            true
        );

        wp_localize_script('wp-photo-wall-slider-js', 'wp_photo_wall_slider_config', array(
            'enable_lightbox' => get_option('wp_photo_wall_enable_lightbox', '1'),
        ));
    }
}

/**
 * Render a frontend gallery image with stable loading attributes.
 */
function wp_photo_wall_render_image($thumb_url, $full_url, $item_index, $attachment_id = 0, $caption = '', $alt = '')
{
    $loading = $item_index < 12 ? 'eager' : 'lazy';
    $fetch_priority = $item_index < 4 ? 'high' : 'auto';

    if ($attachment_id > 0) {
        if ($alt === '') {
            $alt = (string) get_post_meta($attachment_id, '_wp_attachment_image_alt', true);
        }
        if ($caption === '') {
            $caption = (string) wp_get_attachment_caption($attachment_id);
        }
        if ($alt === '' && $caption !== '') {
            $alt = $caption;
        }
    }

    $image_attrs = array(
        'alt' => $alt,
        'loading' => $loading,
        'fetchpriority' => $fetch_priority,
        'decoding' => 'async',
        'sizes' => '(min-width: 900px) 25vw, (min-width: 600px) 33vw, 50vw',
    );

    echo '<div class="wp-photo-wall-item">';
    echo '<div class="wp-photo-wall-item-inner">';
    echo '<div class="wp-photo-wall-lightbox-trigger" data-full-url="' . esc_url($full_url) . '" data-caption="' . esc_attr($caption) . '">';
    echo '<div class="wp-photo-wall-shield"></div>';
    if ($attachment_id > 0) {
        echo wp_get_attachment_image($attachment_id, 'medium_large', false, $image_attrs);
    } else {
        $img_attrs = 'src="' . esc_url($thumb_url) . '" ';
        $img_attrs .= 'alt="' . esc_attr($alt) . '" ';
        $img_attrs .= 'loading="' . esc_attr($loading) . '" ';
        $img_attrs .= 'fetchpriority="' . esc_attr($fetch_priority) . '" ';
        $img_attrs .= 'decoding="async" ';
        $img_attrs .= 'sizes="' . esc_attr($image_attrs['sizes']) . '" ';
        // Remote thumbnails (e.g. Bing wallpapers) may 404 - fall back to the
        // full size image instead of showing a broken tile.
        if ($thumb_url !== $full_url) {
            $img_attrs .= 'data-fallback-url="' . esc_url($full_url) . '" ';
        }
        $img_attrs .= 'referrerpolicy="no-referrer"';
        echo '<img ' . $img_attrs . ' />';
    }
    echo '</div>';
    echo '</div>';
    echo '</div>';
}

/**
 * Render a batch of gallery items grouped into section containers.
 *
 * @param array $batch        Items slice to render.
 * @param int   $start_index  Global item index offset for loading priority.
 * @return bool               Whether the Bing wallpaper group appeared in this batch.
 */
function wp_photo_wall_render_items_batch($batch, $start_index = 0)
{
    $local_ids = wp_photo_wall_collect_local_ids($batch);
    if (!empty($local_ids) && function_exists('_prime_post_caches')) {
        _prime_post_caches($local_ids, false, true);
    }

    $external_thumb_suffix = trim((string) get_option('wp_photo_wall_external_thumb_suffix', ''));

    $last_gid = null;
    $open = false;
    $batch_has_bing = false;

    foreach ($batch as $offset => $item) {
        $gid = $item['group_id'];
        if (defined('WP_PHOTO_WALL_BING_GROUP_ID') && $gid === WP_PHOTO_WALL_BING_GROUP_ID) {
            $batch_has_bing = true;
        }
        if ($gid !== $last_gid) {
            if ($open) {
                echo '</div></div>';
            }
            echo '<div class="wp-photo-wall-group-section" data-group-id="' . esc_attr($gid) . '">';
            echo '<h3 class="wp-photo-wall-group-title">' . esc_html($item['group_name']) . '</h3><div class="wp-photo-wall-group-grid">';
            $open = true;
            $last_gid = $gid;
        }

        $full_url = '';
        $thumb_url = '';
        $attachment_id = 0;
        $caption = '';
        $alt = '';

        if (isset($item['type']) && $item['type'] === 'external') {
            $full_url = $item['url'];
            if (!empty($item['thumb'])) {
                $thumb_url = $item['thumb'];
            } elseif ($external_thumb_suffix !== '') {
                $suffix = $external_thumb_suffix;
                if (strpos($full_url, '?') !== false && strpos($suffix, '?') === 0) {
                    $suffix = '&' . substr($suffix, 1);
                }
                $thumb_url = $full_url . $suffix;
            } else {
                $thumb_url = $full_url;
            }
            $title_part = isset($item['title']) ? trim((string) $item['title']) : '';
            $copyright_part = isset($item['copyright']) ? trim((string) $item['copyright']) : '';
            if ($title_part !== '' && $copyright_part !== '' && strpos($copyright_part, $title_part) === false) {
                $caption = $title_part . ' · ' . $copyright_part;
            } else {
                $caption = $copyright_part !== '' ? $copyright_part : $title_part;
            }
            $alt = $title_part !== '' ? $title_part : $caption;
        } elseif (isset($item['type']) && $item['type'] === 'local') {
            $id = absint($item['id']);
            $full_image_src = wp_get_attachment_image_src($id, 'full');
            $grid_image_src = wp_get_attachment_image_src($id, 'medium_large');
            if ($full_image_src && $grid_image_src) {
                $attachment_id = $id;
                $full_url = $full_image_src[0];
                $thumb_url = $grid_image_src[0];
            }
        }

        if ($full_url && $thumb_url) {
            wp_photo_wall_render_image($thumb_url, $full_url, $start_index + $offset, $attachment_id, $caption, $alt);
        }
    }

    if ($open) {
        echo '</div></div>';
    }

    return $batch_has_bing;
}

/**
 * Register Shortcode
 */
function wp_photo_wall_shortcode($atts = array())
{
    $atts = shortcode_atts(array(
        'group' => '',
    ), (array) $atts, 'photo_wall');
    $group_filter = sanitize_text_field((string) $atts['group']);

    wp_photo_wall_public_enqueue();
    ob_start();
    require WP_PHOTO_WALL_PATH . 'public/shortcode.php';
    return ob_get_clean();
}
add_shortcode('photo_wall', 'wp_photo_wall_shortcode');

/**
 * Register zero-build Gutenberg dynamic block (reuses wp_photo_wall_shortcode).
 */
function wp_photo_wall_register_block()
{
    if (!function_exists('register_block_type')) {
        return;
    }

    wp_register_script(
        'wp-photo-wall-block-editor',
        WP_PHOTO_WALL_URL . 'public/block.js',
        array('wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-server-side-render'),
        filemtime(WP_PHOTO_WALL_PATH . 'public/block.js'),
        true
    );

    $block_groups = wp_photo_wall_get_groups();
    if (function_exists('wp_photo_wall_bing_enabled') && wp_photo_wall_bing_enabled()) {
        $block_groups[] = array(
            'id' => WP_PHOTO_WALL_BING_GROUP_ID,
            'name' => wp_photo_wall_bing_title(),
        );
    }

    wp_localize_script('wp-photo-wall-block-editor', 'wpPhotoWallBlockData', array(
        'groups' => $block_groups,
    ));

    register_block_type('wp-photo-wall/gallery', array(
        'api_version' => 2,
        'editor_script' => 'wp-photo-wall-block-editor',
        'render_callback' => 'wp_photo_wall_shortcode',
        'attributes' => array(
            'group' => array(
                'type' => 'string',
                'default' => '',
            ),
        ),
    ));
}
add_action('init', 'wp_photo_wall_register_block');
