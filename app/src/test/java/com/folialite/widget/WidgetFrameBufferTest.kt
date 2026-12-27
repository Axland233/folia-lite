package com.folialite.widget

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class WidgetFrameBufferTest {
    private val frames = WidgetFrameBuffer()

    @Test
    fun tightlyPackedUsesImageBufferDirectly() {
        val pixels = ByteArray(16) { it.toByte() }
        val source = ByteBuffer.wrap(pixels)
        source.position(4)
        val packed = frames.rgba(source, 2, 2, 8, 4)
        assertSame(source, packed)
        assertArrayEquals(pixels, packed!!.readBytes())
    }

    @Test
    fun dropsOnlyRowPaddingEvenWhenLastRowIsShort() {
        val source = ByteBuffer.allocateDirect(36)
        for (i in 0 until 36) source.put(i.toByte())
        val visible = source.asReadOnlyBuffer()
        for (end in 32..36) {
            visible.limit(end)
            val packed = frames.rgba(visible, 2, 3, 12, 4)!!
            val expected = ByteArray(24) { (it / 8 * 12 + it % 8).toByte() }
            assertArrayEquals(expected, packed.readBytes())
        }
    }

    @Test
    fun preservesRgbaBytesWhenPixelsAreSpaced() {
        val input = ByteArray(28) { (it * 17).toByte() }
        val source = ByteBuffer.wrap(input).order(ByteOrder.LITTLE_ENDIAN)
        val packed = frames.rgba(source, 2, 2, 16, 8)!!
        val expected = ByteArray(16) { input[it / 4 * 8 + it % 4] }
        assertArrayEquals(expected, packed.readBytes())
    }

    @Test
    fun reusesOnlyScratchAndResetsLimitAcrossWidgetSizes() {
        val first = frames.rgba(ByteBuffer.allocate(20), 2, 2, 12, 4)!!
        val firstCopy = first.readBytes()
        val next = frames.rgba(ByteBuffer.wrap(ByteArray(12) { 7 }), 1, 2, 8, 4)!!
        assertSame(first, next)
        assertArrayEquals(ByteArray(8) { 7 }, next.readBytes())
        assertArrayEquals(ByteArray(16), firstCopy)
        frames.clear()
        assertNotSame(first, frames.rgba(ByteBuffer.allocate(20), 2, 2, 12, 4))
    }

    @Test
    fun rejectsIncompletePixelsInvalidStrideAndOverflow() {
        val source = ByteBuffer.allocate(19)
        assertNull(frames.rgba(source, 2, 2, 12, 4))
        assertNull(frames.rgba(source, 2, 2, 7, 4))
        assertNull(frames.rgba(source, 2, 2, 8, 3))
        assertNull(frames.rgba(source, Int.MAX_VALUE, 2, 8, 4))
        assertNull(frames.rgba(source, 2, Int.MAX_VALUE, 8, 4))
    }

    private fun ByteBuffer.readBytes() = ByteArray(remaining()).also { get(it) }
}
