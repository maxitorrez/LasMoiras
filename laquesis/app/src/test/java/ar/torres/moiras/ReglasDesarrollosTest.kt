package ar.torres.moiras

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Desarrollos v1 §4: el puente deja pasar solo la lista y las tres acciones con {}; la página se abre solo en puertos «listo».
class ReglasDesarrollosTest {
    @Test fun listaYAccionesPermitidas() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/desarrollos", null))
        for (a in listOf("claude", "vscode", "servidor")) {
            assertTrue(a, ReglasPuente.solicitudPermitida("POST", "/api/v1/desarrollos/LasMoiras/$a", "{}"))
        }
        assertTrue(ReglasPuente.solicitudPermitida("POST", "/api/v1/desarrollos/Proyecto_1.b-c/vscode", "{}"))
    }

    @Test fun rutasRechazadas() {
        for ((m, r) in listOf(
            "POST" to "/api/v1/desarrollos",
            "GET" to "/api/v1/desarrollos/LasMoiras/claude",
            "POST" to "/api/v1/desarrollos/LasMoiras/cmd",
            "POST" to "/api/v1/desarrollos/LasMoiras",
            "POST" to "/api/v1/desarrollos/LasMoiras/claude/x",
            "POST" to "/api/v1/desarrollos/../claude",
            "POST" to "/api/v1/desarrollos/..%5CWindows/claude",
            "POST" to "/api/v1/desarrollos/con espacio/claude",
            "GET" to "/api/v1/desarrollosx",
            "GET" to "/api/v1/desarrollos?x=1"
        )) assertFalse("$m $r", ReglasPuente.solicitudPermitida(m, r, if (m == "POST") "{}" else null))
    }

    @Test fun cuerpoSoloVacio() {
        for (c in listOf(null, "", "[]", "{roto", """{"carpeta":"C:\\"}""", """{"args":["x"]}""")) {
            assertFalse(c.toString(), ReglasPuente.solicitudPermitida("POST", "/api/v1/desarrollos/LasMoiras/claude", c))
        }
    }

    @Test fun puertosListosSaleSoloDeServidoresListos() {
        val cuerpo = """{"desarrollos":[
            {"id":"A","servidor":{"estado":"listo","puerto":5399}},
            {"id":"B","servidor":{"estado":"apagado","puerto":5400}},
            {"id":"C","servidor":null},
            {"id":"D","servidor":{"estado":"listo","puerto":5330}},
            {"id":"E","servidor":{"estado":"listo","puerto":80}},
            {"id":"F","servidor":{"estado":"listo","puerto":"5401"}}]}"""
        assertEquals(setOf(5399), ReglasPuente.puertosListos(cuerpo))
        assertEquals(emptySet<Int>(), ReglasPuente.puertosListos("{roto"))
        assertEquals(emptySet<Int>(), ReglasPuente.puertosListos("""{"desarrollos":5}"""))
    }

    @Test fun puertoAbribleSoloSiVinoListo() {
        assertTrue(ReglasPuente.puertoAbrible(5399, setOf(5399)))
        assertFalse(ReglasPuente.puertoAbrible(5400, setOf(5399)))
        assertFalse(ReglasPuente.puertoAbrible(5330, setOf(5330)))
        assertFalse(ReglasPuente.puertoAbrible(-1, setOf(-1)))
    }
}
