package ar.torres.moiras

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Panel v1 §4: el puente deja pasar solo POST /api/v1/panel con {visibles: [ids con formato de acción, ≤ 40]}.
class ReglasPanelTest {
    private val RUTA = "/api/v1/panel"

    @Test fun guardarPermitido() {
        assertTrue(ReglasPuente.solicitudPermitida("POST", RUTA, """{"visibles":["chrome","vscode","claude"]}"""))
        assertTrue(ReglasPuente.solicitudPermitida("POST", RUTA, """{"visibles":[]}"""))
        val cuarenta = (1..40).joinToString(",") { "\"a$it\"" }
        assertTrue(ReglasPuente.solicitudPermitida("POST", RUTA, """{"visibles":[$cuarenta]}"""))
    }

    // Panel v1 §5: los logos solo se leen, por la ruta exacta; nunca con parámetros ni rutas de archivo.
    @Test fun logosSoloLectura() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/logos", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/logos", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/logos/vscode", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/logos?ruta=C:/x.exe", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/logosx", null))
    }

    @Test fun rutaRechazada() {
        assertFalse(ReglasPuente.solicitudPermitida("GET", RUTA, null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "$RUTA/x", """{"visibles":[]}"""))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/panelx", """{"visibles":[]}"""))
    }

    @Test fun cuerposRechazados() {
        val cuarentaYUno = (1..41).joinToString(",") { "\"a$it\"" }
        for (c in listOf(
            null, "", "{}", "[]", "{roto",
            """{"visibles":"chrome"}""",
            """{"visibles":[5]}""",
            """{"visibles":["C:\\Windows\\calc.exe"]}""",
            """{"visibles":["../vscode"]}""",
            """{"visibles":["Chrome"]}""",
            """{"visibles":["chrome"],"programa":"x"}""",
            """{"visibles":[$cuarentaYUno]}"""
        )) assertFalse(c.toString(), ReglasPuente.solicitudPermitida("POST", RUTA, c))
    }
}
