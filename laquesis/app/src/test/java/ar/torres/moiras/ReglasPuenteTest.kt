package ar.torres.moiras

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// El puente nativo hace las llamadas a Cloto por la interfaz web: solo rutas de la API v1 de Cloto,
// y la credencial nunca vuelve a la interfaz (T-14).
class ReglasPuenteTest {

    @Test fun rutasPermitidas() {
        assertTrue(ReglasPuente.permitida("GET", "/api/v1/salud"))
        assertTrue(ReglasPuente.permitida("GET", "/api/v1/estado"))
        assertTrue(ReglasPuente.permitida("POST", "/api/v1/emparejamientos"))
        assertTrue(ReglasPuente.permitida("GET", "/api/v1/emparejamientos/" + "a".repeat(32)))
        assertTrue(ReglasPuente.permitida("POST", "/api/v1/acciones/media.play"))
    }

    @Test fun rutasRechazadas() {
        for ((m, r) in listOf(
            "GET" to "/hooks/v1/stop",
            "GET" to "/api/v1/../hooks/v1/stop",
            "GET" to "/api/v1/estado?x=1",
            "GET" to "http://evil.example/api/v1/estado",
            "GET" to "//evil.example/api/v1/estado",
            "DELETE" to "/api/v1/estado",
            "get" to "/api/v1/estado",
            "GET" to "/api/v1/" + "a".repeat(100),
            "GET" to "/api/v1/esta do",
            "GET" to ""
        )) assertFalse("$m $r", ReglasPuente.permitida(m, r))
    }

    @Test fun credencialSeRetiraDeLaRespuesta() {
        val cred = "c".repeat(43)
        val r = ReglasPuente.separarCredencial("""{"estado":"aprobado","credencial":"$cred"}""")
        assertEquals(cred, r.credencial)
        assertEquals("""{"estado":"aprobado"}""", r.cuerpo)
        assertFalse(r.cuerpo.contains(cred))
    }

    @Test fun sinCredencialNoCambiaNada() {
        val r = ReglasPuente.separarCredencial("""{"estado":"pendiente"}""")
        assertNull(r.credencial)
        assertEquals("""{"estado":"pendiente"}""", r.cuerpo)
    }

    @Test fun cuerpoNoJsonPasaIntacto() {
        val r = ReglasPuente.separarCredencial("no es json")
        assertNull(r.credencial)
        assertEquals("no es json", r.cuerpo)
    }

    @Test fun credencialConFormatoRaroSeDescarta() {
        val r = ReglasPuente.separarCredencial("""{"estado":"aprobado","credencial":"<script>"}""")
        assertNull(r.credencial)
        assertFalse(r.cuerpo.contains("script"))
    }
}
