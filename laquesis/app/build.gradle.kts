plugins {
    id("com.android.application")
}

android {
    namespace = "ar.torres.moiras"
    compileSdk = 36

    defaultConfig {
        applicationId = "ar.torres.moiras"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    // La interfaz web del prototipo se empaqueta tal cual (sin red en la instalación ni en el uso)
    sourceSets["main"].assets.srcDir("../web")

    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    testOptions { unitTests.isReturnDefaultValues = false }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
