package expo.modules.logindevice

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.DigitalCredential
import androidx.credentials.ExperimentalDigitalCredentialApi
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetDigitalCredentialOption
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.fragment.app.FragmentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec

class LoginDeviceException(message: String) : CodedException(message)

@OptIn(ExperimentalDigitalCredentialApi::class)
class LoginDeviceModule : Module() {
  private val store: KeyStore by lazy { KeyStore.getInstance("AndroidKeyStore").apply { load(null) } }

  private fun alias(id: String) = "login.device-key.$id"

  private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)

  private fun decode(text: String) = Base64.decode(text, Base64.DEFAULT)

  private fun fixed(value: ByteArray): ByteArray {
    val trimmed = value.dropWhile { it == 0.toByte() }.toByteArray()
    return ByteArray(32 - trimmed.size) + trimmed
  }

  private fun point(key: ECPublicKey) = byteArrayOf(4) + fixed(key.w.affineX.toByteArray()) + fixed(key.w.affineY.toByteArray())

  private fun generate(alias: String, challenge: ByteArray, guarded: Boolean, strongBox: Boolean): java.security.KeyPair {
    val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
      .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
      .setDigests(KeyProperties.DIGEST_SHA256)
      .setAttestationChallenge(challenge)
      .setIsStrongBoxBacked(strongBox)
    if (guarded) {
      spec.setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
    }
    val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
    generator.initialize(spec.build())
    return generator.generateKeyPair()
  }

  private fun create(alias: String, challenge: ByteArray, guarded: Boolean): Map<String, Any> {
    if (store.containsAlias(alias)) store.deleteEntry(alias)
    val pair = try {
      generate(alias, challenge, guarded, true)
    } catch (e: StrongBoxUnavailableException) {
      generate(alias, challenge, guarded, false)
    }
    val certificates = store.getCertificateChain(alias).map { encode(it.encoded) }
    return mapOf("publicKey" to encode(point(pair.public as ECPublicKey)), "certificates" to certificates, "spki" to encode(pair.public.encoded))
  }

  override fun definition() = ModuleDefinition {
    Name("LoginDevice")

    Constants("platform" to "android", "attestationSupported" to true, "mailSupported" to (Build.VERSION.SDK_INT >= 31), "launchArguments" to emptyList<String>())

    AsyncFunction("mailMake") { -> Mail.make() }
    AsyncFunction("mailForget") { -> Mail.forget(appContext.reactContext!!) }
    AsyncFunction("mailLoad") { -> Mail.load(appContext.reactContext!!) }
    AsyncFunction("mailSave") { value: String? -> Mail.save(appContext.reactContext!!, value) }
    AsyncFunction("mailAgree") { scalar: String?, peer: String -> Mail.agree(scalar, peer) }
    AsyncFunction("mailOnce") { peer: String, scalar: String? -> Mail.once(peer, scalar) }
    AsyncFunction("mailSign") { scalar: String?, data: String -> Mail.sign(scalar, data) }
    AsyncFunction("mailVerify") { point: String, signature: String, data: String -> Mail.verify(point, signature, data) }
    AsyncFunction("mailDerive") { secret: String, salt: String, info: String -> Mail.derive(secret, salt, info) }
    AsyncFunction("mailLock") { key: String, iv: String, aad: String?, plain: String -> Mail.lock(key, iv, aad, plain) }
    AsyncFunction("mailUnlock") { key: String, iv: String, aad: String?, sealed: String -> Mail.unlock(key, iv, aad, sealed) }
    AsyncFunction("mailDigest") { data: String -> Mail.digest(data) }
    Function("mailRandom") { length: Int -> Mail.random(length) }

    AsyncFunction("createKey") { id: String, challenge: String ->
      create(alias(id), decode(challenge), true)
    }

    AsyncFunction("hasKey") { id: String ->
      store.containsAlias(alias(id))
    }

    AsyncFunction("removeKey") { id: String ->
      if (store.containsAlias(alias(id))) store.deleteEntry(alias(id))
    }

    AsyncFunction("sign") { id: String, data: String, reason: String, promise: Promise ->
      val key = store.getKey(alias(id), null) as? PrivateKey
      val activity = appContext.currentActivity as? FragmentActivity
      if (key == null || activity == null) {
        promise.reject(LoginDeviceException("This phone holds no sign-in key for this account."))
        return@AsyncFunction
      }
      val signature = Signature.getInstance("SHA256withECDSA")
      try {
        signature.initSign(key)
      } catch (e: Exception) {
        promise.reject(LoginDeviceException("The sign-in key on this phone is no longer usable. Add this phone again."))
        return@AsyncFunction
      }
      activity.runOnUiThread {
        val prompt = BiometricPrompt(
          activity,
          ContextCompat.getMainExecutor(activity),
          object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
              try {
                val unlocked = result.cryptoObject?.signature ?: signature
                unlocked.update(decode(data))
                promise.resolve(encode(unlocked.sign()))
              } catch (e: Exception) {
                promise.reject(LoginDeviceException("Nothing was signed."))
              }
            }

            override fun onAuthenticationError(code: Int, message: CharSequence) {
              promise.reject(LoginDeviceException("Your fingerprint or face was not checked, so nothing was signed."))
            }
          },
        )
        val info = BiometricPrompt.PromptInfo.Builder().setTitle(reason).setNegativeButtonText("Cancel").setAllowedAuthenticators(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG).build()
        prompt.authenticate(info, BiometricPrompt.CryptoObject(signature))
      }
    }

    AsyncFunction("digitalIDAvailable") { _: String -> false }

    AsyncFunction("digitalCredentialsAvailable") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && appContext.currentActivity != null
    }

    AsyncFunction("presentDigitalCredential") { request: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(LoginDeviceException("The app is not on screen."))
        return@AsyncFunction
      }
      CoroutineScope(Dispatchers.Main).launch {
        try {
          val option = GetDigitalCredentialOption(requestJson = request)
          val result = CredentialManager.create(activity).getCredential(activity, GetCredentialRequest(listOf(option)))
          val credential = result.credential
          if (credential is DigitalCredential) promise.resolve(credential.credentialJson)
          else promise.reject(LoginDeviceException("The wallet did not return an ID."))
        } catch (e: GetCredentialCancellationException) {
          promise.reject("ERR_WALLET_CANCELLED", "Nothing was shared.", e)
        } catch (e: NoCredentialException) {
          promise.reject("ERR_WALLET_NO_ID", "There is no ID in a wallet to share.", e)
        } catch (e: GetCredentialException) {
          promise.reject(LoginDeviceException("Nothing was shared from your wallet."))
        }
      }
    }

    AsyncFunction("enrolAttestation") { clientDataHash: String ->
      val made = create("login.app-attestation", decode(clientDataHash), false)
      val keyId = encode(MessageDigest.getInstance("SHA-256").digest(decode(made["spki"] as String)))
      mapOf("keyId" to keyId, "attestation" to made["certificates"])
    }

    AsyncFunction("assertAttestation") { _: String, clientData: String ->
      val key = store.getKey("login.app-attestation", null) as? PrivateKey ?: throw LoginDeviceException("This phone has not been attested.")
      val signature = Signature.getInstance("SHA256withECDSA")
      signature.initSign(key)
      signature.update(decode(clientData))
      encode(signature.sign())
    }
  }
}
