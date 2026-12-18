package com.securise.guardmanagement.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface SyncQueueDao {
    @Query("SELECT * FROM sync_queue WHERE synced = 0 ORDER BY createdAtIso DESC")
    fun observePending(): Flow<List<SyncQueueEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(item: SyncQueueEntity)

    @Query("UPDATE sync_queue SET synced = 1 WHERE id = :id")
    suspend fun markSynced(id: String)
}

@Dao
interface AttendanceDao {
    @Query("SELECT * FROM attendance_cache ORDER BY dateStr DESC, checkInTime DESC")
    fun observeAll(): Flow<List<AttendanceEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: AttendanceEntity)
}

@Dao
interface PatrolDao {
    @Query("SELECT * FROM patrol_cache ORDER BY timestamp DESC")
    fun observeAll(): Flow<List<PatrolEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: PatrolEntity)
}

@Dao
interface IncidentDao {
    @Query("SELECT * FROM incident_cache ORDER BY timestamp DESC")
    fun observeAll(): Flow<List<IncidentEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: IncidentEntity)
}

@Dao
interface VisitorDao {
    @Query("SELECT * FROM visitor_cache ORDER BY id DESC")
    fun observeAll(): Flow<List<VisitorEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: VisitorEntity)
}

@Dao
interface ChecklistDao {
    @Query("SELECT * FROM checklist_cache WHERE checklistType = :type ORDER BY submittedAt DESC")
    fun observeByType(type: String): Flow<List<ChecklistEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: ChecklistEntity)
}
