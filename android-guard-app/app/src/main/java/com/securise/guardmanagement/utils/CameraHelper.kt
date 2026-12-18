package com.securise.guardmanagement.utils

import android.content.Context
import android.net.Uri
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.io.File

object CameraHelper {
    fun capturePhoto(
        context: Context,
        imageCapture: ImageCapture,
        filePrefix: String,
        onSuccess: (Uri) -> Unit,
        onError: (Throwable) -> Unit
    ) {
        val dir = File(context.cacheDir, "photos").apply { mkdirs() }
        val file = File(dir, "${filePrefix}_${System.currentTimeMillis()}.jpg")
        val outputOptions = ImageCapture.OutputFileOptions.Builder(file).build()
        imageCapture.takePicture(
            outputOptions,
            ContextCompat.getMainExecutor(context),
            object : ImageCapture.OnImageSavedCallback {
                override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                    onSuccess(Uri.fromFile(file))
                }

                override fun onError(exception: ImageCaptureException) {
                    onError(exception)
                }
            }
        )
    }
}

@Composable
fun CameraXPreviewBox(
    modifier: Modifier = Modifier,
    useFrontCamera: Boolean = false,
    capturePrefix: String = "guard_photo",
    onPhotoCaptured: (Uri) -> Unit,
    onError: (String) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val imageCapture = remember { ImageCapture.Builder().build() }

    Box(modifier = modifier) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val previewView = PreviewView(ctx)
                val future = ProcessCameraProvider.getInstance(ctx)
                future.addListener({
                    try {
                        val provider = future.get()
                        val preview = Preview.Builder().build().also {
                            it.setSurfaceProvider(previewView.surfaceProvider)
                        }
                        val selector = if (useFrontCamera) {
                            CameraSelector.DEFAULT_FRONT_CAMERA
                        } else {
                            CameraSelector.DEFAULT_BACK_CAMERA
                        }
                        provider.unbindAll()
                        provider.bindToLifecycle(lifecycleOwner, selector, preview, imageCapture)
                    } catch (ex: Exception) {
                        onError(ex.message ?: "CameraX failed to initialize")
                    }
                }, ContextCompat.getMainExecutor(ctx))
                previewView
            }
        )
        Button(
            modifier = Modifier.align(Alignment.BottomCenter),
            onClick = {
                CameraHelper.capturePhoto(
                    context = context,
                    imageCapture = imageCapture,
                    filePrefix = capturePrefix,
                    onSuccess = onPhotoCaptured,
                    onError = { onError(it.message ?: "Photo capture failed") }
                )
            }
        ) {
            Text("Capture Photo")
        }
    }
}
