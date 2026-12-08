package ar.torres.moiras

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Protocolo de autenticación v1 (docs/architecture/protocolo-v1.md). Lógica pura, sin APIs de Android. */
object Protocolo {
    private val HEX = "0123456789abcdef".toCharArray()

    fun hex(b: ByteArray): String {
        val s = StringBuilder(b.size * 2)
        for (x in b) { s.append(HEX[(x.toInt() shr 4) and 15]); s.append(HEX[x.toInt() and 15]) }
        return s.toString()
    }

    fun deHex(s: String): ByteArray {
        require(s.length % 2 == 0)
        return ByteArray(s.length / 2) { ((Character.digit(s[it * 2], 16) shl 4) or Character.digit(s[it * 2 + 1], 16)).toByte() }
    }

    /** H(x): SHA-256 de la cadena UTF-8, en hex minúscula. */
    fun h(x: String): String = hex(MessageDigest.getInstance("SHA-256").digest(x.toByteArray(Charsets.UTF_8)))

    private fun macBytes(clave: ByteArray, x: String): String {
        val m = Mac.getInstance("HmacSHA256")
        m.init(SecretKeySpec(clave, "HmacSHA256"))
        return hex(m.doFinal(x.toByteArray(Charsets.UTF_8)))
    }

    /** MAC con una clave textual (credencial, código): se usan sus bytes UTF-8. */
    fun mac(clave: String, x: String): String = macBytes(clave.toByteArray(Charsets.UTF_8), x)

    /** MAC con una clave hex (kc): se usan los bytes que representa. */
    fun macHex(claveHex: String, x: String): String = macBytes(deHex(claveHex), x)

    /** Comparación en tiempo constante; null o largo distinto = falso. */
    fun iguales(a: String, b: String?): Boolean =
        b != null && MessageDigest.isEqual(a.toByteArray(Charsets.UTF_8), b.toByteArray(Charsets.UTF_8))

    fun nonceAleatorio(): String = ByteArray(16).also { SecureRandom().nextBytes(it) }.let { hex(it) }

    fun firmaPedido(credencial: String, metodo: String, ruta: String, ts: Long, nonce: String, cuerpo: String): String =
        mac(credencial, "$metodo\n$ruta\n$ts\n$nonce\n${h(cuerpo)}")

    fun encabezado(disp: String, credencial: String, metodo: String, ruta: String, ts: Long, nonce: String, cuerpo: String): String =
        "Moiras disp=$disp, ts=$ts, nonce=$nonce, firma=${firmaPedido(credencial, metodo, ruta, ts, nonce, cuerpo)}"

    fun firmaRespuesta(credencial: String, nonce: String, status: Int, cuerpo: String): String =
        mac(credencial, "resp\n$nonce\n$status\n${h(cuerpo)}")

    fun respuestaValida(credencial: String, nonce: String, status: Int, cuerpo: String, firma: String?): Boolean =
        iguales(firmaRespuesta(credencial, nonce, status, cuerpo), firma)

    /** kc = MAC(código, "moiras-emparejar\n" + id), en hex. */
    fun claveCodigo(codigo: String, id: String): String = mac(codigo, "moiras-emparejar\n$id")

    fun pruebaConfirmacion(kc: String, id: String): String = macHex(kc, "confirmar\n$id")

    fun firmaConfirmacion(kc: String, id: String, status: Int, cuerpo: String): String =
        macHex(kc, "resp-emparejar\n$id\n$status\n${h(cuerpo)}")

    fun confirmacionValida(kc: String, id: String, status: Int, cuerpo: String, firma: String?): Boolean =
        iguales(firmaConfirmacion(kc, id, status, cuerpo), firma)
}
