import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.google.services)
}

/**
 * Copies art from the web `public/` folder into generated resources, so `public/` stays the
 * only committed copy. Android resource names cannot contain '-', so it becomes '_'.
 */
abstract class SyncWebArt : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.NAME_ONLY)
    abstract val sources: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun sync() {
        val drawable = outputDir.get().dir("drawable-nodpi").asFile
        drawable.deleteRecursively()
        drawable.mkdirs()
        sources.forEach { it.copyTo(File(drawable, it.name.replace('-', '_')), overwrite = true) }
    }
}

val syncWebArt = tasks.register<SyncWebArt>("syncWebArt") {
    val onboarding = rootProject.layout.projectDirectory.dir("../../public/onboarding")
    sources.from(
        onboarding.file("child/dori-happy.webp"),
        onboarding.file("child/dori-castle.webp"),
        onboarding.file("signup/hero.webp"),
    )
}

// Upload key for Play. Lives outside git; see mobile/android/README.md.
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
        debug {
            // intgr review (000000): the local `next dev` wallet with mock data. Needs `adb reverse tcp:3000 tcp:3000`.
            buildConfigField("String", "REVIEW_WALLET_URL", "\"http://localhost:3000/wallet?mock=running\"")
        }
        release {
            buildConfigField("String", "REVIEW_WALLET_URL", "\"\"")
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

androidComponents {
    onVariants { variant ->
        variant.sources.res?.addGeneratedSourceDirectory(syncWebArt, SyncWebArt::outputDir)
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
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
