package com.folialite.audio

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt

/** 每个录音线程独占一份工作区。采样率、Hann 窗和 64 个频段边界与原版一致。 */
internal class SpectrumAnalyzer {
    companion object {
        const val SAMPLE_RATE = 44100
        const val FFT_SIZE = 2048
    }

    private val re = DoubleArray(FFT_SIZE)
    private val im = DoubleArray(FFT_SIZE)
    private val magnitudes = DoubleArray(FFT_SIZE / 2)
    private val binHz = SAMPLE_RATE.toDouble() / FFT_SIZE
    private val window = DoubleArray(FFT_SIZE) { hann(it, FFT_SIZE) }
    private val edges: IntArray

    init {
        val minBin = maxOf(2, (40.0 / binHz).toInt())
        val maxBin = minOf(magnitudes.size - 1, (16000.0 / binHz).toInt())
        val span = ln(maxBin.toDouble() / minBin)
        edges = IntArray(65) { (minBin * exp(span * (it / 63.0))).toInt() }
    }

    private fun hann(frame: Int, frames: Int) =
        0.5 - 0.5 * cos(2.0 * PI * frame / (frames - 1).coerceAtLeast(1))

    fun analyze(samples: ShortArray, frames: Int, channels: Int): String {
        for (frame in 0 until frames) {
            val weight = if (frames == FFT_SIZE) window[frame] else hann(frame, frames)
            re[frame] = samples[frame * channels] / 32768.0 * weight
        }
        re.fill(0.0, frames)
        im.fill(0.0)
        fft(re, im)
        for (index in 1 until magnitudes.size) {
            val magnitude = sqrt(re[index] * re[index] + im[index] * im[index]) / (FFT_SIZE / 4.0)
            magnitudes[index] = magnitude.coerceIn(0.0, 1.0)
        }
        fun energy(minHz: Double, maxHz: Double): Double {
            val start = maxOf(1, (minHz / binHz).toInt())
            val end = minOf(magnitudes.size - 1, (maxHz / binHz).toInt())
            if (end < start) return 0.0
            var sum = 0.0
            for (index in start..end) sum += magnitudes[index]
            return sum / (end - start + 1)
        }
        fun process(value: Double, boost: Double): Double = Math.pow(value, boost) * 255.0
        val bassEnergy = energy(20.0, 150.0)
        val lowMidEnergy = energy(150.0, 400.0)
        val bass = process(bassEnergy, 1.8)
        val lowMid = process(lowMidEnergy, 2.0)
        val mid = process(energy(400.0, 1200.0), 2.0)
        val vocal = process(energy(1000.0, 3500.0), 1.5)
        val treble = process(energy(3500.0, 12000.0), 2.0)
        val power = process((bassEnergy + lowMidEnergy) / 2.0, 3.0)

        val spectrum = JSONArray()
        for (index in 0 until 64) {
            val from = edges[index]
            val to = edges[index + 1]
            var peak = 0.0
            for (bin in from..to.coerceAtMost(magnitudes.size - 1)) peak = maxOf(peak, magnitudes[bin])
            spectrum.put((255.0 * sqrt(peak)).toInt().coerceIn(0, 255))
        }

        return JSONObject()
            .put("power", power)
            .put("bass", bass)
            .put("lowMid", lowMid)
            .put("mid", mid)
            .put("vocal", vocal)
            .put("treble", treble)
            .put("spectrum", spectrum)
            .toString()
    }

    private fun fft(re: DoubleArray, im: DoubleArray) {
        val n = re.size
        var j = 0
        for (index in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) {
                j = j xor bit
                bit = bit shr 1
            }
            j = j xor bit
            if (index < j) {
                val tr = re[index]; re[index] = re[j]; re[j] = tr
                val ti = im[index]; im[index] = im[j]; im[j] = ti
            }
        }
        var length = 2
        while (length <= n) {
            val angle = -2.0 * PI / length
            val wLengthRe = cos(angle)
            val wLengthIm = sin(angle)
            var offset = 0
            while (offset < n) {
                var wRe = 1.0
                var wIm = 0.0
                for (k in 0 until length / 2) {
                    val even = offset + k
                    val odd = even + length / 2
                    val oddRe = re[odd] * wRe - im[odd] * wIm
                    val oddIm = re[odd] * wIm + im[odd] * wRe
                    val evenRe = re[even]
                    val evenIm = im[even]
                    re[even] = evenRe + oddRe
                    im[even] = evenIm + oddIm
                    re[odd] = evenRe - oddRe
                    im[odd] = evenIm - oddIm
                    val nextRe = wRe * wLengthRe - wIm * wLengthIm
                    wIm = wRe * wLengthIm + wIm * wLengthRe
                    wRe = nextRe
                }
                offset += length
            }
            length = length shl 1
        }
    }
}
