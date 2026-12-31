plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val releaseStoreFile = providers.environmentVariable("NEXORA_KEYSTORE_PATH").orNull
val releaseStorePassword = providers.environmentVariable("NEXORA_KEYSTORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("NEXORA_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("NEXORA_KEY_PASSWORD").orNull

val nexoraBaseUrl = providers.gradleProperty("nexoraBaseUrl").orElse("https://nexora-dz-2026.github.io/").get()

android {
    namespace = "dz.nexora.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "dz.nexora.app"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        manifestPlaceholders["nexoraBaseUrl"] = nexoraBaseUrl
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            if (releaseStoreFile != null && releaseStorePassword != null &&
                releaseKeyAlias != null && releaseKeyPassword != null) {
                signingConfig = signingConfigs.create("nexoraRelease") {
                    storeFile = file(releaseStoreFile)
                    storePassword = releaseStorePassword
                    keyAlias = releaseKeyAlias
                    keyPassword = releaseKeyPassword
                }
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
}
