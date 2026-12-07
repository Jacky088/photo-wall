<?php
if (!defined('ABSPATH')) exit;

$group_filter = isset($group_filter) ? (string) $group_filter : '';
$all_items = wp_photo_wall_get_visible_items($group_filter);
if (!$all_items) return '';

$instance_id = wp_unique_id('wp-photo-wall-');
$batch = array_slice($all_items, 0, 12);
?>
<section id="<?php echo esc_attr($instance_id); ?>" class="wp-photo-wall-instance" data-page="1" data-group="<?php echo esc_attr($group_filter); ?>">
    <?php echo wp_photo_wall_render_slider($instance_id); ?>
    <div class="wp-photo-wall-wrapper">
    <?php $batch_has_bing = wp_photo_wall_render_items_batch($batch, 0); ?>
    </div>

    <?php if (count($all_items) > 12) : ?>
        <div class="wp-photo-wall-loader" role="status" aria-live="polite"><span class="screen-reader-text"><?php echo esc_html(wp_photo_wall_text('load_more')); ?></span></div>
    <?php endif; ?>

    <?php
    // Download button for the Bing wallpapers. It belongs under that group, so
    // when the group only arrives with a later batch the button is printed
    // hidden and the frontend script reveals it once the group is rendered.
    $bing_button = wp_photo_wall_bing_download_button(!$batch_has_bing);
    echo $bing_button;
    ?>
    <?php if ($bing_button !== '' && !$batch_has_bing) : ?>
        <noscript><style>.wp-photo-wall-bing-download-pending { display: flex; }</style></noscript>
    <?php endif; ?>

    <?php 
    $download_link = get_option('wp_photo_wall_download_link', ''); 
    if ($download_link) : 
        $download_text = (string) get_option('wp_photo_wall_download_text', '');
        if ($download_text === '') {
            $download_text = wp_photo_wall_text('download_all');
        }
    ?>
        <a href="<?php echo esc_url($download_link); ?>" class="wp-photo-wall-download-btn" target="_blank" rel="noopener noreferrer"><?php echo esc_html($download_text); ?></a>
    <?php endif; ?>

    <?php if (get_option('wp_photo_wall_enable_lightbox', '1') === '1') : ?>
    <div class="wp-photo-wall-lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer" aria-hidden="true">
        <div class="wp-photo-wall-lightbox-overlay"></div>
        <div class="wp-photo-wall-lightbox-content" aria-live="polite"></div>
        <div class="wp-photo-wall-lightbox-meta">
            <span class="wp-photo-wall-lightbox-counter"></span>
            <span class="wp-photo-wall-lightbox-caption"></span>
        </div>
        <button type="button" class="wp-photo-wall-prev" aria-label="Previous photo">&lt;</button>
        <button type="button" class="wp-photo-wall-next" aria-label="Next photo">&gt;</button>
        <button type="button" class="wp-photo-wall-close" aria-label="Close">&times;</button>
    </div>
    <?php endif; ?>
</section>
