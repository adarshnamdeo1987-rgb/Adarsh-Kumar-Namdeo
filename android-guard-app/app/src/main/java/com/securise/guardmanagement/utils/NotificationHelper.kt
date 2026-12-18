package com.securise.guardmanagement.utils

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object NotificationHelper {
    const val CHANNEL_SOS = "sos_alerts"
    const val CHANNEL_OPS = "operations_updates"

    fun createChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = context.getSystemService(NotificationManager::class.java)
            mgr.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_SOS,
                    "Emergency SOS Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "High-priority panic and emergency dispatch alerts."
                    enableVibration(true)
                }
            )
            mgr.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_OPS,
                    "Shift, Patrol & Gate Alerts",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Attendance, visitor pass approvals, and patrol reminders."
                }
            )
        }
    }

    @SuppressLint("MissingPermission")
    fun sendNotification(
        context: Context,
        channelId: String,
        title: String,
        body: String,
        notificationId: Int = System.currentTimeMillis().toInt()
    ) {
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(
                if (channelId == CHANNEL_SOS) NotificationCompat.PRIORITY_HIGH
                else NotificationCompat.PRIORITY_DEFAULT
            )
            .setAutoCancel(true)

        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        }
    }
}
