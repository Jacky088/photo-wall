(function ($) {
    'use strict';

    // Scroll throttle: disable hover transitions during scroll
    var scrollTimer;
    $(window).on('scroll', function () {
        if (!scrollTimer) {
            document.documentElement.classList.add('wp-photo-wall-is-scrolling');
        }
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function () {
            document.documentElement.classList.remove('wp-photo-wall-is-scrolling');
            scrollTimer = null;
        }, 150);
    });

    // CSP-safe image fallback when a remote thumbnail 404s (capture phase: img error does not bubble).
    document.addEventListener('error', function (event) {
        var img = event.target;
        if (!img || img.tagName !== 'IMG') return;
        var fallback = img.getAttribute('data-fallback-url');
        if (!fallback) return;
        img.removeAttribute('data-fallback-url');
        img.src = fallback;
    }, true);

    // Single global capture-phase handler for all photo wall instances so we
    // intercept clicks before third-party lightboxes without duplicating listeners.
    function handleGlobalTrigger(event) {
        if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
        var trigger = event.target && event.target.closest ? event.target.closest('.wp-photo-wall-lightbox-trigger') : null;
        if (!trigger) return;
        var instanceEl = trigger.closest('.wp-photo-wall-instance');
        if (!instanceEl) return;
        var openFn = $(instanceEl).data('wpPhotoWallOpen');
        if (typeof openFn !== 'function') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        event.stopPropagation();
        openFn(parseInt(trigger.getAttribute('data-index'), 10) || 0, trigger);
    }
    window.addEventListener('click', handleGlobalTrigger, true);
    window.addEventListener('keydown', handleGlobalTrigger, true);

    $('.wp-photo-wall-instance').each(function () {
        var $instance = $(this);
        var $wrapper = $instance.find('.wp-photo-wall-wrapper');
        var $loader = $instance.find('.wp-photo-wall-loader');
        var $lightbox = $instance.find('.wp-photo-wall-lightbox');
        var groupFilter = $instance.attr('data-group') || '';
        var page = 1;
        var loading = false;
        var restDisabled = false;
        var items = [];
        var currentIndex = -1;
        var lastFocus = null;
        var observer = null;

        function updateItems() {
            items = [];
            $instance.find('.wp-photo-wall-lightbox-trigger').each(function (index) {
                items.push({
                    url: $(this).attr('data-full-url'),
                    caption: $(this).attr('data-caption') || ''
                });
                $(this).attr({ role: 'button', tabindex: '0', 'aria-label': 'Open photo ' + (index + 1), 'data-index': index });
            });
        }

        // The download button is printed at the end of the wall, but it belongs
        // right below the Bing wallpaper group. When the wall holds more than one
        // batch that group only shows up later, so keep the button parked under
        // it as soon as the group reaches the DOM.
        var $bingDownload = $instance.find('.wp-photo-wall-bing-download');

        function placeBingDownload() {
            if (!$bingDownload.length) return;

            var groupId = $bingDownload.attr('data-group-id');
            if (!groupId) return;

            var escapedGroupId = (window.CSS && typeof window.CSS.escape === 'function')
                ? window.CSS.escape(groupId)
                : groupId.replace(/["\\]/g, '\\$&');
            var $section = $wrapper
                .find('.wp-photo-wall-group-section[data-group-id="' + escapedGroupId + '"]')
                .last();
            if (!$section.length) return;

            // Already parked right below the group (the loader may sit between).
            var $first = $section.next();
            if ($first.is($bingDownload)) return;
            if ($first.is($loader) && $first.next().is($bingDownload)) return;

            // Keep the original order - group, loader, button - while moving in.
            if ($loader.length && !$loader.parent().is($wrapper)) {
                $section.after($loader);
            }
            if ($loader.length) {
                $loader.after($bingDownload);
            } else {
                $section.after($bingDownload);
            }

            $bingDownload.removeClass('wp-photo-wall-bing-download-pending');
        }

        function appendSections(html) {
            $('<div>').html(html).find('.wp-photo-wall-group-section').each(function () {
                var $section = $(this);
                var $last = $wrapper.find('.wp-photo-wall-group-section').last();
                if ($last.length && $last.attr('data-group-id') === $section.attr('data-group-id')) {
                    $last.find('.wp-photo-wall-group-grid').append($section.find('.wp-photo-wall-item'));
                } else {
                    $wrapper.append($section);
                }
            });
            updateItems();
            placeBingDownload();
        }

        function handleBatchResponse(response) {
            if (response && response.success && response.data && response.data.html) {
                appendSections(response.data.html);
                page++;
            }
            if (!response || !response.success || !response.data || !response.data.has_more) {
                if (observer) observer.disconnect();
                $loader.remove();
            }
        }

        function finishLoad() {
            loading = false;
            $loader.removeClass('is-loading');
        }

        function loadMoreViaAjax() {
            $.post(wp_photo_wall_config.ajax_url, {
                action: 'wp_photo_wall_load_more',
                page: page + 1,
                group: groupFilter,
                nonce: wp_photo_wall_config.nonce
            }).done(handleBatchResponse).always(finishLoad);
        }

        function loadMore() {
            if (loading || !$loader.length) return;
            loading = true;
            $loader.addClass('is-loading');

            if (wp_photo_wall_config.rest_url && !restDisabled) {
                $.getJSON(wp_photo_wall_config.rest_url, {
                    page: page + 1,
                    group: groupFilter
                }).done(function (response) {
                    handleBatchResponse(response);
                    finishLoad();
                }).fail(function () {
                    // Fallback to admin-ajax when REST API is blocked by security plugins/rules.
                    restDisabled = true;
                    loadMoreViaAjax();
                });
                return;
            }

            loadMoreViaAjax();
        }

        if ($loader.length) {
            if ('IntersectionObserver' in window) {
                observer = new IntersectionObserver(function (entries) {
                    if (entries[0].isIntersecting) loadMore();
                }, { rootMargin: '150px' });
                observer.observe($loader[0]);
            } else {
                $loader.css({ opacity: 1, visibility: 'visible', cursor: 'pointer' }).on('click', loadMore);
            }
        }

        if (!$lightbox.length) return;
        var $content = $lightbox.find('.wp-photo-wall-lightbox-content');
        var $counter = $lightbox.find('.wp-photo-wall-lightbox-counter');
        var $caption = $lightbox.find('.wp-photo-wall-lightbox-caption');
        var activeImage = null;
        var requestSerial = 0;
        var $close = $lightbox.find('.wp-photo-wall-close');
        var preloadedUrls = {};

        function preloadIndex(idx) {
            if (items.length <= 1) return;
            var targetIdx = (idx + items.length) % items.length;
            var entry = items[targetIdx];
            if (!entry || !entry.url || preloadedUrls[entry.url]) return;
            preloadedUrls[entry.url] = true;
            var pre = new Image();
            pre.referrerPolicy = 'no-referrer';
            pre.src = entry.url;
        }

        function show(index) {
            if (!items.length) return;
            currentIndex = (index + items.length) % items.length;
            var entry = items[currentIndex];
            var url = entry.url;
            var captionText = entry.caption || '';
            var serial = ++requestSerial;
            var image = new Image();

            $counter.text((currentIndex + 1) + ' / ' + items.length);
            $caption.text(captionText);

            $lightbox.addClass('is-loading');
            image.alt = captionText;
            image.decoding = 'async';
            image.loading = 'eager';
            image.referrerPolicy = 'no-referrer';
            image.className = 'wp-photo-wall-full-image skip-lazy no-lazy';
            image.setAttribute('data-no-lazy', '1');
            image.setAttribute('data-skip-lazy', '1');

            image.onload = function () {
                if (serial !== requestSerial) return;
                activeImage = image;
                $content.empty().append(image);
                $lightbox.removeClass('is-loading');
                preloadIndex(currentIndex + 1);
                preloadIndex(currentIndex - 1);
            };
            image.onerror = function () {
                if (serial !== requestSerial) return;
                activeImage = null;
                var errorText = (wp_photo_wall_config.labels && wp_photo_wall_config.labels.image_load_error)
                    ? wp_photo_wall_config.labels.image_load_error
                    : 'Image failed to load, click to open original';
                $content.empty().append(
                    $('<a>', {
                        class: 'wp-photo-wall-image-error',
                        href: url,
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        text: errorText
                    })
                );
                $lightbox.removeClass('is-loading');
            };
            image.src = url;
        }

        function open(index, trigger) {
            lastFocus = trigger;
            show(index);
            $lightbox.addClass('active').attr('aria-hidden', 'false');
            $('body').addClass('wp-photo-wall-lightbox-open');
            $close.trigger('focus');
        }

        function close() {
            $lightbox.removeClass('active').attr('aria-hidden', 'true');
            $('body').removeClass('wp-photo-wall-lightbox-open');
            requestSerial++;
            activeImage = null;
            $content.empty();
            if (lastFocus) $(lastFocus).trigger('focus');
        }

        updateItems();
        $instance.data('wpPhotoWallOpen', open);
        $instance.on('contextmenu', '.wp-photo-wall-lightbox-trigger img, .wp-photo-wall-shield', function (e) {
            e.preventDefault();
        });

        $lightbox.find('.wp-photo-wall-prev').on('click', function () { show(currentIndex - 1); });
        $lightbox.find('.wp-photo-wall-next').on('click', function () { show(currentIndex + 1); });
        $close.add($lightbox.find('.wp-photo-wall-lightbox-overlay')).on('click', close);

        // Touch swipe to navigate between photos (mirrors the slider's swipe support)
        var touchStartX = 0;
        var touchStartY = 0;
        $lightbox.on('touchstart', function (e) {
            touchStartX = e.originalEvent.touches[0].clientX;
            touchStartY = e.originalEvent.touches[0].clientY;
        });
        $lightbox.on('touchend', function (e) {
            var dx = e.originalEvent.changedTouches[0].clientX - touchStartX;
            var dy = e.originalEvent.changedTouches[0].clientY - touchStartY;
            // Only navigate on a horizontal swipe (ignore vertical pans/taps)
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                show(dx < 0 ? currentIndex + 1 : currentIndex - 1);
            }
        });

        $lightbox.on('keydown', function (event) {
            if (event.key === 'Escape') close();
            else if (event.key === 'ArrowLeft') show(currentIndex - 1);
            else if (event.key === 'ArrowRight') show(currentIndex + 1);
            else if (event.key === 'Tab') {
                var $focusable = $lightbox.find('button:visible');
                var first = $focusable[0], last = $focusable[$focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }
        });
    });
})(jQuery);
