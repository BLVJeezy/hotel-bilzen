import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing: keystore.properties lives OUTSIDE the repository.
// Location: $VILLA_AMANO_KEYSTORE_PROPERTIES, else ~/.villa-amano/keystore.properties.
// When the file is absent the project still configures; the release APK is then unsigned.
val keystorePropsPath: String = System.getenv("VILLA_AMANO_KEYSTORE_PROPERTIES")
    ?: "${System.getProperty("user.home")}/.villa-amano/keystore.properties"
val keystorePropsFile = file(keystorePropsPath)
val keystoreProps = Properties()
val hasKeystore: Boolean = keystorePropsFile.isFile
if (hasKeystore) {
    keystorePropsFile.inputStream().use { keystoreProps.load(it) }
}

val productionBaseUrl = "https://www.villa-amano.be"
// Debug builds can point elsewhere: ./gradlew assembleDebug -PamanoBaseUrl=http://10.0.2.2:3000
val debugBaseUrl: String = (project.findProperty("amanoBaseUrl") as String?) ?: productionBaseUrl

android {
    namespace = "be.villaamano.tv"
    compileSdk = 35

    defaultConfig {
        applicationId = "be.villaamano.tv"
        minSdk = 26
        targetSdk = 35
        // Keep in step with cast/version.json ("code" and "version").
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "BASE_URL", "\"$productionBaseUrl\"")
    }

    signingConfigs {
        if (hasKeystore) {
            create("release") {
                // A relative storeFile is resolved against the folder of keystore.properties.
                storeFile = keystorePropsFile.parentFile.resolve(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        getByName("debug") {
            buildConfigField("String", "BASE_URL", "\"$debugBaseUrl\"")
        }
        getByName("release") {
            isMinifyEnabled = false
            if (hasKeystore) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    // FileProvider, WindowInsetsControllerCompat, PackageInfoCompat.
    implementation("androidx.core:core-ktx:1.15.0")
}
