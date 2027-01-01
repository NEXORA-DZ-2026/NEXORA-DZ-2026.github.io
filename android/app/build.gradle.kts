plugins {
 id("com.android.application")
 id("org.jetbrains.kotlin.android")
}
val signingStoreFile = System.getenv("ANDROID_KEYSTORE_FILE")
val signingStorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val signingKeyAlias = System.getenv("ANDROID_KEY_ALIAS")
val signingKeyPassword = System.getenv("ANDROID_KEY_PASSWORD")
android {
 namespace = "dz.nexora.app"
 compileSdk = 35
 defaultConfig {
  applicationId = "dz.nexora.app"
  minSdk = 23
  targetSdk = 35
  versionCode = 1
  versionName = "1.0.0"
 }
 buildTypes {
  debug { applicationIdSuffix = ".debug"; versionNameSuffix = "-debug" }
  release {
   isMinifyEnabled = false
   if (!signingStoreFile.isNullOrBlank() && !signingStorePassword.isNullOrBlank() &&
       !signingKeyAlias.isNullOrBlank() && !signingKeyPassword.isNullOrBlank()) {
    signingConfigs {
     create("nexoraRelease") {
      storeFile = file(signingStoreFile)
      storePassword = signingStorePassword
      keyAlias = signingKeyAlias
      keyPassword = signingKeyPassword
     }
    }
    signingConfig = signingConfigs.getByName("nexoraRelease")
   }
  }
 }
 compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
 kotlinOptions { jvmTarget = "17" }
}
dependencies {
 implementation("androidx.activity:activity-ktx:1.10.1")
 implementation("androidx.core:core-ktx:1.15.0")
}
