package ar.torres.moiras

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Átropos v1 §4/§5: la única escritura de permisos que el puente deja pasar es
// POST /api/v1/permisos/{id}/decision con {decision, confirmacion?}; lo valida la parte nativa,
// no la interfaz web (T-09, T-14).
class ReglasDecisionTest {
    private val ID = "AbCdEfGhIjKlMnOpQrStUv" // 22 caracteres base64url (128 bits)
    private val RUTA = "/api/v1/permisos/$ID/decision"
    private val TOKEN = "Zz9_-aBcDeFgHiJkLmNoPq"

    @Test fun rutaDeDecisionPermitida() {
        assertTrue(ReglasPuente.permitida("POST", RUTA))
        assertTrue(ReglasPuente.permitida("POST", "/api/v1/permisos/" + "_-_-_-_-_-_-_-_-_-_-_-".substring(0, 22) + "/decision"))
    }

    @Test fun rutaDeDecisionRechazada() {
        for ((m, r) in listOf(
            "GET" to RUTA,
            "PUT" to RUTA,
            "POST" to "/api/v1/permisos/${ID.dropLast(1)}/decision",          // id corto
            "POST" to "/api/v1/permisos/${ID}x/decision",                      // id largo
            "POST" to "/api/v1/permisos/${ID.dropLast(1)}+/decision",          // caracter fuera de base64url
            "POST" to "/api/v1/permisos/${ID.dropLast(1)}=/decision",
            "POST" to "/api/v1/permisos/${ID.dropLast(1)}./decision",
            "POST" to "/api/v1/permisos/$ID",                                  // sin /decision
            "POST" to "/api/v1/permisos/$ID/decision/x",
            "POST" to "/api/v1/permisos/$ID/decision?x=1",
            "POST" to "/api/v1/permisos/../decision",
            "POST" to "/api/v1/permisos//decision",
            "POST" to "/api/v1/permisos",
            "GET" to "/api/v1/permisos/$ID",
            "POST" to "/api/v1/permisos/$ID/aprobar"
        )) assertFalse("$m $r", ReglasPuente.permitida(m, r))
    }

    @Test fun cuerpoValido() {
        assertTrue(ReglasPuente.cuerpoDecisionValido("""{"decision":"aprobar"}"""))
        assertTrue(ReglasPuente.cuerpoDecisionValido("""{"decision":"denegar"}"""))
        assertTrue(ReglasPuente.cuerpoDecisionValido("""{"decision":"aprobar","confirmacion":"$TOKEN"}"""))
    }

    @Test fun cuerpoRechazado() {
        for (c in listOf(
            "",
            "no es json",
            "[]",
            "{}",
            """{"decision":"permitir"}""",
            """{"decision":"APROBAR"}""",
            """{"decision":" aprobar"}""",
            """{"decision":""}""",
            """{"decision":null}""",
            """{"decision":true}""",
            """{"decision":["aprobar"]}""",
            """{"decision":"aprobar","extra":1}""",
            """{"decision":"aprobar","updatedInput":{"command":"rm -rf /"}}""",
            """{"decision":"aprobar","confirmacion":123}""",
            """{"decision":"aprobar","confirmacion":null}""",
            """{"decision":"aprobar","confirmacion":""}""",
            """{"decision":"aprobar","confirmacion":"corta"}""",
            """{"decision":"aprobar","confirmacion":"${TOKEN}${TOKEN}${TOKEN}"}""",
            """{"decision":"aprobar","confirmacion":"<script>alert(1)</script>"}""",
            """{"decision":"denegar","confirmacion":"$TOKEN"}""",
            """{"confirmacion":"$TOKEN"}"""
        )) assertFalse(c, ReglasPuente.cuerpoDecisionValido(c))
    }

    @Test fun solicitudCompletaExigeRutaYCuerpo() {
        assertTrue(ReglasPuente.solicitudPermitida("POST", RUTA, """{"decision":"denegar"}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", RUTA, null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", RUTA, """{"decision":"x"}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/permisos/corto/decision", """{"decision":"denegar"}"""))
        // las demás rutas siguen como antes
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/hooks/v1/stop", null))
    }
}
