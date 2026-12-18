package com.securise.guardmanagement.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        SyncQueueEntity::class,
        AttendanceEntity::class,
        PatrolEntity::class,
        IncidentEntity::class,
        VisitorEntity::class,
        ChecklistEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class GuardDatabase : RoomDatabase() {
    abstract fun syncQueueDao(): SyncQueueDao
    abstract fun attendanceDao(): AttendanceDao
    abstract fun patrolDao(): PatrolDao
    abstract fun incidentDao(): IncidentDao
    abstract fun visitorDao(): VisitorDao
    abstract fun checklistDao(): ChecklistDao

    companion object {
        @Volatile
        private var INSTANCE: GuardDatabase? = null

        fun getInstance(context: Context): GuardDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    GuardDatabase::class.java,
                    "securise_guard_management.db"
                ).fallbackToDestructiveMigration().build().also { INSTANCE = it }
            }
    }
}
