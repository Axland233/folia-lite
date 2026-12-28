import { useEffect, useRef } from 'react';
import { defineVisualizerBackground } from '@/components/visualizer/backgrounds/definition';
import { appendVisualizerBackgroundEntry, VISUALIZER_BACKGROUND_REGISTRY } from '@/components/visualizer/backgrounds/registry';

/*
 * 「壁纸独立背景」：只在壁纸模式的 LiteOverlayApp 里注册、只通过传给 SceneHost / VisualizerBackdropLayers
 * 的 background 配置对象上的 wallpaperOwnAsset 字段驱动，不读写全局的可视化背景 store。
 * 图片 / 视频都铺满整屏（object-cover），放在歌词和场景的下面；没有歌词时也照常画出来。
 */
export const WALLPAPER_OWN_BACKGROUND_MODE = 'mod:wallpaper:own';

export type WallpaperOwnBackgroundAsset = {
    kind: 'image' | 'video';
    url: string;
};

type WallpaperOwnBackgroundConfig = {
    wallpaperOwnAsset?: WallpaperOwnBackgroundAsset;
};

function WallpaperOwnBackgroundLayer({ asset, paused = false }: { asset?: WallpaperOwnBackgroundAsset; paused?: boolean }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        if (paused) {
            // 没有歌词时保留原来的画面和已经走到的那一帧，不卸载、不回到开头。
            video.pause();
            return;
        }
        const playing = video.play();
        if (playing) void playing.catch(() => {});
    }, [asset?.url, paused]);
    if (!asset?.url) return null;
    if (asset.kind === 'video') {
        return (
            <video
                ref={videoRef}
                key={asset.url}
                src={asset.url}
                autoPlay={!paused}
                loop
                muted
                playsInline
                preload="auto"
                aria-hidden
                className="absolute inset-0 h-full w-full pointer-events-none object-cover"
            />
        );
    }
    return (
        <img
            key={asset.url}
            src={asset.url}
            alt=""
            aria-hidden
            draggable={false}
            className="absolute inset-0 h-full w-full pointer-events-none object-cover"
        />
    );
}

const WALLPAPER_OWN_BACKGROUND_ENTRY = defineVisualizerBackground({
    mode: WALLPAPER_OWN_BACKGROUND_MODE,
    order: 46,
    labelKey: 'lite.wallpaper.ownBackground',
    labelFallback: '壁纸独立背景',
    // 换文件 / 换类型时整块背景换新（和歌曲换背景走的是同一个入口）。
    song: props => {
        const asset = (props.config as (typeof props.config & WallpaperOwnBackgroundConfig) | undefined)?.wallpaperOwnAsset;
        return [asset?.kind ?? '', asset?.url ?? ''];
    },
    render: props => {
        const asset = (props.config as (typeof props.config & WallpaperOwnBackgroundConfig) | undefined)?.wallpaperOwnAsset;
        return <WallpaperOwnBackgroundLayer asset={asset} paused={Boolean(props.paused || props.staticMode)} />;
    },
});

appendVisualizerBackgroundEntry(WALLPAPER_OWN_BACKGROUND_ENTRY);
/*
 * 这个模式只由壁纸里的 backgroundOverride 引用，不是用户可以设置的全局背景类型。
 * 注册表用 byMode 查找渲染器、用可枚举数组生成「背景类型」和同步样式列表；从数组里
 * 取下这一项，保留 byMode 查找即可，别让内部实现出现在全局背景、随机背景或联动列表里。
 */
const listed = VISUALIZER_BACKGROUND_REGISTRY.findIndex(entry => entry.mode === WALLPAPER_OWN_BACKGROUND_MODE);
if (listed >= 0) VISUALIZER_BACKGROUND_REGISTRY.splice(listed, 1);
