package com.folialite.audio

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class SpectrumAnalyzerTest {
    private val analyzer = SpectrumAnalyzer()
    private val signal = ShortArray(2048) { i -> (i * 73 + i * i * 47 + 19).toShort() }
    private val fields = listOf("power", "bass", "lowMid", "mid", "vocal", "treble")

    // 固定 PCM 样本，用 2.7.0 的窗函数和频段定义逐频点直接做 DFT，独立于生产 FFT。
    private fun checkFrame(raw: String, energy: DoubleArray, bars: IntArray) {
        val json = JSONObject(raw)
        fields.forEachIndexed { i, field -> assertEquals(field, energy[i], json.getDouble(field), 1e-10) }
        val spectrum = json.getJSONArray("spectrum")
        assertEquals(64, spectrum.length())
        assertArrayEquals(bars, IntArray(64) { spectrum.getInt(it) })
    }

    @Test
    fun fullFramesRetainAllBandsAndUseTheFirstChannel() {
        val energy = doubleArrayOf(
            0.006811202975998, 0.504647865354181, 0.204305366117451,
            0.139478087488612, 0.985009932798636, 0.166559464835159,
        )
        val bars = intArrayOf(
            16, 16, 16, 16, 46, 46, 46, 46, 38, 43, 43, 64, 64, 64, 42, 37,
            44, 44, 35, 41, 38, 40, 57, 57, 47, 53, 49, 35, 60, 55, 55, 52,
            59, 29, 43, 44, 47, 62, 63, 57, 71, 49, 70, 68, 46, 52, 60, 73,
            63, 66, 67, 58, 72, 71, 65, 64, 76, 63, 74, 70, 66, 70, 72, 69,
        )
        checkFrame(analyzer.analyze(signal, 2048, 1), energy, bars)
        val stereo = ShortArray(4096) { if (it % 2 == 0) signal[it / 2] else Short.MIN_VALUE }
        checkFrame(analyzer.analyze(stereo, 2048, 2), energy, bars)
    }

    @Test
    fun shortFramesUseTheirOwnWindowAndCannotInheritPreviousSamples() {
        analyzer.analyze(signal, 2048, 1)
        checkFrame(
            analyzer.analyze(signal, 317, 1),
            doubleArrayOf(
                0.000085658303099, 0.027908643737069, 0.014728120911809,
                0.010229285554811, 0.087617113750137, 0.048924160837588,
            ),
            intArrayOf(
                18, 18, 18, 18, 19, 19, 19, 20, 20, 21, 21, 22, 22, 22, 23, 23,
                23, 23, 22, 22, 21, 21, 21, 23, 23, 24, 24, 24, 23, 23, 20, 16,
                20, 19, 21, 23, 23, 18, 18, 20, 12, 15, 21, 23, 24, 17, 24, 25,
                25, 27, 32, 35, 31, 32, 32, 39, 39, 38, 38, 36, 35, 36, 36, 32,
            ),
        )
        checkFrame(analyzer.analyze(shortArrayOf(32767), 1, 1), DoubleArray(6), IntArray(64))
        checkFrame(analyzer.analyze(ShortArray(2048), 2048, 1), DoubleArray(6), IntArray(64))
    }
}
