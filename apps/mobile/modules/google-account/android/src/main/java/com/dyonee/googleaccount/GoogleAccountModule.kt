package com.dyonee.googleaccount

import android.util.Base64
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import java.security.SecureRandom

// Which of the two comes back depends on the version of Google Play services; the content is the same.
private val GOOGLE_TOKENS = setOf(
  GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL,
  GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL,
)

private class GoogleAccountException(message: String, cause: Throwable? = null) :
  CodedException("ERR_GOOGLE_ACCOUNT", message, cause)

/** Shows Android's own "choose a Google account" window. */
class GoogleAccountModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleAccount")

    // The chosen account's ID token with the nonce it was made for, or null when the person closed the window.
    AsyncFunction("pickAsync") Coroutine { webClientId: String ->
      pick(webClientId)
    }
  }

  private suspend fun pick(webClientId: String): Map<String, String>? {
    val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
    // Google puts the hash in the token and Supabase gets the original, so a stolen token is useless by itself.
    val nonce = ByteArray(32).also { SecureRandom().nextBytes(it) }
      .let { Base64.encodeToString(it, Base64.NO_WRAP or Base64.URL_SAFE or Base64.NO_PADDING) }
    val hashed = MessageDigest.getInstance("SHA-256").digest(nonce.toByteArray())
      .joinToString("") { "%02x".format(java.util.Locale.ROOT, it) }
    val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(hashed).build()

    try {
      val credential = CredentialManager.create(activity)
        .getCredential(activity, GetCredentialRequest.Builder().addCredentialOption(option).build())
        .credential
      if (credential !is CustomCredential || credential.type !in GOOGLE_TOKENS) {
        throw GoogleAccountException("Unexpected credential: ${credential.type}")
      }
      return mapOf("idToken" to GoogleIdTokenCredential.createFrom(credential.data).idToken, "nonce" to nonce)
    } catch (e: GetCredentialCancellationException) {
      // Google also reports its own failures as cancelled, such as "[16] Account reauth failed" when this app
      // isn't registered in Google Cloud.
      val reason = e.message.orEmpty()
      if (reason.startsWith("[") && !reason.contains("cancel", ignoreCase = true)) throw GoogleAccountException(reason, e)
      return null
    } catch (e: GetCredentialException) {
      throw GoogleAccountException(e.message ?: e.type, e)
    }
  }
}
