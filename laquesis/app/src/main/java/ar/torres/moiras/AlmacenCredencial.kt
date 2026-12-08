package ar.torres.moiras

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** T-05: la credencial se guarda cifrada con una llave AES del Android Keystore (no exportable). */
class AlmacenCredencial(context: Context) {
    private val prefs = context.getSharedPreferences("moiras", Context.MODE_PRIVATE)
    private val alias = "moiras-credencial"

    private fun llave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(alias, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        )
        return gen.generateKey()
    }

    /** Guarda la credencial (cifrada) y el id de dispositivo que Cloto le asignó (protocolo v1 §2). */
    fun guardar(credencial: String, dispositivo: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, llave()) }
        val cifrado = c.doFinal(credencial.toByteArray(Charsets.UTF_8))
        prefs.edit()
            .putString("iv", Base64.encodeToString(c.iv, Base64.NO_WRAP))
            .putString("dato", Base64.encodeToString(cifrado, Base64.NO_WRAP))
            .putString("disp", dispositivo)
            .apply()
    }

    /** Id de dispositivo (no es secreto); null si no hay emparejamiento v1. */
    fun dispositivo(): String? = prefs.getString("disp", null)

    /** Emparejado de verdad: hay credencial y dispositivo (una credencial vieja sin id no sirve). */
    fun emparejado(): Boolean = dispositivo() != null && leer() != null

    fun leer(): String? {
        val iv = prefs.getString("iv", null) ?: return null
        val dato = prefs.getString("dato", null) ?: return null
        return try {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            String(c.doFinal(Base64.decode(dato, Base64.NO_WRAP)), Charsets.UTF_8)
        } catch (e: Exception) { olvidar(); null }
    }

    fun olvidar() { prefs.edit().remove("iv").remove("dato").remove("disp").apply() }
}
