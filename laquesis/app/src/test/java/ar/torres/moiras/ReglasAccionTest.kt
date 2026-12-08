package ar.torres.moiras

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Acciones v1 §7: el puente deja pasar solo POST /api/v1/acciones/{id} con id del formato del catálogo
// y cuerpo {} o {confirmacion: token}. Lo valida la parte nativa (T-06: nada libre desde el teléfono).
class ReglasAccionTest {
    private val TOKEN = "Zz9_-aBcDeFgHiJkLmNoPq"

    @Test fun rutasDeAccionPermitidas() {
        for (id in listOf("mic", "media.play", "vol.menos", "a", "0", "a".repeat(40), "x-1.y")) {
            assertTrue(id, ReglasPuente.solicitudPermitida("POST", "/api/v1/acciones/$id", "{}"))
        }
    }

    @Test fun rutasDeAccionRechazadas() {
        for ((m, r) in listOf(
            "GET" to "/api/v1/acciones/mic",
            "POST" to "/api/v1/acciones/",
            "POST" to "/api/v1/acciones",
            "POST" to "/api/v1/acciones/Mic",
            "POST" to "/api/v1/acciones/-mic",
            "POST" to "/api/v1/acciones/.mic",
            "POST" to "/api/v1/acciones/mic/x",
            "POST" to "/api/v1/acciones/../estado",
            "POST" to "/api/v1/acciones/mic;calc",
            "POST" to "/api/v1/acciones/mic%20x",
            "POST" to "/api/v1/acciones/mic?x=1",
            "POST" to "/api/v1/acciones/" + "a".repeat(41),
            "POST" to "/api/v1/acciones/mïc"
        )) assertFalse("$m $r", ReglasPuente.solicitudPermitida(m, r, "{}"))
    }

    @Test fun cuerposPermitidos() {
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/acciones/mic", "{}"))
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/acciones/mic", """{"confirmacion":"$TOKEN"}"""))
    }

    @Test fun cuerposRechazados() {
        for (c in listOf(
            null, "", "[]", "x", "{roto",
            """{"args":["--x"]}""",
            """{"cmd":"calc"}""",
            """{"confirmacion":"$TOKEN","args":[]}""",
            """{"confirmacion":5}""",
            """{"confirmacion":"corto"}""",
            """{"confirmacion":"con espacio y mas largo"}"""
        )) assertFalse(c.toString(), ReglasPuente.solicitudPermitida("POST", "/api/v1/acciones/mic", c))
    }
}
