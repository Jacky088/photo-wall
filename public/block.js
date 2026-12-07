(function (blocks, element, blockEditor, components, serverSideRender) {
    'use strict';

    if (!blocks || !element || !blockEditor || !components) return;

    var el = element.createElement;
    var InspectorControls = blockEditor.InspectorControls;
    var useBlockProps = blockEditor.useBlockProps;
    var PanelBody = components.PanelBody;
    var SelectControl = components.SelectControl;
    var ServerSideRender = serverSideRender || (wp.serverSideRender ? wp.serverSideRender : null);

    var options = [{ label: '全部可见分组', value: '' }];
    if (window.wpPhotoWallBlockData && Array.isArray(window.wpPhotoWallBlockData.groups)) {
        window.wpPhotoWallBlockData.groups.forEach(function (g) {
            options.push({ label: g.name, value: g.id });
        });
    }

    blocks.registerBlockType('wp-photo-wall/gallery', {
        title: '图片墙 (Photo Wall)',
        description: '展示极简图片墙、顶部轮播及必应壁纸。',
        icon: 'images-alt2',
        category: 'media',
        attributes: {
            group: {
                type: 'string',
                default: ''
            }
        },
        edit: function (props) {
            var blockProps = useBlockProps ? useBlockProps() : {};
            var inspector = el(
                InspectorControls,
                null,
                el(
                    PanelBody,
                    { title: '图片墙设置', initialOpen: true },
                    el(SelectControl, {
                        label: '展示分组',
                        value: props.attributes.group || '',
                        options: options,
                        onChange: function (val) {
                            props.setAttributes({ group: val });
                        }
                    })
                )
            );

            var preview = ServerSideRender
                ? el(ServerSideRender, {
                    block: 'wp-photo-wall/gallery',
                    attributes: props.attributes
                })
                : el('div', { style: { padding: '20px', background: '#f6f7f7', borderRadius: '6px' } }, '图片墙区块 (保存后在前台查看效果)');

            return el('div', blockProps, inspector, preview);
        },
        save: function () {
            return null;
        }
    });
})(
    window.wp && window.wp.blocks,
    window.wp && window.wp.element,
    window.wp && window.wp.blockEditor,
    window.wp && window.wp.components,
    window.wp && window.wp.serverSideRender
);
