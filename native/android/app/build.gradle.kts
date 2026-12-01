import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Ondertekenen: keystore staat NIET in de repo. Zie README.md → "Ondertekenen".
val ks = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "be.villaamano.tv"
    compileSdk = 35

    defaultConfig {
        applicationId = "be.villaamano.tv"
        minSdk = 26
        targetSdk = 35
        versionCode = 1          // verhoog bij elke release én in /cast/version.json
        versionName = "1.0.0"
        buildConfigField("String", "CAST_URL", "\"https://www.villa-amano.be/cast/\"")
    }

    signingConfigs {
        create("release") {
            if (ks.isNotEmpty()) {
                storeFile = file(ks.getProperty("storeFile"))
                storePassword = ks.getProperty("storePassword")
                keyAlias = ks.getProperty("keyAlias")
                keyPassword = ks.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (ks.isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
}
