package ar.torres.moiras

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Widgets v1 §1: el puente admite solo las rutas exactas de los widgets (GET); W9 vive en el teléfono.
class ReglasWidgetsTest {
    @Test fun rutasDeWidgetsSoloGetExacto() {
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado", null))
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/historial", null))
        assertTrue(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima", null))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/clima", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("POST", "/api/v1/estado/historial", "{}"))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima/x", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/climax", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/otra", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/estado/historial/x", null))
        assertFalse(ReglasPuente.solicitudPermitida("GET", "/api/v1/clima?lat=1", null))
    }

    // W9: el temporizador lo cuenta el nativo; la interfaz solo pide segundos enteros entre 1 s y 3 h.
    @Test fun segundosDelTemporizador() {
        assertTrue(ReglasPuente.segundosTemporizadorValidos(1))
        assertTrue(ReglasPuente.segundosTemporizadorValidos(25 * 60))
        assertTrue(ReglasPuente.segundosTemporizadorValidos(3 * 3600))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(0))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(-5))
        assertFalse(ReglasPuente.segundosTemporizadorValidos(3 * 3600 + 1))
    }
}
