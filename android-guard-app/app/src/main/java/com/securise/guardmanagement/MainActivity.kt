package com.securise.guardmanagement

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.securise.guardmanagement.ui.AppNavigation
import com.securise.guardmanagement.ui.theme.SecurityGuardTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            SecurityGuardTheme {
                AppNavigation()
            }
        }
    }
}
