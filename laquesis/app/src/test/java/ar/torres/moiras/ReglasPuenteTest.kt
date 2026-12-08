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
        assertTrue(ReglasPuente.permitida("POST", "/api/v1/emparejamientos/" + "a1b2c3d4".repeat(4) + "/confirmar"))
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
            "GET" to "",
            "GET" to "/api/v1/emparejamientos/" + "a".repeat(32),
            "GET" to "/api/v1/emparejamientos/" + "a".repeat(32) + "/confirmar",
            "POST" to "/api/v1/emparejamientos/" + "a".repeat(32),
            "POST" to "/api/v1/emparejamientos/" + "a".repeat(31) + "/confirmar",
            "POST" to "/api/v1/emparejamientos/" + "A".repeat(32) + "/confirmar",
            "POST" to "/api/v1/emparejamientos/" + "a".repeat(32) + "/confirmar/x"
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

    // ---- Respuestas firmadas (protocolo v1 §3) ----
    private val K = "q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ"
    private val NONCE = "0123456789abcdef0123456789abcdef"
    private val CUERPO = """{"pc":{"cpu":21}}"""
    private val FIRMA = "1b0682b689288503c36ff6993cf3da87e6844356476d0c946769636cf5a20a48"

    @Test fun respuestaFirmadaSeMarcaVerificada() {
        val e = ReglasPuente.evaluar(K, NONCE, 200, CUERPO, FIRMA)
        assertTrue(e.verificada); assertFalse(e.borrarCredencial)
        assertEquals(CUERPO, e.cuerpo)
    }

    @Test fun respuestaSinFirmaNoSeCreeNiBorra() {
        for (f in listOf(null, "", "00".repeat(32))) {
            val e = ReglasPuente.evaluar(K, NONCE, 200, CUERPO, f)
            assertFalse(e.verificada); assertFalse(e.borrarCredencial)
        }
    }

    @Test fun un401SinFirmaValidaNoBorraLaCredencial() {
        val e = ReglasPuente.evaluar(K, NONCE, 401, "{}", null)
        assertFalse(e.verificada); assertFalse(e.borrarCredencial)
        assertEquals(401, e.status)
    }

    @Test fun solo401FirmadoBorraLaCredencial() {
        val cuerpo = """{"error":"no-autorizado"}"""
        val firma = Protocolo.firmaRespuesta(K, NONCE, 401, cuerpo)
        val e = ReglasPuente.evaluar(K, NONCE, 401, cuerpo, firma)
        assertTrue(e.verificada); assertTrue(e.borrarCredencial)
    }

    @Test fun sinCredencialNuncaEstaVerificada() {
        val e = ReglasPuente.evaluar(null, NONCE, 201, """{"id":"x"}""", FIRMA)
        assertFalse(e.verificada); assertFalse(e.borrarCredencial)
    }

    @Test fun laCredencialNuncaLlegaALaInterfaz() {
        val c = """{"estado":"aprobado","credencial":"$K"}"""
        val firma = Protocolo.firmaRespuesta(K, NONCE, 200, c)
        val e = ReglasPuente.evaluar(K, NONCE, 200, c, firma)
        assertFalse(e.cuerpo.contains(K)); assertFalse(e.cuerpo.contains("credencial"))
        val sinFirma = ReglasPuente.evaluar(K, NONCE, 200, c, null)
        assertFalse(sinFirma.cuerpo.contains(K))
    }

    // ---- Confirmar el emparejamiento (protocolo v1 §4) ----
    private val ID = "a1b2c3d4e5f60718293a4b5c6d7e8f90"
    private val KC = "53263d7212eba40c8a6dab27c4deaad85e43c9b98ed61322be0a5ef45c27a9fe"
    private val CONF = """{"estado":"aprobado","dispositivo":"d1","credencial":"$K"}"""
    private val FIRMA_CONF = "83ab6e0f8616ee47dbfdca45a661b0bdb02ac49b50c52a1443aee0537b7a1812"

    @Test fun confirmacionValidaEntregaCredencialYDispositivo() {
        val r = ReglasPuente.resolverConfirmacion(KC, ID, 200, CONF, FIRMA_CONF)
        assertTrue(r.aprobado); assertEquals(K, r.credencial); assertEquals("d1", r.dispositivo)
        assertFalse(r.cuerpo.contains(K)); assertFalse(r.cuerpo.contains("credencial"))
    }

    @Test fun confirmacionSinFirmaONoFirmadaConKcNoGuardaNada() {
        for (f in listOf(null, "", "00".repeat(32))) {
            val r = ReglasPuente.resolverConfirmacion(KC, ID, 200, CONF, f)
            assertFalse(r.aprobado); assertEquals(null, r.credencial); assertEquals(null, r.dispositivo)
            assertFalse(r.cuerpo.contains(K))
        }
        val otraKc = Protocolo.claveCodigo("000000", ID)
        assertFalse(ReglasPuente.resolverConfirmacion(otraKc, ID, 200, CONF, FIRMA_CONF).aprobado)
    }

    @Test fun confirmacionConCredencialDeFormatoRaroSeDescarta() {
        val c = """{"estado":"aprobado","dispositivo":"d1","credencial":"<script>"}"""
        val f = Protocolo.firmaConfirmacion(KC, ID, 200, c)
        assertFalse(ReglasPuente.resolverConfirmacion(KC, ID, 200, c, f).aprobado)
    }

    @Test fun codigoIncorrectoPasaLosIntentosRestantes() {
        val r = ReglasPuente.resolverConfirmacion(KC, ID, 403, """{"estado":"codigo-incorrecto","intentos":2}""", null)
        assertFalse(r.aprobado); assertEquals(null, r.credencial)
        assertEquals("""{"estado":"codigo-incorrecto","intentos":2}""", r.cuerpo)
    }

    @Test fun codigoValido() {
        assertTrue(ReglasPuente.codigoValido("482913"))
        for (c in listOf("", "48291", "4829133", "48291a", " 48291", "٤٨٢٩١٣")) assertFalse(c, ReglasPuente.codigoValido(c))
    }
}
