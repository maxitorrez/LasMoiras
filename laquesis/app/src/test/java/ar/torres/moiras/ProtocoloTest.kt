package ar.torres.moiras

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Protocolo v1 (docs/architecture/protocolo-v1.md): vectores de prueba tal cual de la especificación.
class ProtocoloTest {
    private val K = "q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ"
    private val NONCE = "0123456789abcdef0123456789abcdef"
    private val ID = "a1b2c3d4e5f60718293a4b5c6d7e8f90"
    private val KC = "53263d7212eba40c8a6dab27c4deaad85e43c9b98ed61322be0a5ef45c27a9fe"
    private val CONF = """{"estado":"aprobado","dispositivo":"d1","credencial":"$K"}"""

    @Test fun v1_hashVacio() =
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", Protocolo.h(""))

    @Test fun v2_firmaDePedido() = assertEquals(
        "6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c",
        Protocolo.firmaPedido(K, "POST", "/api/v1/estado", 1796700000000L, NONCE, "")
    )

    @Test fun v3_firmaDeRespuesta() = assertEquals(
        "1b0682b689288503c36ff6993cf3da87e6844356476d0c946769636cf5a20a48",
        Protocolo.firmaRespuesta(K, NONCE, 200, """{"pc":{"cpu":21}}""")
    )

    @Test fun v4_claveDelCodigo() =
        assertEquals(KC, Protocolo.claveCodigo("482913", ID))

    @Test fun v5_pruebaDeConfirmacion() = assertEquals(
        "fa1eb6cdadcd47e3b0abb75ed63c74b6d12872d0b650bb49a5601ba5ae27e04d",
        Protocolo.pruebaConfirmacion(KC, ID)
    )

    @Test fun v6_firmaDeConfirmacion() {
        assertEquals("c04411bd117181e08d13448e905ae837efb9e12c522dca1acb2aa1cdc524b35f", Protocolo.h(CONF))
        assertEquals("83ab6e0f8616ee47dbfdca45a661b0bdb02ac49b50c52a1443aee0537b7a1812",
            Protocolo.firmaConfirmacion(KC, ID, 200, CONF))
    }

    @Test fun encabezadoAuthorization() = assertEquals(
        "Moiras disp=d1, ts=1796700000000, nonce=$NONCE, firma=6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c",
        Protocolo.encabezado("d1", K, "POST", "/api/v1/estado", 1796700000000L, NONCE, "")
    )

    @Test fun verificaRespuestaValidaYRechazaLasDemas() {
        val ok = "1b0682b689288503c36ff6993cf3da87e6844356476d0c946769636cf5a20a48"
        val cuerpo = """{"pc":{"cpu":21}}"""
        assertTrue(Protocolo.respuestaValida(K, NONCE, 200, cuerpo, ok))
        assertFalse(Protocolo.respuestaValida(K, NONCE, 200, cuerpo, null))
        assertFalse(Protocolo.respuestaValida(K, NONCE, 200, cuerpo, ""))
        assertFalse(Protocolo.respuestaValida(K, NONCE, 200, cuerpo, ok.uppercase().dropLast(1)))
        assertFalse(Protocolo.respuestaValida(K, NONCE, 201, cuerpo, ok))
        assertFalse(Protocolo.respuestaValida(K, NONCE, 200, """{"pc":{"cpu":22}}""", ok))
        assertFalse(Protocolo.respuestaValida("otra" + K, NONCE, 200, cuerpo, ok))
    }

    @Test fun verificaConfirmacion() {
        val ok = "83ab6e0f8616ee47dbfdca45a661b0bdb02ac49b50c52a1443aee0537b7a1812"
        assertTrue(Protocolo.confirmacionValida(KC, ID, 200, CONF, ok))
        assertFalse(Protocolo.confirmacionValida(KC, ID, 200, CONF, null))
        assertFalse(Protocolo.confirmacionValida(KC, ID, 200, CONF.replace("d1", "d2"), ok))
        assertFalse(Protocolo.confirmacionValida(Protocolo.claveCodigo("000000", ID), ID, 200, CONF, ok))
    }

    @Test fun nonceEsDe32HexYCambia() {
        val a = Protocolo.nonceAleatorio(); val b = Protocolo.nonceAleatorio()
        assertTrue(Regex("^[0-9a-f]{32}$").matches(a))
        assertFalse(a == b)
    }
}
