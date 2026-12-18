package com.securise.guardmanagement.data.remote

import android.net.Uri
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import com.securise.guardmanagement.BuildConfig
import kotlinx.coroutines.tasks.await
import java.util.UUID

/**
 * Unified Firebase repository wired to project `gen-lang-client-0810041273`
 * and Firestore Enterprise database `ai-studio-a77043ca-5363-44aa-b980-a8862d6b9f95`.
 * Gracefully checks FirebaseApp initialization so UI still runs offline with Room
 * before `app/google-services.json` is added.
 */
object FirebaseService {
    val isConfigured: Boolean
        get() = try {
            FirebaseApp.getInstance()
            true
        } catch (_: Exception) {
            false
        }

    private fun auth(): FirebaseAuth = FirebaseAuth.getInstance()

    private fun db(): FirebaseFirestore =
        FirebaseFirestore.getInstance(FirebaseApp.getInstance(), BuildConfig.FIRESTORE_DATABASE_ID)

    private fun storage(): FirebaseStorage = FirebaseStorage.getInstance()

    suspend fun signInWithEmail(email: String, password: String): Result<String> = runCatching {
        val result = auth().signInWithEmailAndPassword(email.trim(), password).await()
        result.user?.uid ?: error("Authentication returned no user ID")
    }

    fun signOut() {
        runCatching { auth().signOut() }
    }

    fun currentUid(): String? = runCatching { auth().currentUser?.uid }.getOrNull()

    suspend fun uploadEvidencePhoto(folder: String, localUri: Uri): Result<String> = runCatching {
        val path = "$folder/${UUID.randomUUID()}.jpg"
        val ref = storage().reference.child(path)
        ref.putFile(localUri).await()
        ref.downloadUrl.await().toString()
    }

    suspend fun writeDocument(
        collection: String,
        docId: String,
        fields: Map<String, Any?>
    ): Result<Unit> = runCatching {
        val payload = fields.toMutableMap().apply {
            put("updatedAt", FieldValue.serverTimestamp())
            putIfAbsent("createdAt", FieldValue.serverTimestamp())
        }
        db().collection(collection).document(docId).set(payload).await()
    }

    suspend fun triggerSosAlert(
        branchId: String,
        senderName: String,
        lat: Double,
        lng: Double,
        message: String
    ): Result<String> = runCatching {
        val id = "sos_${System.currentTimeMillis()}"
        writeDocument(
            collection = "messages",
            docId = id,
            fields = mapOf(
                "senderUid" to (currentUid() ?: "offline_guard"),
                "senderName" to senderName,
                "branchId" to branchId,
                "type" to "emergency_broadcast",
                "title" to "EMERGENCY SOS ALERT",
                "body" to "$message (GPS: %.5f, %.5f)".format(lat, lng)
            )
        ).getOrThrow()
        id
    }
}
