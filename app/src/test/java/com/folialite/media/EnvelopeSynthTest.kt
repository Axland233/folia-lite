package com.folialite.media

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EnvelopeSynthTest {
    @Test
    fun preservesEveryCurveOfTheOriginalMixer() {
        val key = "歌名/\"测试\"\n\\"
        val hits = JSONArray(
            """[{"kind":0,"t":0,"strength":1},{"kind":1,"t":200,"strength":0.7},{"kind":2,"t":300,"strength":0.3}]""",
        )
        val output = JSONObject(EnvelopeSynth.build(key, 600L, listOf(0.45f, 0.75f), hits, true)!!)
        // 固定样本由改动前的合成器生成。校验每条轨道，而非只核对总帧数。
        val expected = mapOf(
            "bass" to "[1000,716,513,367,263,188]",
            "vocals" to "[157,270,354,419,472,516]",
            "other" to "[409,362,396,409,410,406]",
            "energy" to "[850,501,595,419,472,516]",
            "bassSub" to "[1000,716,513,367,263,188]",
            "vocalAir" to "[70,121,159,188,212,232]",
            "brightness" to "[367,314,350,375,378,372]",
            "kick" to "[1000,573,329,188,108,62]",
            "snare" to "[0,0,700,401,230,132]",
            "hat" to "[0,0,0,300,172,98]",
            "drums" to "[1000,573,700,401,230,132]",
            "vocalBody" to "[157,270,354,419,472,516]",
            "harmony" to "[393,336,373,387,387,381]",
            "pad" to "[661,520,421,350,299,266]",
            "vocalVoicing" to "[250,437,578,683,762,822]",
            "vocalPitch" to "[500,669,795,892,971,1000]",
            "chordRoot" to "[0,0,0,0,0,0]",
            "chordMinor" to "[0,0,0,0,0,0]",
        )
        assertEquals(expected.size + 3, output.length())
        assertEquals(key, output.getString("key"))
        assertEquals(10, output.getInt("fps"))
        assertEquals(0.6, output.getDouble("until"), 0.0)
        for ((name, curve) in expected) assertEquals(name, curve, output.getJSONArray(name).toString())
    }

    @Test
    fun preservesInferredDurationAndEmptyInput() {
        assertNull(EnvelopeSynth.build("empty", 0L, emptyList(), null, false))
        val output = JSONObject(EnvelopeSynth.build("beat", 0L, emptyList(), null, false, listOf(0L, 500L))!!)
        assertEquals(1.5, output.getDouble("until"), 0.0)
        assertEquals(15, output.getJSONArray("chordMinor").length())
        assertEquals(15, output.getJSONArray("drums").length())
    }
}
