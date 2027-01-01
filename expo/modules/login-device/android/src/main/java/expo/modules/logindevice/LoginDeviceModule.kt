package expo.modules.logindevice

import android.content.Context
import android.content.RestrictionsManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.DigitalCredential
import androidx.credentials.ExperimentalDigitalCredentialApi
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetDigitalCredentialOption
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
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

    Constants("platform" to "android", "attestationSupported" to true, "passkeySupported" to (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P))

    // What the agency's device management (EMM) put in this app's managed configuration, or null on any other phone.
    AsyncFunction("managedDevice") {
      val manager = appContext.reactContext?.getSystemService(Context.RESTRICTIONS_SERVICE) as? RestrictionsManager
      manager?.applicationRestrictions?.getString("deviceToken")
    }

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

    // A passkey in the phone's own password manager. The request and the answer are WebAuthn JSON, written and read in
    // src/login/android-passkey.ts.
    AsyncFunction("createPasskeyJson") { request: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(LoginDeviceException("The app is not on screen."))
        return@AsyncFunction
      }
      CoroutineScope(Dispatchers.Main).launch {
        try {
          val made = CredentialManager.create(activity).createCredential(activity, CreatePublicKeyCredentialRequest(request))
          if (made is CreatePublicKeyCredentialResponse) promise.resolve(made.registrationResponseJson)
          else promise.reject(LoginDeviceException("The passkey could not be made."))
        } catch (e: CreateCredentialCancellationException) {
          promise.reject("ERR_PASSKEY_CANCELLED", "No passkey was made.", e)
        } catch (e: CreateCredentialException) {
          promise.reject(LoginDeviceException("The passkey could not be made."))
        } catch (e: IllegalArgumentException) {
          promise.reject(LoginDeviceException("The request could not be read."))
        }
      }
    }

    AsyncFunction("getPasskeyJson") { request: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(LoginDeviceException("The app is not on screen."))
        return@AsyncFunction
      }
      CoroutineScope(Dispatchers.Main).launch {
        try {
          val option = GetPublicKeyCredentialOption(request)
          val used = CredentialManager.create(activity).getCredential(activity, GetCredentialRequest(listOf(option))).credential
          if (used is PublicKeyCredential) promise.resolve(used.authenticationResponseJson)
          else promise.reject(LoginDeviceException("The passkey could not be used."))
        } catch (e: GetCredentialCancellationException) {
          promise.reject("ERR_PASSKEY_CANCELLED", "No passkey was used.", e)
        } catch (e: NoCredentialException) {
          promise.reject("ERR_PASSKEY_NONE", "This phone has no passkey for this account.", e)
        } catch (e: GetCredentialException) {
          promise.reject(LoginDeviceException("The passkey could not be used."))
        } catch (e: IllegalArgumentException) {
          promise.reject(LoginDeviceException("The request could not be read."))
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
