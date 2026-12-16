package expo.modules.logindevice

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.math.BigInteger
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPrivateKeySpec
import java.security.spec.ECPublicKeySpec
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

object Mail {
  private const val BOX = "login.mail.box"
  private const val PEN = "login.mail.pen"
  private const val WRAP = "login.mail.state"
  private val store: KeyStore by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }
  private val curve: ECParameterSpec by lazy { AlgorithmParameters.getInstance("EC").apply { init(ECGenParameterSpec("secp256r1")) }.getParameterSpec(ECParameterSpec::class.java) }

  fun bytes(text: String): ByteArray = Base64.decode(text, Base64.DEFAULT)
  fun text(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)

  private fun fixed(value: BigInteger): ByteArray = value.toByteArray().let { if (it.size > 32) it.copyOfRange(it.size - 32, it.size) else ByteArray(32 - it.size) + it }
  private fun point(key: PublicKey): ByteArray = (key as ECPublicKey).w.let { byteArrayOf(4) + fixed(it.affineX) + fixed(it.affineY) }
  private fun public(point: ByteArray): PublicKey = KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(BigInteger(1, point.copyOfRange(1, 33)), BigInteger(1, point.copyOfRange(33, 65))), curve))
  private fun private(scalar: String): PrivateKey = KeyFactory.getInstance("EC").generatePrivate(ECPrivateKeySpec(BigInteger(1, bytes(scalar)), curve))

  private fun generate(alias: String, purpose: Int): PublicKey {
    val spec = KeyGenParameterSpec.Builder(alias, purpose).setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1")).setDigests(KeyProperties.DIGEST_SHA256).setUnlockedDeviceRequired(true).build()
    return KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").apply { initialize(spec) }.generateKeyPair().public
  }

  fun make(): Map<String, String> {
    forgetKeys()
    return mapOf("box" to text(point(generate(BOX, KeyProperties.PURPOSE_AGREE_KEY))), "pen" to text(point(generate(PEN, KeyProperties.PURPOSE_SIGN))))
  }

  private fun forgetKeys() = listOf(BOX, PEN).forEach { if (store.containsAlias(it)) store.deleteEntry(it) }

  fun forget(context: Context) {
    forgetKeys()
    save(context, null)
  }

  private fun kept(alias: String): PrivateKey = store.getKey(alias, null) as? PrivateKey ?: throw LoginDeviceException("This phone holds no message key.")

  fun agree(scalar: String?, peer: String): String {
    val agreement = if (scalar == null) KeyAgreement.getInstance("ECDH", "AndroidKeyStore").apply { init(kept(BOX)) } else KeyAgreement.getInstance("ECDH").apply { init(private(scalar)) }
    agreement.doPhase(public(bytes(peer)), true)
    return text(agreement.generateSecret())
  }

  fun once(peer: String, scalar: String?): Map<String, String> {
    val pair = if (scalar == null) KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair() else null
    val mine = pair?.private ?: private(scalar!!)
    val shown = pair?.public ?: throw LoginDeviceException("A fixed key is for the self-test, which runs on iOS only.")
    val agreement = KeyAgreement.getInstance("ECDH").apply { init(mine); doPhase(public(bytes(peer)), true) }
    return mapOf("epk" to text(point(shown)), "secret" to text(agreement.generateSecret()))
  }

  private fun raw(der: ByteArray): ByteArray {
    var at = 2 + (if (der[1].toInt() and 0x80 != 0) der[1].toInt() and 0x7f else 0)
    val parts = (0 until 2).map {
      val length = der[at + 1].toInt()
      val value = BigInteger(1, der.copyOfRange(at + 2, at + 2 + length))
      at += 2 + length
      fixed(value)
    }
    return parts[0] + parts[1]
  }

  private fun der(raw: ByteArray): ByteArray {
    val parts = listOf(raw.copyOfRange(0, 32), raw.copyOfRange(32, 64)).map { BigInteger(1, it).toByteArray() }
    val body = parts.fold(ByteArray(0)) { all, part -> all + byteArrayOf(2, part.size.toByte()) + part }
    return byteArrayOf(0x30, body.size.toByte()) + body
  }

  fun sign(scalar: String?, data: String): String {
    val signature = Signature.getInstance("SHA256withECDSA").apply { initSign(if (scalar == null) kept(PEN) else private(scalar)); update(bytes(data)) }
    return text(raw(signature.sign()))
  }

  fun verify(point: String, signature: String, data: String): Boolean = try {
    Signature.getInstance("SHA256withECDSA").apply { initVerify(public(bytes(point))); update(bytes(data)) }.verify(der(bytes(signature)))
  } catch (_: Exception) {
    false
  }

  private fun hmac(key: ByteArray, data: ByteArray): ByteArray = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(key, "HmacSHA256")) }.doFinal(data)

  fun derive(secret: String, salt: String, info: String): String = text(hmac(hmac(bytes(salt), bytes(secret)), bytes(info) + byteArrayOf(1)))

  private fun gcm(mode: Int, key: ByteArray, iv: String, aad: String?): Cipher = Cipher.getInstance("AES/GCM/NoPadding").apply {
    init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, bytes(iv)))
    if (aad != null) updateAAD(bytes(aad))
  }

  fun lock(key: String, iv: String, aad: String?, plain: String): String = text(gcm(Cipher.ENCRYPT_MODE, bytes(key), iv, aad).doFinal(bytes(plain)))

  fun unlock(key: String, iv: String, aad: String?, sealed: String): String = text(gcm(Cipher.DECRYPT_MODE, bytes(key), iv, aad).doFinal(bytes(sealed)))

  fun digest(data: String): String = text(MessageDigest.getInstance("SHA-256").digest(bytes(data)))

  fun random(length: Int): String = text(ByteArray(length.coerceIn(0, 1024)).also { SecureRandom().nextBytes(it) })

  private fun wrapping(): SecretKey = (store.getKey(WRAP, null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
    init(KeyGenParameterSpec.Builder(WRAP, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setUnlockedDeviceRequired(true).build())
  }.generateKey()

  fun save(context: Context, value: String?) {
    val prefs = context.getSharedPreferences("login.mail", Context.MODE_PRIVATE).edit()
    if (value == null) {
      prefs.remove("state").apply()
      return
    }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, wrapping()) }
    prefs.putString("state", text(cipher.iv + cipher.doFinal(value.toByteArray()))).apply()
  }

  fun load(context: Context): String? {
    val held = context.getSharedPreferences("login.mail", Context.MODE_PRIVATE).getString("state", null) ?: return null
    return try {
      val all = bytes(held)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, wrapping(), GCMParameterSpec(128, all.copyOfRange(0, 12))) }
      String(cipher.doFinal(all.copyOfRange(12, all.size)))
    } catch (_: Exception) {
      null
    }
  }
}
