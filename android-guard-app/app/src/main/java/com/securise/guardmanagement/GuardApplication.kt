package com.securise.guardmanagement

import android.app.Application
import com.securise.guardmanagement.data.local.GuardDatabase
import com.securise.guardmanagement.utils.NotificationHelper

class GuardApplication : Application() {
    val database: GuardDatabase by lazy { GuardDatabase.getInstance(this) }

    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createChannels(this)
    }
}
