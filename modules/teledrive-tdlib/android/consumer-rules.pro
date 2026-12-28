# Consumer R8/ProGuard rules for the teledrive-tdlib module.
#
# WorkManager, Room and AndroidX Startup instantiate classes reflectively.
# Without these keeps, R8 strips their no-arg constructors in release
# builds and the app crashes at launch inside
# androidx.startup.InitializationProvider with:
#   NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>
# (observed in TeleDrive v0.0.4).

# WorkManager: database, workers and initializer are created reflectively.
-keep class androidx.work.** { *; }
-keep class * extends androidx.work.ListenableWorker {
    <init>(android.content.Context, androidx.work.WorkerParameters);
}

# Room: generated *_Impl database classes are instantiated by reflection
# through their no-arg constructor.
-keep class * extends androidx.room.RoomDatabase { <init>(); }

# AndroidX Startup: InitializationProvider and every Initializer.
-keep class androidx.startup.** { *; }
-keep class * implements androidx.startup.Initializer { <init>(); }

-dontwarn androidx.work.**
-dontwarn androidx.room.**
-dontwarn androidx.startup.**
