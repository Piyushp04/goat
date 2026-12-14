param([string]$Sdk=$env:ANDROID_HOME)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
Set-Location $PSScriptRoot
$d=Join-Path $env:TEMP ([guid]::NewGuid().ToString())
$t=Join-Path $Sdk 'build-tools/35.0.0'
$j=Join-Path $Sdk 'platforms/android-35/android.jar'
$key=Join-Path $PSScriptRoot 'local-debug.jks'
if(!(Test-Path $key)){
  keytool -genkeypair -keystore $key -storepass android -keypass android -alias debug -dname 'CN=Nutrinova Local Test' -keyalg RSA -validity 3650
}
New-Item -ItemType Directory -Force "$d/classes" | Out-Null
javac --release 8 -cp $j -d "$d/classes" android-local/Main.java android-local/Photo.java
$classes=(Get-ChildItem "$d/classes" -Recurse -Filter '*.class').FullName
java -cp "$t/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $j --output $d $classes
& "$t/aapt2.exe" link -I $j --manifest android-local/AndroidManifest.xml -A web -o "$d/raw.apk"
jar uf "$d/raw.apk" -C $d classes.dex
& "$t/zipalign.exe" -f 4 "$d/raw.apk" "$d/aligned.apk"
java -jar "$t/lib/apksigner.jar" sign --ks $key --ks-pass pass:android --out "Nutrinova-local.apk" "$d/aligned.apk"
java -jar "$t/lib/apksigner.jar" verify "Nutrinova-local.apk"
