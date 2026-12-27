package com.folialite.widget

import java.nio.ByteBuffer

/** 仅在图片线程使用。返回的 RGBA 数据立即拷入独立的 Bitmap，不交给 RemoteViews 持有。 */
internal class WidgetFrameBuffer {
    private var scratch: ByteBuffer? = null

    fun rgba(source: ByteBuffer, width: Int, height: Int, rowStride: Int, pixelStride: Int): ByteBuffer? {
        if (width <= 0 || height <= 0 || pixelStride < 4) return null
        // ImageReader 只保证最后一个像素可读，最后一行不一定包含行尾补齐字节。
        val visibleSpan = (width - 1L) * pixelStride + 4
        if (rowStride < visibleSpan || (height - 1L) * rowStride + visibleSpan > source.limit()) return null
        val rowBytes = width * 4
        if (pixelStride == 4 && rowStride == rowBytes) {
            source.rewind()
            return source
        }

        val size = rowBytes * height
        val output = scratch?.takeIf { it.capacity() >= size }
            ?: ByteBuffer.allocateDirect(size).also { scratch = it }
        output.clear()
        val input = source.duplicate()
        if (pixelStride == 4) {
            for (row in 0 until height) {
                val start = row * rowStride
                input.limit(start + rowBytes)
                input.position(start)
                output.put(input)
            }
        } else {
            // 部分设备还会在相邻像素之间补齐。原样复制四个通道，不做色彩转换。
            input.order(output.order())
            for (row in 0 until height) {
                for (column in 0 until width) {
                    output.putInt(input.getInt(row * rowStride + column * pixelStride))
                }
            }
        }
        output.flip()
        return output
    }

    fun clear() {
        scratch = null
    }
}
