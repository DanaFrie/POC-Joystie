import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
}

// Upload key for Play. Lives outside git; see android/README.md.
val keystoreProps = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "joystie.child.app"
    compileSdk {
        version = release(37) {
            minorApiLevel = 2
        }
    }

    defaultConfig {
        applicationId = "joystie.child.app"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    // Each flavor talks only to its own Firebase project (google-services.json per flavor).
    // intgr has its own id, name and link scheme so both apps can sit on one test phone.
    flavorDimensions += "env"
    productFlavors {
        create("intgr") {
            dimension = "env"
            applicationIdSuffix = ".intgr"
            versionNameSuffix = "-intgr"
            resValue("string", "app_name", "Joystie intgr")
            manifestPlaceholders["deepLinkScheme"] = "joystie-intgr"
            buildConfigField("String", "ENV", "\"intgr\"")
            buildConfigField("String", "WEB_BASE_URL", "\"https://intgr.joystie.com\"")
            buildConfigField("String", "DEEP_LINK_SCHEME", "\"joystie-intgr\"")
        }
        create("prod") {
            dimension = "env"
            resValue("string", "app_name", "Joystie")
            manifestPlaceholders["deepLinkScheme"] = "joystie"
            buildConfigField("String", "ENV", "\"prod\"")
            buildConfigField("String", "WEB_BASE_URL", "\"https://joystie.com\"")
            buildConfigField("String", "DEEP_LINK_SCHEME", "\"joystie\"")
        }
    }

    signingConfigs {
        if (keystoreProps.isNotEmpty()) {
            create("upload") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfigs.findByName("upload")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
        resValues = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.work.runtime.ktx)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.compose.ui.tooling.preview)
    debugImplementation(libs.compose.ui.tooling)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.functions)
    implementation(libs.kotlinx.coroutines.play.services)

    implementation(libs.install.referrer)
}
