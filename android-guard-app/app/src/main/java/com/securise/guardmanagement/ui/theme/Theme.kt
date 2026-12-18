package com.securise.guardmanagement.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val NavyPrimary = Color(0xFF0F172A)
val BlueAccent = Color(0xFF2563EB)
val EmeraldSafe = Color(0xFF059669)
val AmberWarn = Color(0xFFD97706)
val RedAlert = Color(0xFFDC2626)
val IndigoHoliday = Color(0xFF4F46E5)

private val LightColors = lightColorScheme(
    primary = BlueAccent,
    onPrimary = Color.White,
    secondary = NavyPrimary,
    onSecondary = Color.White,
    tertiary = EmeraldSafe,
    error = RedAlert,
    background = Color(0xFFF8FAFC),
    surface = Color.White,
    onBackground = NavyPrimary,
    onSurface = NavyPrimary
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF60A5FA),
    onPrimary = NavyPrimary,
    secondary = Color(0xFF94A3B8),
    onSecondary = NavyPrimary,
    tertiary = Color(0xFF34D399),
    error = Color(0xFFF87171),
    background = Color(0xFF020617),
    surface = Color(0xFF0F172A),
    onBackground = Color(0xFFF1F5F9),
    onSurface = Color(0xFFF1F5F9)
)

@Composable
fun SecurityGuardTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
